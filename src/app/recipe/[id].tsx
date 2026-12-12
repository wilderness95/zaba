import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Checkbox, Dialog, IconButton, List, Portal, Text, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients } from '@/db/repositories/ingredientRepo';
import { getPlannedMeal } from '@/db/repositories/planRepo';
import { getRecipeDetail } from '@/db/repositories/recipeRepo';
import { formatShortDate } from '@/domain/dates';
import { formatCookingQty, formatHuf, formatNumber } from '@/domain/format';
import { MEAL_LABELS } from '@/ui/labels';
import { listPantry } from '@/db/repositories/pantryRepo';
import { effectiveExpiry } from '@/domain/expiry';
import { todayIso } from '@/domain/dates';
import { plannableSlots, swapMeal } from '@/services/planService';
import { recipePref, setRecipePref, type RecipePref } from '@/services/recipePrefs';
import { useFeedback } from '@/ui/Feedback';
import { MealActions } from '@/ui/MealActions';
import { Tag } from '@/ui/Tag';
import { Placeholder } from '@/ui/Placeholder';

export default function RecipeScreen() {
  const { id, mealId } = useLocalSearchParams<{ id: string; mealId?: string }>();
  const db = getDb();
  const [version, setVersion] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const meal = useMemo(() => (mealId ? getPlannedMeal(db, mealId) : undefined), [db, mealId, version]);
  // After "Csere" the meal points to another recipe.
  const recipeId = meal?.recipeId ?? id;
  // Reload when coming back from the editor.
  const [focusTick, setFocusTick] = useState(0);
  useFocusEffect(useCallback(() => setFocusTick((t) => t + 1), []));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const recipe = useMemo(() => getRecipeDetail(db, recipeId), [db, recipeId, focusTick]);
  const allIngredients = useMemo(() => listIngredients(db), [db]);
  const names = useMemo(() => new Map(allIngredients.map((i) => [i.id, i.name])), [allIngredients]);
  const staples = useMemo(() => new Set(allIngredients.filter((i) => i.isStaple).map((i) => i.id)), [allIngredients]);
  const source = useMemo(() => (meal?.isLeftoverOf ? getPlannedMeal(db, meal.isLeftoverOf) : undefined), [db, meal]);
  const home = useMemo(() => {
    const today = todayIso();
    return new Set(
      listPantry(db)
        .filter((p) => p.level !== 'out' && (effectiveExpiry(p, p.shelfLifeOpenedDays) ?? '9999') >= today)
        .map((p) => p.ingredientId),
    );
  }, [db]);
  const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set());
  const [planOpen, setPlanOpen] = useState(false);
  const { withUndo, notify } = useFeedback();
  const theme = useTheme();
  const [prefVersion, setPrefVersion] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pref = useMemo(() => recipePref(db, recipeId), [db, recipeId, prefVersion]);
  const togglePref = (p: Exclude<RecipePref, null>) => {
    const next = pref === p ? null : p;
    setRecipePref(db, recipeId, next);
    setPrefVersion((v) => v + 1);
    notify(
      next === 'favorite'
        ? 'Kedvenc: a következő tervekbe gyakrabban beteszem.'
        : next === 'disliked'
          ? 'Rendben, a következő tervezéstől nem kerül bele.'
          : 'Visszaállítva.',
    );
  };

  if (!recipe) return <Placeholder title="Ez a recept nem található" />;

  const planned = meal?.details?.ingredients;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen
        options={{
          title: recipe.name,
          headerRight: () => (
            <View style={styles.headerActions}>
              <IconButton
                icon={pref === 'favorite' ? 'heart' : 'heart-outline'}
                iconColor={pref === 'favorite' ? theme.colors.error : undefined}
                accessibilityLabel={pref === 'favorite' ? 'Kedvenc (koppints a visszavonáshoz)' : 'Kedvencnek jelölöm'}
                onPress={() => togglePref('favorite')}
              />
              <IconButton
                icon="pencil-outline"
                accessibilityLabel={recipe.source === 'user' ? 'Recept szerkesztése' : 'Saját változat készítése'}
                onPress={() =>
                  router.push({ pathname: '/recipe/edit', params: recipe.source === 'user' ? { id: recipe.id } : { copyOf: recipe.id } })
                }
              />
              <IconButton
                icon={pref === 'disliked' ? 'thumb-down' : 'thumb-down-outline'}
                accessibilityLabel={pref === 'disliked' ? 'Nem kérjük (koppints a visszavonáshoz)' : 'Ezt ne tervezd be'}
                onPress={() => togglePref('disliked')}
              />
            </View>
          ),
        }}
      />
      {pref === 'disliked' && (
        <Text variant="bodySmall" style={{ color: theme.colors.error }}>
          Ezt a receptet a tervező nem használja. A 👎 újbóli megnyomásával visszaállíthatod.
        </Text>
      )}
      <Text variant="headlineSmall">{recipe.name}</Text>
      <View style={styles.chips}>
        <Tag icon="clock-outline" tone="good" label={`${recipe.activeMinutes} perc munka${recipe.totalMinutes > recipe.activeMinutes ? `, ${recipe.totalMinutes} perc összesen` : ''}`} />
        {recipe.tags.map((t) => (
          <Tag key={t} label={t} />
        ))}
      </View>
      <View style={styles.actions}>
        {!meal?.isLeftoverOf && (
          <Button
            mode={meal ? 'contained' : 'contained-tonal'}
            icon="chef-hat"
            style={styles.flex}
            onPress={() => router.push({ pathname: '/cook/[id]', params: meal ? { id: recipe.id, mealId: meal.id } : { id: recipe.id } })}
          >
            Főző mód
          </Button>
        )}
        {!meal && (
          <Button mode="contained" icon="calendar-plus" style={styles.flex} onPress={() => setPlanOpen(true)}>
            Betervezem
          </Button>
        )}
      </View>

      {meal && (
        <Card mode="outlined">
          <Card.Content style={styles.gap}>
            <Text>
              {formatShortDate(meal.date, true)} · {MEAL_LABELS[meal.mealType]} · {formatNumber(meal.servings)} adag
            </Text>
            {meal.isLeftoverOf ? (
              <Text style={styles.muted}>
                Maradék{source ? ` a ${formatShortDate(source.date)} ${MEAL_LABELS[source.mealType].toLowerCase()}ból` : ''}: csak
                melegíteni kell.
              </Text>
            ) : (
              meal.details?.makesLeftover && (
                <Text style={styles.muted}>
                  Dupla adag: {formatNumber(meal.cookServings)} adagot főzz, a maradék egy későbbi étkezésre jut.
                </Text>
              )
            )}
            <MealActions meal={meal} onChanged={() => setVersion((v) => v + 1)} />
            {meal.details && (
              <Text style={styles.muted}>
                {meal.details.kcalPerPortion ? `${Math.round(meal.details.kcalPerPortion)} kcal/adag · ` : ''}
                alapanyag-érték: {formatHuf(meal.details.costHuf)}
              </Text>
            )}
          </Card.Content>
        </Card>
      )}

      {!meal?.isLeftoverOf && (
        <>
          <Text variant="titleMedium">Hozzávalók{meal ? ` (${formatNumber(meal.cookServings)} adag)` : ` (${formatNumber(recipe.servings)} adag)`}</Text>
          {planned
            ? planned.map((i, idx) => (
                <List.Item
                  key={idx}
                  title={names.get(i.ingredientId) ?? i.ingredientId}
                  description={i.source === 'pantry' ? 'itthonról' : 'a bevásárlásból'}
                  left={(p) => <List.Icon {...p} icon={i.source === 'pantry' ? 'fridge-outline' : 'cart-outline'} />}
                  right={() => <Text style={styles.qty}>{formatCookingQty(i.qty, i.unit)}</Text>}
                />
              ))
            : recipe.lines.map((l, idx) => {
                const atHome = l.ingredientId ? home.has(l.ingredientId) : l.groupIngredientIds.some((i) => home.has(i));
                return (
                  <List.Item
                    key={idx}
                    title={l.name}
                    description={[
                      atHome ? 'itthon van' : l.ingredientId && staples.has(l.ingredientId) ? 'alapanyag, általában van itthon' : 'venni kell',
                      l.optional ? 'opcionális' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    left={(p) => <List.Icon {...p} icon={atHome ? 'fridge-outline' : l.ingredientId && staples.has(l.ingredientId) ? 'shaker-outline' : 'cart-outline'} />}
                    right={() => <Text style={styles.qty}>{formatCookingQty(l.qty, l.unit)}</Text>}
                  />
                );
              })}

          <Text variant="titleMedium">Elkészítés</Text>
          <Text variant="bodySmall" style={styles.muted}>
            Koppints egy lépésre, ha megvan: így főzés közben is látod, hol tartasz.
          </Text>
          {recipe.steps.map((step, idx) => {
            const done = doneSteps.has(idx);
            return (
              <Checkbox.Item
                key={idx}
                mode="android"
                position="leading"
                status={done ? 'checked' : 'unchecked'}
                label={`${idx + 1}. ${step}`}
                labelStyle={[styles.stepLabel, done && styles.stepDone]}
                labelVariant="bodyLarge"
                style={styles.step}
                onPress={() =>
                  setDoneSteps((prev) => {
                    const next = new Set(prev);
                    if (next.has(idx)) next.delete(idx);
                    else next.add(idx);
                    return next;
                  })
                }
              />
            );
          })}
        </>
      )}
      {planOpen && (
        <PlanIntoDialog
          recipeId={recipe.id}
          onDismiss={() => setPlanOpen(false)}
          onPick={(mealId, label) => {
            setPlanOpen(false);
            withUndo(`Betervezve: ${label}. A terv többi részét újraterveztem.`, () => swapMeal(db, mealId, recipe.id));
          }}
        />
      )}
    </ScrollView>
  );
}

function PlanIntoDialog({ recipeId, onDismiss, onPick }: { recipeId: string; onDismiss: () => void; onPick: (mealId: string, label: string) => void }) {
  const slots = useMemo(() => plannableSlots(getDb(), recipeId), [recipeId]);
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title>Melyik étkezés helyett?</Dialog.Title>
        <Dialog.ScrollArea>
          <ScrollView>
            {slots.length === 0 && <Text style={styles.pad}>Nincs olyan közelgő étkezés a tervben, amelyikre ez a recept illik. Előbb készíts tervet.</Text>}
            {slots.map((m) => {
              const label = `${formatShortDate(m.date, true)} ${MEAL_LABELS[m.mealType].toLowerCase()}`;
              return <List.Item key={m.id} title={label} description={`most: ${m.recipeName}`} onPress={() => onPick(m.id, label)} left={(p) => <List.Icon {...p} icon="calendar" />} />;
            })}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Mégse</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  gap: { gap: 4 },
  muted: { opacity: 0.7 },
  qty: { alignSelf: 'center' },
  step: { paddingHorizontal: 0, paddingVertical: 4 },
  stepLabel: { textAlign: 'left' },
  stepDone: { textDecorationLine: 'line-through', opacity: 0.5 },
  dialog: { maxHeight: '80%' },
  headerActions: { flexDirection: 'row' },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  pad: { padding: 16 },
  flex: { flex: 1 },
});
