import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, HelperText, Snackbar, Switch, Text, TextInput, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients, type Ingredient } from '@/db/repositories/ingredientRepo';
import { getSettings, saveSettings } from '@/db/repositories/settingsRepo';
import { formatNumber, parseDecimal } from '@/domain/format';
import { portionsPerMeal } from '@/domain/portions';
import { validateSettings } from '@/domain/settings';
import type { Equipment, MealType, Settings } from '@/domain/types';
import { IngredientPicker } from '@/ui/IngredientPicker';
import { Stepper } from '@/ui/Stepper';
import { ToggleChip } from '@/ui/ToggleChip';

const MEAL_TYPES: { value: MealType; label: string }[] = [
  { value: 'breakfast', label: 'Reggeli' },
  { value: 'lunch', label: 'Ebéd' },
  { value: 'dinner', label: 'Vacsora' },
  { value: 'snack', label: 'Nasi' },
];

const EQUIPMENT: { value: Equipment; label: string }[] = [
  { value: 'stovetop', label: 'Tűzhely' },
  { value: 'oven', label: 'Sütő' },
  { value: 'microwave', label: 'Mikró' },
  { value: 'airfryer', label: 'Airfryer' },
];

const toggle = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
const optText = (n: number | null) => (n === null ? '' : formatNumber(n));

export default function SettingsScreen() {
  const db = getDb();
  const theme = useTheme();
  const [saved, setSaved] = useState<Settings>(() => getSettings(db));
  const [s, setS] = useState<Settings>(saved);
  const [ingredients, setIngredients] = useState<Ingredient[]>(() => listIngredients(db));
  const [snack, setSnack] = useState(false);

  // Free-text numeric fields keep their own text so partial input ("1,") is not lost.
  const [ratioText, setRatioText] = useState(formatNumber(s.childPortionRatio));
  const [budgetText, setBudgetText] = useState(optText(s.weeklyBudgetHuf));
  const [kcalText, setKcalText] = useState(optText(s.kcalTarget));
  const [toleranceText, setToleranceText] = useState(formatNumber(s.kcalTolerance));

  const update = (patch: Partial<Settings>) => setS((prev) => ({ ...prev, ...patch }));

  // The tab stays mounted: pick up changes made elsewhere (setup wizard) unless there are unsaved edits.
  const sRef = useRef(s);
  sRef.current = s;
  const savedRef = useRef(saved);
  savedRef.current = saved;
  useFocusEffect(
    useCallback(() => {
      if (JSON.stringify(sRef.current) !== JSON.stringify(savedRef.current)) return;
      const fresh = getSettings(db);
      if (JSON.stringify(fresh) === JSON.stringify(savedRef.current)) return;
      setSaved(fresh);
      setS(fresh);
      setRatioText(formatNumber(fresh.childPortionRatio));
      setBudgetText(optText(fresh.weeklyBudgetHuf));
      setKcalText(optText(fresh.kcalTarget));
      setToleranceText(formatNumber(fresh.kcalTolerance));
    }, [db]),
  );
  const errors = useMemo(() => validateSettings(s), [s]);
  const parseErrors = {
    ratio: parseDecimal(ratioText) === null,
    budget: budgetText.trim() !== '' && parseDecimal(budgetText) === null,
    kcal: kcalText.trim() !== '' && parseDecimal(kcalText) === null,
    tolerance: parseDecimal(toleranceText) === null,
  };
  const valid = Object.keys(errors).length === 0 && !Object.values(parseErrors).some(Boolean);
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);

  const excluded = s.excludedIngredients
    .map((id) => ingredients.find((i) => i.id === id))
    .filter((i): i is Ingredient => Boolean(i));

  const save = () => {
    if (!valid) return;
    // Recipe ratings and the setup flag change elsewhere: keep their current stored value.
    const current = getSettings(db);
    const next = { ...s, favoriteRecipes: current.favoriteRecipes, dislikedRecipes: current.dislikedRecipes, onboarded: true };
    saveSettings(db, next);
    setSaved(next);
    setS(next);
    setSnack(true);
  };

  const err = (key: keyof Settings) =>
    errors[key] ? <HelperText type="error">{errors[key]}</HelperText> : null;

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Card mode="outlined">
          <Card.Title title="Háztartás" />
          <Card.Content style={styles.gap}>
            <Stepper label="Felnőttek" value={s.adults} onChange={(adults) => update({ adults })} max={12} />
            <Stepper label="Gyerekek" value={s.children} onChange={(children) => update({ children })} max={12} />
            <TextInput
              mode="outlined"
              label="Gyerekadag a felnőtthöz képest"
              keyboardType="decimal-pad"
              value={ratioText}
              onChangeText={(t) => {
                setRatioText(t);
                const n = parseDecimal(t);
                if (n !== null) update({ childPortionRatio: n });
              }}
              error={parseErrors.ratio || Boolean(errors.childPortionRatio)}
            />
            {err('childPortionRatio')}
            {err('adults')}
            <Text style={styles.muted}>
              Egy étkezés = {formatNumber(portionsPerMeal(s))} felnőttadag
            </Text>
          </Card.Content>
        </Card>

        <Card mode="outlined">
          <Card.Title title="Étkezések és főzés" />
          <Card.Content style={styles.gap}>
            <Text variant="labelMedium">Mit tervezzen?</Text>
            <View style={styles.chips}>
              {MEAL_TYPES.map((m) => (
                <ToggleChip
                  key={m.value}
                  selected={s.mealTypes.includes(m.value)}
                  onPress={() => update({ mealTypes: toggle(s.mealTypes, m.value) })}
                >
                  {m.label}
                </ToggleChip>
              ))}
            </View>
            {err('mealTypes')}
            <Stepper
              label="Napi főzési idő legalább"
              value={s.cookingMinutesMin}
              onChange={(cookingMinutesMin) => update({ cookingMinutesMin })}
              step={5}
              max={240}
              suffix="perc"
            />
            <Stepper
              label="Napi főzési idő legfeljebb"
              value={s.cookingMinutesMax}
              onChange={(cookingMinutesMax) => update({ cookingMinutesMax })}
              step={5}
              min={10}
              max={240}
              suffix="perc"
            />
            {err('cookingMinutesMin')}
            {err('cookingMinutesMax')}
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text>Maradékétel</Text>
                <Text variant="bodySmall" style={styles.muted}>
                  Nagyobb adag főzése, amiből másnap is jut
                </Text>
              </View>
              <Switch value={s.allowLeftovers} onValueChange={(allowLeftovers) => update({ allowLeftovers })} />
            </View>
          </Card.Content>
        </Card>

        <Card mode="outlined">
          <Card.Title title="Konyhai eszközök" />
          <Card.Content style={styles.gap}>
            <View style={styles.chips}>
              {EQUIPMENT.map((eq) => (
                <ToggleChip
                  key={eq.value}
                  selected={s.equipment.includes(eq.value)}
                  onPress={() => update({ equipment: toggle(s.equipment, eq.value) })}
                >
                  {eq.label}
                </ToggleChip>
              ))}
            </View>
            {err('equipment')}
          </Card.Content>
        </Card>

        <Card mode="outlined">
          <Card.Title title="Étrendi megkötések" />
          <Card.Content style={styles.gap}>
            <View style={styles.switchRow}>
              <Text style={styles.flex}>Vegetáriánus</Text>
              <Switch
                value={s.diets.includes('vegetarian')}
                onValueChange={() => update({ diets: toggle(s.diets, 'vegetarian') })}
              />
            </View>
            <Text variant="labelMedium">Allergia vagy kerülendő alapanyag</Text>
            <Text variant="bodySmall" style={styles.muted}>
              Ezek soha nem kerülnek bele a tervbe.
            </Text>
            <View style={styles.chips}>
              {excluded.map((ing) => (
                <Chip
                  key={ing.id}
                  onClose={() => update({ excludedIngredients: s.excludedIngredients.filter((id) => id !== ing.id) })}
                >
                  {ing.name}
                </Chip>
              ))}
            </View>
            <IngredientPicker
              ingredients={ingredients.filter((i) => !s.excludedIngredients.includes(i.id))}
              value={null}
              onChange={(ing) => ing && update({ excludedIngredients: [...s.excludedIngredients, ing.id] })}
              onIngredientCreated={() => setIngredients(listIngredients(db))}
            />
          </Card.Content>
        </Card>

        <Card mode="outlined">
          <Card.Title title="Keret és kalória" subtitle="Opcionális, a pazarlásmentesség fontosabb" />
          <Card.Content style={styles.gap}>
            <TextInput
              mode="outlined"
              label="Heti költségkeret (Ft)"
              keyboardType="number-pad"
              value={budgetText}
              onChangeText={(t) => {
                setBudgetText(t);
                update({ weeklyBudgetHuf: t.trim() === '' ? null : (parseDecimal(t) ?? s.weeklyBudgetHuf) });
              }}
              error={parseErrors.budget || Boolean(errors.weeklyBudgetHuf)}
            />
            {err('weeklyBudgetHuf')}
            <TextInput
              mode="outlined"
              label="Kalóriacél (kcal / nap / felnőtt)"
              keyboardType="number-pad"
              value={kcalText}
              onChangeText={(t) => {
                setKcalText(t);
                update({ kcalTarget: t.trim() === '' ? null : (parseDecimal(t) ?? s.kcalTarget) });
              }}
              error={parseErrors.kcal || Boolean(errors.kcalTarget)}
            />
            {err('kcalTarget')}
            <TextInput
              mode="outlined"
              label="Tűréshatár (± kcal)"
              keyboardType="number-pad"
              value={toleranceText}
              onChangeText={(t) => {
                setToleranceText(t);
                const n = parseDecimal(t);
                if (n !== null) update({ kcalTolerance: n });
              }}
              error={parseErrors.tolerance || Boolean(errors.kcalTolerance)}
            />
            {err('kcalTolerance')}
            <Text variant="bodySmall" style={styles.muted}>
              A cél a teljes napi bevitelre vonatkozik. Ha nem tervezel minden étkezést, a tervező csak a tervezett
              étkezésekre eső arányos résszel számol.
            </Text>
          </Card.Content>
        </Card>

        <Card mode="outlined">
          <Card.Title title="Tervezés" />
          <Card.Content style={styles.gap}>
            <Stepper
              label="Alapértelmezett időszak"
              value={s.defaultPlanDays}
              onChange={(defaultPlanDays) => update({ defaultPlanDays })}
              min={s.minPlanDays}
              max={28}
              suffix="nap"
            />
            {err('defaultPlanDays')}
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text>Félidei bevásárlás</Text>
                <Text variant="bodySmall" style={styles.muted}>
                  6 napos vagy hosszabb tervnél a friss áru egy része félidőben kerül a listára
                </Text>
              </View>
              <Switch
                value={s.midPeriodShopping}
                onValueChange={(midPeriodShopping) => update({ midPeriodShopping })}
              />
            </View>
          </Card.Content>
        </Card>

        <Card mode="outlined">
          <Card.Title title="Receptek és kezdés" />
          <Card.Content style={styles.gap}>
            <Text variant="bodySmall" style={styles.muted}>
              A recept oldalán a ♥ gombbal jelölheted a kedvenceket (gyakrabban kerülnek a tervbe), a 👎 gombbal pedig kizárhatod,
              amit nem kértek.
            </Text>
          </Card.Content>
          <Card.Actions>
            <Button icon="restart" onPress={() => router.push('/welcome')}>
              Kezdő beállítás
            </Button>
            <Button icon="book-open-page-variant-outline" onPress={() => router.push('/recipes')}>
              Receptek
            </Button>
          </Card.Actions>
        </Card>
      </ScrollView>

      <View style={[styles.footer, { borderColor: theme.colors.outlineVariant, backgroundColor: theme.colors.surface }]}>
        {!valid && <Text style={[styles.errorText, { color: theme.colors.error }]}>Javítsd a pirossal jelölt mezőket.</Text>}
        <Button mode="contained" onPress={save} disabled={!dirty || !valid}>
          {dirty ? 'Mentés' : 'Elmentve'}
        </Button>
      </View>

      <Snackbar visible={snack} onDismiss={() => setSnack(false)} duration={2000}>
        Beállítások elmentve
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 12, paddingBottom: 24, maxWidth: 720, width: '100%', alignSelf: 'center' },
  gap: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  muted: { opacity: 0.7 },
  footer: { padding: 12, gap: 4, borderTopWidth: StyleSheet.hairlineWidth },
  errorText: { textAlign: 'center' },
});
