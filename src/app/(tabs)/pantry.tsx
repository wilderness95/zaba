import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Banner, Card, FAB, List, Portal, SegmentedButtons, Text } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listPantry, type PantryRow } from '@/db/repositories/pantryRepo';
import { todayIso } from '@/domain/dates';
import { effectiveExpiry, expiryStatus } from '@/domain/expiry';
import { formatQty } from '@/domain/format';
import type { Storage } from '@/domain/types';
import { ExpiryChip } from '@/ui/ExpiryChip';
import { STORAGE_LABELS } from '@/ui/labels';
import { useFocusData } from '@/ui/useFocusData';

type Filter = 'all' | Storage;

const LEVEL_LABELS = { ok: 'van', low: 'kevés', out: 'elfogyott' } as const;

export default function PantryScreen() {
  const [rows] = useFocusData(() => listPantry(getDb()));
  const [filter, setFilter] = useState<Filter>('all');
  const [fabOpen, setFabOpen] = useState(false);
  const [isFocused, setIsFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => {
        setIsFocused(false);
        setFabOpen(false);
      };
    }, []),
  );
  const today = todayIso();

  const decorated = useMemo(
    () =>
      (rows ?? []).map((row) => {
        const expiry = effectiveExpiry(row, row.shelfLifeOpenedDays);
        return { row, expiry, ...expiryStatus(expiry, today) };
      }),
    [rows, today],
  );

  const urgent = decorated.filter((d) => ['expired', 'today', 'soon'].includes(d.status));
  const visible = decorated.filter((d) => filter === 'all' || d.row.location === filter);
  const sections = (['fridge', 'freezer', 'pantry'] as Storage[])
    .map((loc) => ({
      loc,
      items: visible
        .filter((d) => d.row.location === loc)
        .sort((a, b) => (a.expiry ?? '9999').localeCompare(b.expiry ?? '9999')),
    }))
    .filter((s) => s.items.length > 0);

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.container}>
        <Banner visible={urgent.length > 0} icon="alert-circle-outline">
          {urgent.length} tétel hamarosan lejár vagy már lejárt:{' '}
          {urgent.map((u) => u.row.ingredientName).join(', ')}
        </Banner>

        <Card mode="outlined" onPress={() => router.push('/products')}>
          <Card.Title
            title="Kedvenc termékek"
            subtitle="Kiszerelés, ár és kalória"
            left={(p) => <List.Icon {...p} icon="star-outline" />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
          />
        </Card>

        <SegmentedButtons
          value={filter}
          onValueChange={(v) => setFilter(v as Filter)}
          buttons={[
            { value: 'all', label: 'Mind' },
            { value: 'fridge', label: 'Hűtő' },
            { value: 'freezer', label: 'Fagyasztó' },
            { value: 'pantry', label: 'Kamra' },
          ]}
        />

        {rows && rows.length === 0 && (
          <View style={styles.empty}>
            <Text variant="titleMedium">Üres a készlet</Text>
            <Text style={styles.muted}>A + gombbal vehetsz fel tételeket.</Text>
          </View>
        )}

        {sections.map((s) => (
          <List.Section key={s.loc}>
            <List.Subheader>
              {STORAGE_LABELS[s.loc]} ({s.items.length})
            </List.Subheader>
            {s.items.map(({ row, status, daysLeft }) => (
              <List.Item
                key={row.id}
                title={row.ingredientName}
                description={describe(row)}
                onPress={() => router.push({ pathname: '/pantry/[id]', params: { id: row.id } })}
                right={() => <ExpiryChip status={status} daysLeft={daysLeft} />}
              />
            ))}
          </List.Section>
        ))}
      </ScrollView>
      <Portal>
        <FAB.Group
          open={fabOpen}
          visible={isFocused}
          icon={fabOpen ? 'close' : 'plus'}
          style={styles.fabGroup}
          accessibilityLabel="Új tétel"
          onStateChange={({ open }) => setFabOpen(open)}
          actions={[
            { icon: 'pencil-plus-outline', label: 'Kézzel', onPress: () => router.push('/pantry/add') },
            { icon: 'text-box-plus-outline', label: 'Szövegből', onPress: () => router.push('/pantry/text') },
            { icon: 'barcode-scan', label: 'Vonalkóddal', onPress: () => router.push('/pantry/barcode') },
            { icon: 'receipt-text-outline', label: 'Blokkfotóról', onPress: () => router.push('/pantry/receipt') },
          ]}
        />
      </Portal>
    </View>
  );
}

function describe(row: PantryRow): string {
  const parts = [row.level ? LEVEL_LABELS[row.level] : formatQty(row.qty, row.unit)];
  if (row.openedAt) parts.push('felbontva');
  return parts.join(' · ');
}

const styles = StyleSheet.create({
  // Keeps the button above the tab bar (the group is rendered in a portal over the whole screen).
  fabGroup: { paddingBottom: 56 },
  flex: { flex: 1 },
  container: { padding: 16, gap: 12, paddingBottom: 96, maxWidth: 720, width: '100%', alignSelf: 'center' },
  empty: { alignItems: 'center', padding: 32, gap: 4 },
  muted: { opacity: 0.7 },
});
