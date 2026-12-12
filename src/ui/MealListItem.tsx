import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { List, Text } from 'react-native-paper';

import type { PlannedMealRow } from '@/db/repositories/planRepo';
import { formatNumber } from '@/domain/format';
import { MEAL_ICONS, MEAL_LABELS } from './labels';

export function describeMeal(m: PlannedMealRow): string {
  const parts = [MEAL_LABELS[m.mealType], `${formatNumber(m.servings)} adag`];
  if (m.isLeftoverOf) parts.push('maradék, csak melegíteni');
  else if (m.details?.activeMinutes) parts.push(`${m.details.activeMinutes} perc`);
  if (m.details?.kcalPerPortion) parts.push(`${Math.round(m.details.kcalPerPortion)} kcal/adag`);
  return parts.join(' · ');
}

export function MealListItem({ meal, right }: { meal: PlannedMealRow; right?: React.ReactNode }) {
  const statusChip =
    meal.status === 'cooked' ? 'megfőzve' : meal.status === 'skipped' ? 'kihagyva' : meal.details?.makesLeftover ? 'dupla adag' : null;
  return (
    <List.Item
      title={meal.recipeName}
      description={describeMeal(meal)}
      descriptionNumberOfLines={2}
      titleStyle={meal.status === 'skipped' ? styles.skipped : undefined}
      left={(p) => <List.Icon {...p} icon={meal.locked ? 'lock-outline' : MEAL_ICONS[meal.mealType]} />}
      right={() => (
        <View style={styles.right}>
          {statusChip && (
            <View style={styles.chip}>
              <Text variant="labelMedium">{statusChip}</Text>
            </View>
          )}
          {right}
        </View>
      )}
      onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: meal.recipeId, mealId: meal.id } })}
    />
  );
}

const styles = StyleSheet.create({
  right: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  // Static tag: a Chip here would nest a button inside the pressable row on web.
  chip: { alignSelf: 'center', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: '#E8F5E9' },
  skipped: { textDecorationLine: 'line-through', opacity: 0.6 },
});
