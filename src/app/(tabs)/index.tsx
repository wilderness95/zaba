import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Divider, Icon, IconButton, ProgressBar, Text, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients } from '@/db/repositories/ingredientRepo';
import { deletePantryItem, listPantry } from '@/db/repositories/pantryRepo';
import { getActivePlan, listPlannedMeals, type PlannedMealRow } from '@/db/repositories/planRepo';
import { addDays, formatShortDate, todayIso } from '@/domain/dates';
import { effectiveExpiry, expiryLabel, expiryStatus } from '@/domain/expiry';
import { formatQty } from '@/domain/format';
import { replanFromToday } from '@/services/planService';
import { useFeedback } from '@/ui/Feedback';
import { MEAL_LABELS } from '@/ui/labels';
import { MealActions } from '@/ui/MealActions';
import { describeMeal, MealListItem } from '@/ui/MealListItem';
import { Tag } from '@/ui/Tag';
import { useFocusData } from '@/ui/useFocusData';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 10) return 'Jó reggelt!';
  if (h < 18) return 'Szép napot!';
  return 'Jó estét!';
}

export default function TodayScreen() {
  const db = getDb();
  const theme = useTheme();
  const { withUndo } = useFeedback();
  const [replanning, setReplanning] = useState(false);

  const [data, reload] = useFocusData(() => {
    const today = todayIso();
    const plan = getActivePlan(db);
    const meals = plan ? listPlannedMeals(db, plan.id) : [];
    const names = new Map(listIngredients(db).map((i) => [i.id, i.name]));
    const pantry = listPantry(db);
    const decorated = pantry
      .filter((p) => !p.level)
      .map((p) => ({ p, ...expiryStatus(effectiveExpiry(p, p.shelfLifeOpenedDays), today) }));
    return {
      today,
      plan,
      meals,
      names,
      pantryCount: pantry.length,
      expired: decorated.filter((x) => x.status === 'expired'),
      soon: decorated.filter((x) => x.status === 'today' || x.status === 'soon'),
    };
  });
  if (!data) return null;
  const { today, plan, meals, names, pantryCount, expired, soon } = data;

  const tomorrow = addDays(today, 1);
  const todayMeals = meals.filter((m) => m.date === today);
  const tomorrowMeals = meals.filter((m) => m.date === tomorrow);
  const planEnd = plan ? addDays(plan.startDate, plan.days - 1) : null;
  const planOver = Boolean(planEnd && today > planEnd);
  const done = todayMeals.filter((m) => m.status !== 'planned').length;

  /** First upcoming planned meal that uses this ingredient from the pantry. */
  const plannedUse = (ingredientId: string): PlannedMealRow | undefined =>
    meals.find(
      (m) =>
        m.status === 'planned' &&
        m.date >= today &&
        m.details?.ingredients.some((i) => i.ingredientId === ingredientId && i.source === 'pantry'),
    );
  const unplannedSoon = soon.filter((s) => !plannedUse(s.p.ingredientId));

  const replan = () => {
    setReplanning(true);
    setTimeout(() => {
      try {
        withUndo('Újraterveztem, hogy a lejáró dolgok elfogyjanak.', () => replanFromToday(db));
      } finally {
        setReplanning(false);
        reload();
      }
    }, 30);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View>
        <Text variant="bodyMedium" style={styles.muted}>
          {greeting()}
        </Text>
        <Text variant="headlineSmall">{formatShortDate(today, true)}</Text>
      </View>

      {!plan && (
        <Card mode="outlined">
          <Card.Title title="Kezdjük!" subtitle="Három lépés, és megvan a heti terv" />
          <Card.Content style={styles.gap}>
            <Step done={pantryCount > 0} title="Vidd fel, mi van itthon" detail={pantryCount > 0 ? `${pantryCount} tétel a készletben` : 'Kézzel, szövegből, vonalkóddal vagy blokkfotóról'} onPress={() => router.push('/pantry')} />
            <Step done={false} title="Nézd át a beállításokat" detail="Háztartás, étkezések, főzési idő, keret" onPress={() => router.push('/settings')} />
            <Step done={false} title="Készíts tervet" detail="A meglévő készletből indul, a lejárókat előre veszi" onPress={() => router.push('/plan')} />
          </Card.Content>
          <Card.Actions>
            <Button mode="contained" icon="calendar-plus" onPress={() => router.push('/plan')}>
              Terv készítése
            </Button>
          </Card.Actions>
        </Card>
      )}

      {plan && planOver && planEnd && (
        <Card mode="outlined">
          <Card.Title title="A terv véget ért" subtitle={`Utolsó nap: ${formatShortDate(planEnd)}`} />
          <Card.Actions>
            <Button mode="contained" icon="calendar-plus" onPress={() => router.push('/plan')}>
              Új terv
            </Button>
          </Card.Actions>
        </Card>
      )}

      {expired.length > 0 && (
        <Card mode="outlined" style={{ borderColor: theme.colors.error }}>
          <Card.Title title="Lejárt" subtitle="A tervező ezekkel már nem számol" titleVariant="titleSmall" left={(p) => <Icon {...p} source="alert-circle-outline" color={theme.colors.error} />} />
          <Card.Content>
            {expired.map(({ p }) => (
              <View key={p.id} style={styles.itemRow}>
                <Text style={styles.flex}>
                  {p.ingredientName} · {formatQty(p.qty, p.unit)}
                </Text>
                <Button
                  compact
                  icon="delete-outline"
                  onPress={() => withUndo(`${p.ingredientName} kidobva.`, () => deletePantryItem(db, p.id))}
                >
                  Kidobtam
                </Button>
              </View>
            ))}
          </Card.Content>
        </Card>
      )}

      {soon.length > 0 && (
        <Card mode="outlined" style={{ borderColor: theme.colors.secondary }}>
          <Card.Title title="Hamarosan lejár" titleVariant="titleSmall" left={(p) => <Icon {...p} source="clock-alert-outline" color={theme.colors.secondary} />} />
          <Card.Content style={styles.gapSmall}>
            {soon.map(({ p, status, daysLeft }) => {
              const use = plannedUse(p.ingredientId);
              return (
                <View key={p.id} style={styles.itemRow}>
                  <View style={styles.flex}>
                    <Text>
                      {p.ingredientName} · {expiryLabel(status, daysLeft)}
                    </Text>
                    <Text variant="bodySmall" style={styles.muted}>
                      {use ? `Betervezve: ${use.date === today ? 'ma' : formatShortDate(use.date)} ${MEAL_LABELS[use.mealType].toLowerCase()} (${use.recipeName})` : 'Nincs betervezve'}
                    </Text>
                  </View>
                  <Tag label={use ? 'rendben' : 'figyelj rá'} tone={use ? 'good' : 'warn'} icon={use ? 'check' : 'alert-outline'} />
                </View>
              );
            })}
          </Card.Content>
          {plan && !planOver && unplannedSoon.length > 0 && (
            <Card.Actions>
              <Button icon="calendar-refresh" loading={replanning} disabled={replanning} onPress={replan}>
                Újratervezés, hogy elfogyjon
              </Button>
            </Card.Actions>
          )}
        </Card>
      )}

      {todayMeals.length > 0 && (
        <View style={styles.gapSmall}>
          <View style={styles.itemRow}>
            <Text variant="titleMedium" style={styles.flex}>
              Mai étkezések
            </Text>
            <Text variant="bodyMedium" style={styles.muted}>
              {done} / {todayMeals.length} kész
            </Text>
          </View>
          <ProgressBar progress={todayMeals.length ? done / todayMeals.length : 0} />
        </View>
      )}

      {plan && todayMeals.length === 0 && !planOver && <Text style={styles.muted}>Mára nincs tervezett étkezés.</Text>}

      {todayMeals.map((meal) => {
        const openRecipe = () => router.push({ pathname: '/recipe/[id]', params: { id: meal.recipeId, mealId: meal.id } });
        const finished = meal.status !== 'planned';
        return (
          <Card key={meal.id} mode={finished ? 'outlined' : 'elevated'} style={finished && styles.finished}>
            <Card.Title
              title={meal.recipeName}
              titleNumberOfLines={2}
              subtitle={describeMeal(meal)}
              subtitleNumberOfLines={2}
              right={(props) => <IconButton {...props} icon="book-open-variant" accessibilityLabel="Recept megnyitása" onPress={openRecipe} />}
            />
            <Card.Content style={styles.gap}>
              {!finished && !meal.isLeftoverOf && meal.details && (
                <View style={styles.tags}>
                  {meal.details.ingredients.map((i, idx) => (
                    <Tag
                      key={idx}
                      icon={i.source === 'pantry' ? 'fridge-outline' : 'cart-outline'}
                      tone={i.source === 'pantry' ? 'good' : 'neutral'}
                      label={names.get(i.ingredientId) ?? i.ingredientId}
                    />
                  ))}
                </View>
              )}
              {!finished && meal.details?.makesLeftover && <Text style={styles.muted}>Dupla adag: a fele egy későbbi étkezésre marad.</Text>}
              <MealActions meal={meal} onChanged={reload} />
            </Card.Content>
          </Card>
        );
      })}

      {tomorrowMeals.length > 0 && (
        <View>
          <Divider />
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

function Step({ done, title, detail, onPress }: { done: boolean; title: string; detail: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.itemRow}>
      <Icon source={done ? 'check-circle' : 'circle-outline'} size={22} color={done ? theme.colors.primary : theme.colors.outline} />
      <View style={styles.flex}>
        <Text variant="titleSmall">{title}</Text>
        <Text variant="bodySmall" style={styles.muted}>
          {detail}
        </Text>
      </View>
      <IconButton icon="chevron-right" onPress={onPress} accessibilityLabel={title} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 96, maxWidth: 720, width: '100%', alignSelf: 'center' },
  muted: { opacity: 0.7 },
  gap: { gap: 10 },
  gapSmall: { gap: 6 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  finished: { opacity: 0.75 },
  section: { marginTop: 12 },
});
