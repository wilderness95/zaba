import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Vibration, View } from 'react-native';
import { Button, Checkbox, Icon, IconButton, ProgressBar, Surface, Text, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients } from '@/db/repositories/ingredientRepo';
import { getPlannedMeal } from '@/db/repositories/planRepo';
import { getRecipeDetail } from '@/db/repositories/recipeRepo';
import { formatCookingQty, formatNumber } from '@/domain/format';
import { findStepTimers, formatCountdown } from '@/domain/stepTimers';
import { cookMeal } from '@/services/planService';
import { useFeedback } from '@/ui/Feedback';
import { Placeholder } from '@/ui/Placeholder';

interface RunningTimer {
  id: number;
  label: string;
  endsAt: number;
  done: boolean;
}

const KEEP_AWAKE_TAG = 'cooking';

/** Short beep on web (phones vibrate instead). */
function beep() {
  if (Platform.OS !== 'web') return;
  try {
    const Ctx = (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    osc.frequency.value = 880;
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // No audio: the on-screen alert is enough.
  }
}

/** Step-by-step cooking view: big text, timers, the screen stays on. */
export default function CookScreen() {
  const { id, mealId } = useLocalSearchParams<{ id: string; mealId?: string }>();
  const db = getDb();
  const theme = useTheme();
  const { withUndo, notify } = useFeedback();
  const recipe = useMemo(() => getRecipeDetail(db, id), [db, id]);
  const meal = useMemo(() => (mealId ? getPlannedMeal(db, mealId) : undefined), [db, mealId]);
  const names = useMemo(() => new Map(listIngredients(db).map((i) => [i.id, i.name])), [db]);
  const [page, setPage] = useState(0);
  const [ready, setReady] = useState<Set<number>>(new Set());
  const [timers, setTimers] = useState<RunningTimer[]>([]);
  const [now, setNow] = useState(Date.now());
  const nextId = useRef(1);

  useEffect(() => {
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      try {
        deactivateKeepAwake(KEEP_AWAKE_TAG);
      } catch {
        // Not active (e.g. the browser refused the wake lock).
      }
    };
  }, []);

  const anyRunning = timers.some((t) => !t.done);
  useEffect(() => {
    if (!anyRunning) return;
    const handle = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(handle);
  }, [anyRunning]);

  // Fire finished timers once.
  useEffect(() => {
    const finished = timers.filter((t) => !t.done && t.endsAt <= now);
    if (finished.length === 0) return;
    setTimers((list) => list.map((t) => (finished.some((f) => f.id === t.id) ? { ...t, done: true } : t)));
    Vibration.vibrate([0, 600, 300, 600, 300, 600]);
    beep();
    notify(`Lejárt az időzítő: ${finished.map((f) => f.label).join(', ')}`);
  }, [now, timers, notify]);

  if (!recipe) return <Placeholder title="Ez a recept nem található" />;

  const ingredients = meal?.details?.ingredients
    ? meal.details.ingredients.map((i) => ({ name: names.get(i.ingredientId) ?? i.ingredientId, qty: i.qty, unit: i.unit, optional: false }))
    : recipe.lines;
  const servings = meal ? meal.cookServings : recipe.servings;
  const steps = recipe.steps;
  const lastPage = steps.length + 1;
  const canCook = meal && meal.status === 'planned' && !meal.isLeftoverOf;

  const startTimer = (minutes: number, label: string) => {
    setNow(Date.now());
    setTimers((list) => [...list, { id: nextId.current++, label, endsAt: Date.now() + minutes * 60_000, done: false }]);
  };

  return (
    <View style={styles.flex}>
      <Stack.Screen options={{ title: recipe.name }} />
      <View>
        <ProgressBar progress={page / lastPage} />
      </View>
      <ScrollView contentContainerStyle={styles.container}>
        {page === 0 && (
          <View style={styles.gap}>
            <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
              ELŐKÉSZÍTÉS · {formatNumber(servings)} adag
            </Text>
            <Text variant="headlineSmall">Készíts ki mindent</Text>
            {ingredients.map((l, idx) => (
              <Checkbox.Item
                key={idx}
                mode="android"
                position="leading"
                status={ready.has(idx) ? 'checked' : 'unchecked'}
                label={`${formatCookingQty(l.qty, l.unit)}  ${l.name}${l.optional ? ' (opcionális)' : ''}`}
                labelVariant="bodyLarge"
                labelStyle={styles.left}
                style={styles.item}
                onPress={() =>
                  setReady((prev) => {
                    const next = new Set(prev);
                    if (next.has(idx)) next.delete(idx);
                    else next.add(idx);
                    return next;
                  })
                }
              />
            ))}
          </View>
        )}

        {page >= 1 && page <= steps.length && (
          <View style={styles.gap}>
            <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
              {page}. LÉPÉS / {steps.length}
            </Text>
            <Text variant="headlineSmall" style={styles.stepText}>
              {steps[page - 1]}
            </Text>
            <View style={styles.timerButtons}>
              {findStepTimers(steps[page - 1] ?? '').map((t, idx) => (
                <Button
                  key={idx}
                  mode="contained-tonal"
                  icon="timer-outline"
                  onPress={() => startTimer(t.minMinutes, `${page}. lépés (${t.text})`)}
                >
                  {t.minMinutes === t.maxMinutes ? `${t.minMinutes} perc` : `${t.minMinutes}–${t.maxMinutes} perc`} időzítő
                </Button>
              ))}
            </View>
          </View>
        )}

        {page === lastPage && (
          <View style={[styles.gap, styles.center]}>
            <Icon source="silverware-fork-knife" size={64} color={theme.colors.primary} />
            <Text variant="headlineMedium">Jó étvágyat!</Text>
            {canCook ? (
              <>
                <Text style={[styles.muted, styles.centerText]}>
                  Ha megnyomod, levonom a felhasznált hozzávalókat a készletből
                  {meal?.details?.makesLeftover ? ', és a maradékot is nyilvántartom' : ''}.
                </Text>
                <Button
                  mode="contained"
                  icon="check"
                  contentStyle={styles.big}
                  onPress={() => {
                    if (withUndo('Megfőzve. A hozzávalókat levontam a készletből.', () => cookMeal(db, meal.id))) router.back();
                  }}
                >
                  Megfőztem
                </Button>
              </>
            ) : (
              <Button mode="outlined" onPress={() => router.back()}>
                Bezárás
              </Button>
            )}
          </View>
        )}
      </ScrollView>

      {timers.length > 0 && (
        <View style={styles.timers}>
          {timers.map((t) => (
            <Surface
              key={t.id}
              elevation={2}
              style={[styles.timer, { backgroundColor: t.done ? theme.colors.errorContainer : theme.colors.secondaryContainer }]}
            >
              <Icon source={t.done ? 'bell-ring' : 'timer-outline'} size={20} />
              <Text variant="titleMedium" style={styles.countdown}>
                {t.done ? 'Kész!' : formatCountdown((t.endsAt - now) / 1000)}
              </Text>
              <Text variant="bodySmall" style={styles.flex} numberOfLines={1}>
                {t.label}
              </Text>
              {!t.done && (
                <IconButton
                  icon="plus"
                  size={18}
                  accessibilityLabel="Még egy perc"
                  onPress={() => setTimers((l) => l.map((x) => (x.id === t.id ? { ...x, endsAt: x.endsAt + 60_000 } : x)))}
                />
              )}
              <IconButton
                icon="close"
                size={18}
                accessibilityLabel="Időzítő törlése"
                onPress={() => setTimers((l) => l.filter((x) => x.id !== t.id))}
              />
            </Surface>
          ))}
        </View>
      )}

      <View style={[styles.nav, { borderColor: theme.colors.outlineVariant }]}>
        <Button icon="chevron-left" disabled={page === 0} onPress={() => setPage(page - 1)} contentStyle={styles.big}>
          Vissza
        </Button>
        {page < lastPage && (
          <Button mode="contained" icon="chevron-right" onPress={() => setPage(page + 1)} contentStyle={[styles.big, styles.rowReverse]}>
            {page === 0 ? 'Kezdjük' : page === steps.length ? 'Kész' : 'Tovább'}
          </Button>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 20, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  gap: { gap: 14 },
  center: { alignItems: 'center', paddingTop: 24 },
  centerText: { textAlign: 'center' },
  muted: { opacity: 0.7 },
  left: { textAlign: 'left' },
  item: { paddingHorizontal: 0, paddingVertical: 2 },
  stepText: { lineHeight: 34 },
  timerButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  timers: { gap: 6, paddingHorizontal: 12, paddingBottom: 6, maxWidth: 720, width: '100%', alignSelf: 'center' },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingLeft: 12 },
  countdown: { fontVariant: ['tabular-nums'], minWidth: 64 },
  nav: { flexDirection: 'row', justifyContent: 'space-between', padding: 12, borderTopWidth: StyleSheet.hairlineWidth },
  big: { paddingVertical: 6 },
  rowReverse: { flexDirection: 'row-reverse' },
});
