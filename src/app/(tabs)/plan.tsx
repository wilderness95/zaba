import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Card, List, Text, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { getActivePlan, getPlanSummary, listPlannedMeals } from '@/db/repositories/planRepo';
import { getSettings } from '@/db/repositories/settingsRepo';
import { addDays, formatShortDate, todayIso } from '@/domain/dates';
import { formatHuf } from '@/domain/format';
import { generatePlan, replanFromToday } from '@/services/planService';
import { useFeedback } from '@/ui/Feedback';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { MealListItem } from '@/ui/MealListItem';
import { Stepper } from '@/ui/Stepper';
import { Tag } from '@/ui/Tag';
import { useFocusData } from '@/ui/useFocusData';

export default function PlanScreen() {
  const db = getDb();
  const theme = useTheme();
  const [data, reload] = useFocusData(() => {
    const plan = getActivePlan(db);
    const settings = getSettings(db);
    return {
      plan,
      settings,
      summary: plan ? getPlanSummary(plan) : null,
      meals: plan ? listPlannedMeals(db, plan.id) : [],
    };
  });
  const [days, setDays] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const { withUndo } = useFeedback();
  const [error, setError] = useState<string | null>(null);
  const [confirmNew, setConfirmNew] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showPast, setShowPast] = useState(false);

  if (!data) return null;
  const { plan, settings, summary, meals } = data;
  const planDays = days ?? settings.defaultPlanDays;
  const today = todayIso();

  const run = () => {
    setBusy(true);
    setError(null);
    // Let the spinner render before the (synchronous) planner runs.
    setTimeout(() => {
      try {
        if (withUndo(`Elkészült a ${planDays} napos terv.`, () => generatePlan(db, today, planDays))) setShowForm(false);
        reload();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    }, 30);
  };

  const form = (
    <Card mode="outlined">
      <Card.Title title={plan ? 'Új terv készítése' : 'Még nincs terv'} subtitle={`Kezdés: ma (${formatShortDate(today, true)})`} />
      <Card.Content style={styles.gap}>
        <Stepper label="Időszak" value={planDays} onChange={setDays} min={settings.minPlanDays} max={28} suffix="nap" />
        <Text variant="bodySmall" style={styles.muted}>
          A tervező a készletből indul ki, a hamarabb lejáró dolgokat használja fel először, és összeállítja, mit kell még
          venni.
        </Text>
        {error && <Text style={{ color: theme.colors.error }}>{error}</Text>}
      </Card.Content>
      <Card.Actions>
        {plan && <Button onPress={() => setShowForm(false)}>Mégse</Button>}
        <Button mode="contained" onPress={run} disabled={busy} icon="auto-fix">
          Terv készítése
        </Button>
      </Card.Actions>
    </Card>
  );

  const dates = plan ? Array.from({ length: plan.days }, (_, i) => addDays(plan.startDate, i)) : [];
  const pastDates = dates.filter((d) => d < today);
  const upcomingDates = dates.filter((d) => d >= today);

  const dayCard = (date: string) => {
    const dayMeals = meals.filter((m) => m.date === date);
    // From the meals themselves, so cooked and swapped meals count too (the summary is from planning time).
    const eaten = dayMeals.filter((m) => m.status !== 'skipped' && m.details?.kcalPerPortion);
    const kcal = eaten.length ? eaten.reduce((a, m) => a + (m.details?.kcalPerPortion ?? 0), 0) : null;
    const minutes = dayMeals.filter((m) => !m.isLeftoverOf && m.status !== 'skipped').reduce((a, m) => a + (m.details?.activeMinutes ?? 0), 0);
    const leftovers = dayMeals.filter((m) => m.isLeftoverOf).length;
    const isToday = date === today;
    const allDone = dayMeals.length > 0 && dayMeals.every((m) => m.status !== 'planned');
    return (
      <Card
        key={date}
        mode={isToday ? 'elevated' : 'outlined'}
        style={[styles.dayCard, isToday && { borderColor: theme.colors.primary, borderWidth: 2 }, date < today && styles.past]}
      >
        <View style={styles.dayHeader}>
          <View style={styles.flex}>
            <Text variant="titleMedium">
              {isToday ? 'Ma, ' : date === addDays(today, 1) ? 'Holnap, ' : ''}
              {formatShortDate(date, true)}
            </Text>
            <Text variant="bodySmall" style={styles.muted}>
              {[
                minutes > 0 ? `${minutes} perc főzés` : 'nincs főzés',
                leftovers > 0 ? `${leftovers} maradék` : null,
                kcal ? `${Math.round(kcal)} kcal/fő` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          {allDone && <Tag tone="good" icon="check-all" label="kész" />}
        </View>
        {dayMeals.length === 0 && <Text style={[styles.muted, styles.pad]}>Nincs tervezett étkezés.</Text>}
        {dayMeals.map((m) => (
          <MealListItem key={m.id} meal={m} />
        ))}
      </Card>
    );
  };
  const avgKcal = summary
    ? (() => {
        const known = summary.kcalPerAdultByDay.filter((k): k is number => k !== null);
        return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
      })()
    : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {busy && (
        <View style={styles.busy}>
          <ActivityIndicator />
          <Text>Terv készül…</Text>
        </View>
      )}

      {(!plan || showForm) && form}

      {plan && summary && !showForm && (
        <Card mode="outlined">
          <Card.Title
            title={`${formatShortDate(plan.startDate)} – ${formatShortDate(addDays(plan.startDate, plan.days - 1))}`}
            subtitle={`${plan.days} napos terv`}
          />
          <Card.Content style={styles.gap}>
            <View style={styles.stats}>
              <Stat label="Vásárlás" value={formatHuf(summary.totalCostHuf)} sub={summary.budgetHuf ? `keret: ${formatHuf(summary.budgetHuf)}` : undefined} />
              <Stat
                label="kcal / fő / nap"
                value={avgKcal ? String(Math.round(avgKcal)) : '–'}
                sub={summary.kcalTargetPerDay ? `cél: ${Math.round(summary.kcalTargetPerDay)}` : undefined}
              />
              <Stat label="Várható pazarlás" value={formatHuf(summary.wasteValueHuf)} />
            </View>
            {summary.warnings.length > 0 && (
              <List.Accordion title={`Figyelmeztetések (${summary.warnings.length})`} left={(p) => <List.Icon {...p} icon="alert-outline" />}>
                {summary.warnings.map((w, i) => (
                  <List.Item key={i} title={w} titleNumberOfLines={3} />
                ))}
              </List.Accordion>
            )}
          </Card.Content>
          <Card.Actions>
            <Button
              icon="calendar-refresh"
              disabled={busy}
              onPress={() => {
                setBusy(true);
                setTimeout(() => {
                  try {
                    withUndo('Újraterveztem mától a mostani készlet alapján.', () => replanFromToday(db));
                    reload();
                  } finally {
                    setBusy(false);
                  }
                }, 30);
              }}
            >
              Újratervezés mától
            </Button>
            <Button onPress={() => setConfirmNew(true)} icon="refresh">
              Új terv
            </Button>
          </Card.Actions>
          <Card.Content>
            <Text variant="bodySmall" style={styles.muted}>
              Újratervezéskor a megfőzött, kihagyott és zárolt étkezések maradnak, a többit a mostani készletből tervezi újra.
            </Text>
          </Card.Content>
        </Card>
      )}

      {plan && !showForm && pastDates.length > 0 && (
        <List.Accordion
          title={`Korábbi napok (${pastDates.length})`}
          left={(p) => <List.Icon {...p} icon="history" />}
          expanded={showPast}
          onPress={() => setShowPast((v) => !v)}
          style={styles.accordion}
        >
          {pastDates.map((date) => dayCard(date))}
        </List.Accordion>
      )}
      {plan && !showForm && upcomingDates.map((date) => dayCard(date))}
      {plan && !showForm && upcomingDates.length === 0 && (
        <Card mode="outlined">
          <Card.Content style={styles.gap}>
            <Text variant="titleMedium">Lejárt a terv</Text>
            <Text style={styles.muted}>Készíts újat: a mostani készletből indul, és a maradékokat is beleszámolja.</Text>
          </Card.Content>
          <Card.Actions>
            <Button mode="contained" icon="auto-fix" onPress={() => setShowForm(true)}>
              Új terv
            </Button>
          </Card.Actions>
        </Card>
      )}

      <ConfirmDialog
        visible={confirmNew}
        title="Új terv?"
        message="A jelenlegi terv archiválódik, és a bevásárlólista is újra készül."
        confirmLabel="Tovább"
        onDismiss={() => setConfirmNew(false)}
        onConfirm={() => {
          setConfirmNew(false);
          setShowForm(true);
        }}
      />
    </ScrollView>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="labelSmall" style={styles.muted}>
        {label}
      </Text>
      <Text variant="titleMedium">{value}</Text>
      {sub && (
        <Text variant="labelSmall" style={styles.muted}>
          {sub}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  gap: { gap: 8 },
  muted: { opacity: 0.7 },
  busy: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', padding: 8 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1 },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  dayCard: { overflow: 'hidden' },
  past: { opacity: 0.75 },
  pad: { paddingHorizontal: 16, paddingBottom: 12 },
  flex: { flex: 1 },
  accordion: { backgroundColor: 'transparent' },
});
