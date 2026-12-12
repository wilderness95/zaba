import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Icon, ProgressBar, Switch, Text, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { getSettings, saveSettings } from '@/db/repositories/settingsRepo';
import { formatNumber } from '@/domain/format';
import { portionsPerMeal } from '@/domain/portions';
import type { Equipment, MealType, Settings } from '@/domain/types';
import { MEAL_LABELS } from '@/ui/labels';
import { Stepper } from '@/ui/Stepper';

const EQUIPMENT: { value: Equipment; label: string; icon: string }[] = [
  { value: 'stovetop', label: 'Tűzhely', icon: 'stove' },
  { value: 'oven', label: 'Sütő', icon: 'toaster-oven' },
  { value: 'microwave', label: 'Mikró', icon: 'microwave' },
  { value: 'airfryer', label: 'Airfryer', icon: 'fan' },
];

const toggle = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

const STEPS = 4;

/** First-run setup: the few settings that matter most, then where to start. */
export default function WelcomeScreen() {
  const db = getDb();
  const theme = useTheme();
  const [step, setStep] = useState(0);
  const [s, setS] = useState<Settings>(() => getSettings(db));
  const set = (patch: Partial<Settings>) => setS((prev) => ({ ...prev, ...patch }));

  const finish = (next: '/pantry/text' | '/plan' | '/') => {
    saveSettings(db, { ...s, onboarded: true });
    router.replace('/');
    if (next !== '/') router.push(next);
  };

  const canGoOn =
    (step !== 1 || s.adults + s.children > 0) && (step !== 2 || s.mealTypes.length > 0) && (step !== 3 || s.equipment.length > 0);

  return (
    <View style={styles.flex}>
      <Stack.Screen options={{ title: 'Beállítás', headerBackVisible: false, gestureEnabled: false }} />
      <View>
        <ProgressBar progress={(step + 1) / (STEPS + 1)} />
      </View>
      <ScrollView contentContainerStyle={styles.container}>
        {step === 0 && (
          <View style={styles.gap}>
            <View style={styles.hero}>
              <Icon source="fridge-outline" size={64} color={theme.colors.primary} />
            </View>
            <Text variant="headlineMedium" style={styles.center}>
              Üdv a Zabában!
            </Text>
            <Text variant="bodyLarge" style={styles.center}>
              Megtervezem, mit egyetek a héten, úgy, hogy előbb a hűtőben lévő dolgok fogyjanak el, és semmi ne menjen kárba.
            </Text>
            <Feature icon="fridge-outline" text="Abból főzöl, ami itthon van, a lejárókkal kezdve" />
            <Feature icon="cart-outline" text="Bevásárlólista csak arról, ami tényleg hiányzik" />
            <Feature icon="pot-steam-outline" text="Dupla adag és maradék, hogy kevesebbet kelljen főzni" />
            <Text variant="bodyMedium" style={[styles.center, styles.muted]}>
              Négy rövid kérdés, utána bármikor módosíthatod a Beállításokban.
            </Text>
          </View>
        )}

        {step === 1 && (
          <View style={styles.gap}>
            <Text variant="headlineSmall">Hányan esztek?</Text>
            <Stepper label="Felnőttek" value={s.adults} onChange={(adults) => set({ adults })} min={0} max={12} />
            <Stepper label="Gyerekek" value={s.children} onChange={(children) => set({ children })} min={0} max={12} />
            <Text style={styles.muted}>
              Egy gyerek fél adagnak számít. Egy étkezés így {formatNumber(portionsPerMeal(s))} adag.
            </Text>
          </View>
        )}

        {step === 2 && (
          <View style={styles.gap}>
            <Text variant="headlineSmall">Mit tervezzek?</Text>
            <View style={styles.chips}>
              {(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]).map((m) => (
                <Chip
                  key={m}
                  mode={s.mealTypes.includes(m) ? 'flat' : 'outlined'}
                  selected={s.mealTypes.includes(m)}
                  onPress={() => set({ mealTypes: toggle(s.mealTypes, m) })}
                >
                  {MEAL_LABELS[m]}
                </Chip>
              ))}
            </View>
            <Stepper
              label="Főzés naponta legfeljebb"
              value={s.cookingMinutesMax}
              onChange={(cookingMinutesMax) => set({ cookingMinutesMax, cookingMinutesMin: Math.min(s.cookingMinutesMin, cookingMinutesMax) })}
              min={15}
              max={180}
              step={15}
              suffix="perc"
            />
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text variant="bodyLarge">Maradék is jó</Text>
                <Text variant="bodySmall" style={styles.muted}>
                  Néha dupla adagot főzöl, és a fele másnapra marad.
                </Text>
              </View>
              <Switch value={s.allowLeftovers} onValueChange={(allowLeftovers) => set({ allowLeftovers })} />
            </View>
          </View>
        )}

        {step === 3 && (
          <View style={styles.gap}>
            <Text variant="headlineSmall">Mivel főzöl?</Text>
            <View style={styles.chips}>
              {EQUIPMENT.map((e) => (
                <Chip
                  key={e.value}
                  icon={e.icon}
                  mode={s.equipment.includes(e.value) ? 'flat' : 'outlined'}
                  selected={s.equipment.includes(e.value)}
                  onPress={() => set({ equipment: toggle(s.equipment, e.value) })}
                >
                  {e.label}
                </Chip>
              ))}
            </View>
            <View style={styles.switchRow}>
              <Text variant="bodyLarge" style={styles.flex}>
                Vegetáriánusok vagyunk
              </Text>
              <Switch
                value={s.diets.includes('vegetarian')}
                onValueChange={(v) => set({ diets: v ? [...s.diets, 'vegetarian'] : s.diets.filter((d) => d !== 'vegetarian') })}
              />
            </View>
            <Text variant="bodySmall" style={styles.muted}>
              Allergiát, kerülendő alapanyagot, költségkeretet és kalóriacélt a Beállításokban adhatsz meg.
            </Text>
          </View>
        )}

        {step === 4 && (
          <View style={styles.gap}>
            <View style={styles.hero}>
              <Icon source="check-circle-outline" size={64} color={theme.colors.primary} />
            </View>
            <Text variant="headlineSmall" style={styles.center}>
              Mi van most itthon?
            </Text>
            <Text variant="bodyLarge" style={styles.center}>
              Minél többet tudok a hűtődről, annál kevesebbet kell venni. A leggyorsabb, ha egyszerűen felsorolod.
            </Text>
            <Button mode="contained" icon="text-box-plus-outline" onPress={() => finish('/pantry/text')} contentStyle={styles.big}>
              Felsorolom, mi van itthon
            </Button>
            <Button mode="outlined" icon="calendar-week" onPress={() => finish('/plan')} contentStyle={styles.big}>
              Üres a hűtő, jöhet a terv
            </Button>
            <Button onPress={() => finish('/')}>Később</Button>
          </View>
        )}
      </ScrollView>
      {step < STEPS && (
        <View style={[styles.footer, { borderColor: theme.colors.outlineVariant }]}>
          {step > 0 ? <Button onPress={() => setStep(step - 1)}>Vissza</Button> : <Button onPress={() => finish('/')}>Kihagyom</Button>}
          <Button mode="contained" disabled={!canGoOn} onPress={() => setStep(step + 1)} icon="arrow-right" contentStyle={styles.rowReverse}>
            {step === 0 ? 'Kezdjük' : 'Tovább'}
          </Button>
        </View>
      )}
    </View>
  );
}

function Feature({ icon, text }: { icon: string; text: string }) {
  const theme = useTheme();
  return (
    <View style={styles.feature}>
      <Icon source={icon} size={24} color={theme.colors.primary} />
      <Text variant="bodyLarge" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 24, paddingBottom: 32, maxWidth: 560, width: '100%', alignSelf: 'center' },
  gap: { gap: 16 },
  hero: { alignItems: 'center', paddingTop: 8 },
  center: { textAlign: 'center' },
  muted: { opacity: 0.7 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', padding: 12, borderTopWidth: StyleSheet.hairlineWidth },
  big: { paddingVertical: 6 },
  rowReverse: { flexDirection: 'row-reverse' },
});
