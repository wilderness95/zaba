import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, IconButton, Text } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients } from '@/db/repositories/ingredientRepo';
import { listPantry } from '@/db/repositories/pantryRepo';
import { getActivePlan, listPlannedMeals } from '@/db/repositories/planRepo';
import { addDays, formatShortDate, todayIso } from '@/domain/dates';
import { effectiveExpiry, expiryLabel, expiryStatus } from '@/domain/expiry';
import { describeMeal, MealListItem } from '@/ui/MealListItem';
import { MealActions } from '@/ui/MealActions';
import { useFocusData } from '@/ui/useFocusData';

export default function TodayScreen() {
  const db = getDb();
  const [data, reload] = useFocusData(() => {
    const today = todayIso();
    const plan = getActivePlan(db);
    const meals = plan ? listPlannedMeals(db, plan.id) : [];
    const names = new Map(listIngredients(db).map((i) => [i.id, i.name]));
    const urgent = listPantry(db)
      .map((p) => {
        const exp = effectiveExpiry(p, p.shelfLifeOpenedDays);
        return { p, ...expiryStatus(exp, today) };
      })
      .filter((x) => x.status === 'today' || x.status === 'soon' || x.status === 'expired');
    return { today, plan, meals, names, urgent };
  });
  if (!data) return null;
  const { today, plan, meals, names, urgent } = data;
  const tomorrow = addDays(today, 1);
  const todayMeals = meals.filter((m) => m.date === today);
  const tomorrowMeals = meals.filter((m) => m.date === tomorrow);
  const planEnd = plan ? addDays(plan.startDate, plan.days - 1) : null;
  const usedToday = new Set(todayMeals.flatMap((m) => m.details?.ingredients.map((i) => i.ingredientId) ?? []));

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="headlineSmall">{formatShortDate(today, true)}</Text>

      {!plan && (
        <Card mode="outlined">
          <Card.Title title="Még nincs terv" subtitle="Készíts egyet a meglévő készletből" />
          <Card.Actions>
            <Button mode="contained" onPress={() => router.push('/plan')}>
              Terv készítése
            </Button>
          </Card.Actions>
        </Card>
      )}

      {plan && planEnd && today > planEnd && (
        <Card mode="outlined">
          <Card.Title title="A terv véget ért" subtitle={`Utolsó nap: ${formatShortDate(planEnd)}`} />
          <Card.Actions>
            <Button mode="contained" onPress={() => router.push('/plan')}>
              Új terv
            </Button>
          </Card.Actions>
        </Card>
      )}

      {urgent.length > 0 && (
        <Card mode="outlined" style={styles.warn}>
          <Card.Title title="Hamarosan lejár" titleVariant="titleSmall" />
          <Card.Content style={styles.chips}>
            {urgent.map(({ p, status, daysLeft }) => (
              <Chip key={p.id} compact icon={usedToday.has(p.ingredientId) ? 'check' : 'alert-outline'}>
                {p.ingredientName}: {expiryLabel(status, daysLeft)}
              </Chip>
            ))}
          </Card.Content>
        </Card>
      )}

      {plan && todayMeals.length === 0 && planEnd && today <= planEnd && (
        <Text style={styles.muted}>Mára nincs tervezett étkezés.</Text>
      )}

      {todayMeals.map((meal) => (
        <Card key={meal.id} mode="elevated">
          <Card.Title
            title={meal.recipeName}
            subtitle={describeMeal(meal)}
            subtitleNumberOfLines={2}
            right={(props) => (
              <IconButton
                {...props}
                icon="book-open-variant"
                accessibilityLabel="Recept"
                onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: meal.recipeId, mealId: meal.id } })}
              />
            )}
          />
          <Card.Content style={styles.gap}>
            {!meal.isLeftoverOf && meal.details && (
              <View style={styles.chips}>
                {meal.details.ingredients.map((i, idx) => (
                  <Chip key={idx} compact icon={i.source === 'pantry' ? 'fridge-outline' : 'cart-outline'}>
                    {names.get(i.ingredientId) ?? i.ingredientId}
                  </Chip>
                ))}
              </View>
            )}
            {meal.details?.makesLeftover && meal.status === 'planned' && (
              <Text style={styles.muted}>Dupla adag: a fele egy későbbi étkezésre marad.</Text>
            )}
            <MealActions meal={meal} onChanged={reload} />
          </Card.Content>
        </Card>
      ))}

      {tomorrowMeals.length > 0 && (
        <View>
          <Text variant="titleMedium" style={styles.section}>
            Holnap
          </Text>
          {tomorrowMeals.map((m) => (
            <MealListItem key={m.id} meal={m} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  muted: { opacity: 0.7 },
  gap: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  warn: { borderColor: '#F57C00' },
  section: { marginTop: 8 },
});
