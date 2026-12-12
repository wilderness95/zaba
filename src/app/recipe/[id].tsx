import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Card, Chip, List, Text } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients } from '@/db/repositories/ingredientRepo';
import { getPlannedMeal } from '@/db/repositories/planRepo';
import { getRecipeDetail } from '@/db/repositories/recipeRepo';
import { formatShortDate } from '@/domain/dates';
import { formatCookingQty, formatHuf, formatNumber } from '@/domain/format';
import { MEAL_LABELS } from '@/ui/labels';
import { MealActions } from '@/ui/MealActions';
import { Placeholder } from '@/ui/Placeholder';

export default function RecipeScreen() {
  const { id, mealId } = useLocalSearchParams<{ id: string; mealId?: string }>();
  const db = getDb();
  const [version, setVersion] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const meal = useMemo(() => (mealId ? getPlannedMeal(db, mealId) : undefined), [db, mealId, version]);
  // After "Csere" the meal points to another recipe.
  const recipeId = meal?.recipeId ?? id;
  const recipe = useMemo(() => getRecipeDetail(db, recipeId), [db, recipeId]);
  const names = useMemo(() => new Map(listIngredients(db).map((i) => [i.id, i.name])), [db]);
  const source = useMemo(() => (meal?.isLeftoverOf ? getPlannedMeal(db, meal.isLeftoverOf) : undefined), [db, meal]);

  if (!recipe) return <Placeholder title="Ez a recept nem található" />;

  const planned = meal?.details?.ingredients;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Stack.Screen options={{ title: recipe.name }} />
      <Text variant="headlineSmall">{recipe.name}</Text>
      <View style={styles.chips}>
        <Chip compact icon="clock-outline">
          {recipe.activeMinutes} perc munka{recipe.totalMinutes > recipe.activeMinutes ? `, ${recipe.totalMinutes} perc összesen` : ''}
        </Chip>
        {recipe.tags.map((t) => (
          <Chip compact key={t}>
            {t}
          </Chip>
        ))}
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
            : recipe.lines.map((l, idx) => (
                <List.Item
                  key={idx}
                  title={l.name}
                  description={l.optional ? 'opcionális' : undefined}
                  right={() => <Text style={styles.qty}>{formatCookingQty(l.qty, l.unit)}</Text>}
                />
              ))}

          <Text variant="titleMedium">Elkészítés</Text>
          {recipe.steps.map((step, idx) => (
            <View key={idx} style={styles.step}>
              <Text variant="titleSmall" style={styles.stepNo}>
                {idx + 1}.
              </Text>
              <Text style={styles.flex}>{step}</Text>
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  gap: { gap: 4 },
  muted: { opacity: 0.7 },
  qty: { alignSelf: 'center' },
  step: { flexDirection: 'row', gap: 8 },
  stepNo: { width: 24 },
  flex: { flex: 1 },
});
