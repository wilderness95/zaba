import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, FAB, Icon, IconButton, List, Menu, Searchbar, SegmentedButtons, Text, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listPantry, patchPantryItem, type PantryRow } from '@/db/repositories/pantryRepo';
import { discardPantryItem, consumePantryItem } from '@/services/foodLog';
import { todayIso } from '@/domain/dates';
import { effectiveExpiry, expiryStatus } from '@/domain/expiry';
import { formatQty } from '@/domain/format';
import { normalizeText } from '@/domain/search';
import type { Storage } from '@/domain/types';
import { AddPantryDialog } from '@/ui/AddPantryDialog';
import { ExpiryChip } from '@/ui/ExpiryChip';
import { useFeedback } from '@/ui/Feedback';
import { STORAGE_LABELS } from '@/ui/labels';
import { useFocusData } from '@/ui/useFocusData';

type Filter = 'all' | Storage;

const LEVEL_LABELS = { ok: 'van', low: 'kevés', out: 'elfogyott' } as const;
const STORAGE_ICONS: Record<Storage, string> = { fridge: 'fridge-outline', freezer: 'snowflake', pantry: 'archive-outline' };

export default function PantryScreen() {
  const db = getDb();
  const theme = useTheme();
  const { withUndo } = useFeedback();
  const [rows] = useFocusData(() => listPantry(db));
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const today = todayIso();

  const decorated = useMemo(
    () =>
      (rows ?? []).map((row) => {
        const expiry = effectiveExpiry(row, row.shelfLifeOpenedDays);
        return { row, expiry, ...expiryStatus(expiry, today) };
      }),
    [rows, today],
  );

  const q = normalizeText(query);
  const matching = decorated.filter((d) => !q || normalizeText(d.row.ingredientName).includes(q));
  const countOf = (loc: Storage) => matching.filter((d) => d.row.location === loc).length;
  const visible = matching.filter((d) => filter === 'all' || d.row.location === filter);
  const sections = (['fridge', 'freezer', 'pantry'] as Storage[])
    .map((loc) => ({
      loc,
      items: visible
        .filter((d) => d.row.location === loc)
        .sort((a, b) => (a.expiry ?? '9999').localeCompare(b.expiry ?? '9999')),
    }))
    .filter((s) => s.items.length > 0);

  const act = (message: string, fn: () => void) => {
    setMenuFor(null);
    withUndo(message, fn);
  };

  const rowMenu = (row: PantryRow) => {
    const name = row.ingredientName;
    return (
      <Menu
        visible={menuFor === row.id}
        onDismiss={() => setMenuFor(null)}
        anchor={<IconButton icon="dots-vertical" onPress={() => setMenuFor(row.id)} accessibilityLabel={`${name} műveletek`} />}
      >
        {row.level ? (
          <>
            <Menu.Item leadingIcon="check" title="Van" onPress={() => act(`${name}: van`, () => patchPantryItem(db, row.id, { level: 'ok' }))} />
            <Menu.Item leadingIcon="alert-outline" title="Kevés" onPress={() => act(`${name}: kevés`, () => patchPantryItem(db, row.id, { level: 'low' }))} />
            <Menu.Item leadingIcon="close" title="Elfogyott" onPress={() => act(`${name}: elfogyott`, () => patchPantryItem(db, row.id, { level: 'out' }))} />
          </>
        ) : (
          <>
            <Menu.Item
              leadingIcon="circle-half-full"
              title="Felét felhasználtam"
              onPress={() =>
                act(`${name}: ${formatQty(row.qty / 2, row.unit)} maradt.`, () =>
                  consumePantryItem(db, row.id, 0.5, today),
                )
              }
            />
            {!row.openedAt && (
              <Menu.Item leadingIcon="package-variant" title="Felbontottam" onPress={() => act(`${name} felbontva.`, () => patchPantryItem(db, row.id, { openedAt: today }))} />
            )}
            <Menu.Item leadingIcon="check-all" title="Elfogyott" onPress={() => act(`${name} elfogyott.`, () => consumePantryItem(db, row.id, 1, today))} />
            <Menu.Item leadingIcon="delete-outline" title="Kidobtam" onPress={() => act(`${name} kidobva.`, () => discardPantryItem(db, row.id, today))} />
          </>
        )}
        {row.location !== 'freezer' && !row.level && (
          <Menu.Item leadingIcon="snowflake" title="Lefagyasztottam" onPress={() => act(`${name} a fagyasztóba került.`, () => patchPantryItem(db, row.id, { location: 'freezer' }))} />
        )}
        <Menu.Item
          leadingIcon="pencil-outline"
          title="Szerkesztés"
          onPress={() => {
            setMenuFor(null);
            router.push({ pathname: '/pantry/[id]', params: { id: row.id } });
          }}
        />
      </Menu>
    );
  };

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Searchbar placeholder="Keresés a készletben" value={query} onChangeText={setQuery} />

        <SegmentedButtons
          value={filter}
          onValueChange={(v) => setFilter(v as Filter)}
          buttons={[
            { value: 'all', label: `Mind (${matching.length})` },
            { value: 'fridge', label: `Hűtő (${countOf('fridge')})` },
            { value: 'freezer', label: `Fagyasztó (${countOf('freezer')})` },
            { value: 'pantry', label: `Kamra (${countOf('pantry')})` },
          ]}
        />

        {rows && rows.length === 0 && (
          <View style={styles.empty}>
            <Icon source="fridge-outline" size={48} color={theme.colors.outline} />
            <Text variant="titleMedium">Üres a készlet</Text>
            <Text style={[styles.muted, styles.center]}>Vidd fel, mi van itthon: a tervező ebből indul, és a lejárókat előre veszi.</Text>
            <Button mode="contained" icon="plus" onPress={() => setAddOpen(true)}>
              Tételek felvitele
            </Button>
          </View>
        )}
        {rows && rows.length > 0 && visible.length === 0 && <Text style={[styles.muted, styles.center]}>Nincs találat.</Text>}

        {sections.map((s) => (
          <View key={s.loc}>
            <View style={styles.subheader}>
              <Icon source={STORAGE_ICONS[s.loc]} size={18} color={theme.colors.primary} />
              <Text variant="titleSmall" style={{ color: theme.colors.primary }}>
                {STORAGE_LABELS[s.loc]}
              </Text>
            </View>
            {s.items.map(({ row, status, daysLeft }) => (
              <View key={row.id} style={styles.row}>
                <Pressable
                  style={styles.rowMain}
                  onPress={() => router.push({ pathname: '/pantry/[id]', params: { id: row.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.ingredientName} szerkesztése`}
                >
                  <View style={styles.flex}>
                    <Text variant="bodyLarge">{row.ingredientName}</Text>
                    <Text variant="bodySmall" style={styles.muted}>
                      {describe(row)}
                    </Text>
                  </View>
                  {!row.level && <ExpiryChip status={status} daysLeft={daysLeft} />}
                </Pressable>
                {rowMenu(row)}
              </View>
            ))}
          </View>
        ))}

        <Card mode="outlined" onPress={() => router.push('/products')} style={styles.products}>
          <Card.Title
            title="Kedvenc termékek"
            subtitle="Kiszerelés, ár és kalória: ezekből tervez a bevásárlásnál"
            subtitleNumberOfLines={2}
            left={(p) => <List.Icon {...p} icon="star-outline" />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
          />
        </Card>
      </ScrollView>
      <FAB icon="plus" label="Hozzáadás" style={styles.fab} onPress={() => setAddOpen(true)} />
      <AddPantryDialog visible={addOpen} onDismiss={() => setAddOpen(false)} />
    </View>
  );
}

function describe(row: PantryRow): string {
  const parts = [row.level ? LEVEL_LABELS[row.level] : formatQty(row.qty, row.unit)];
  if (row.openedAt) parts.push('felbontva');
  return parts.join(' · ');
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 10, paddingBottom: 112, maxWidth: 720, width: '100%', alignSelf: 'center' },
  empty: { alignItems: 'center', padding: 24, gap: 8 },
  center: { textAlign: 'center' },
  muted: { opacity: 0.7 },
  subheader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingLeft: 4 },
  products: { marginTop: 8 },
  fab: { position: 'absolute', right: 16, bottom: 16 },
});
