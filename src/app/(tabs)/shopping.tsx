import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Dialog, Icon, List, Portal, ProgressBar, Text, TextInput, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients, type Ingredient } from '@/db/repositories/ingredientRepo';
import { getActivePlan, listShopping, type ShoppingRow } from '@/db/repositories/planRepo';
import { formatShortDate } from '@/domain/dates';
import { formatHuf, formatNumber, parseDecimal } from '@/domain/format';
import { describeAmount, shoppingListText } from '@/domain/shoppingText';
import { addExtraShoppingItem, markStapleAtHome, toggleShoppingItem } from '@/services/planService';
import { categoryMeta } from '@/ui/categories';
import { useFeedback } from '@/ui/Feedback';
import { IngredientPicker } from '@/ui/IngredientPicker';
import { shareText } from '@/ui/share';
import { useFocusData } from '@/ui/useFocusData';

const toTextItem = (i: ShoppingRow) => ({
  name: i.productName ?? i.ingredientName,
  category: i.category,
  qty: i.qty,
  unit: i.unit,
  packages: i.packages,
  isProduct: i.productId !== null,
  costHuf: i.costHuf,
  checked: i.checked,
  isStaple: i.isStaple,
});

export default function ShoppingScreen() {
  const db = getDb();
  const theme = useTheme();
  const { notify, withUndo } = useFeedback();
  const [addOpen, setAddOpen] = useState(false);
  const [boughtOpen, setBoughtOpen] = useState(false);
  const [data, reload] = useFocusData(() => {
    const plan = getActivePlan(db);
    return { plan, items: plan ? listShopping(db, plan.id) : [] };
  });
  if (!data) return null;
  const { plan, items } = data;

  if (!plan) {
    return (
      <View style={styles.empty}>
        <Icon source="cart-outline" size={48} color={theme.colors.outline} />
        <Text variant="titleMedium">Még nincs terv</Text>
        <Text style={styles.muted}>A bevásárlólista a tervvel együtt készül.</Text>
        <Button mode="contained" icon="calendar-plus" onPress={() => router.push('/plan')}>
          Terv készítése
        </Button>
      </View>
    );
  }

  const open = items.filter((i) => !i.checked);
  const bought = items.filter((i) => i.checked);
  const total = items.reduce((sum, i) => sum + (i.costHuf ?? 0), 0);
  const remaining = open.reduce((sum, i) => sum + (i.costHuf ?? 0), 0);
  const trips = [...new Set(open.filter((i) => !i.isStaple).map((i) => i.shopDate ?? plan.startDate))].sort();
  const staples = open.filter((i) => i.isStaple);

  const toggle = (item: ShoppingRow) => {
    toggleShoppingItem(db, item, !item.checked);
    reload();
  };

  const share = async () => {
    const text = shoppingListText(items.map(toTextItem), categoryMeta);
    const result = await shareText(text, 'Bevásárlólista');
    if (result === 'copied') notify('A lista a vágólapra került.');
    if (result === 'failed') notify('Nem sikerült megosztani a listát.');
  };

  const row = (item: ShoppingRow, opts: { staple?: boolean } = {}) => (
    <View key={item.id} style={styles.row}>
      <Pressable
        style={styles.rowMain}
        onPress={() => toggle(item)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.checked }}
        accessibilityLabel={item.productName ?? item.ingredientName}
      >
        <Icon source={item.checked ? 'checkbox-marked' : 'checkbox-blank-outline'} size={24} color={item.checked ? theme.colors.primary : theme.colors.onSurfaceVariant} />
        <View style={styles.flex}>
          <Text variant="bodyLarge" style={item.checked && styles.checked}>
            {item.productName ?? item.ingredientName}
          </Text>
          <Text variant="bodySmall" style={styles.muted}>
            {describeAmount(toTextItem(item))}
          </Text>
        </View>
        <Text variant="bodyMedium" style={styles.muted}>
          {item.costHuf != null ? formatHuf(item.costHuf) : ''}
        </Text>
      </Pressable>
      {opts.staple && (
        <Button compact mode="text" onPress={() => withUndo(`${item.ingredientName}: van itthon, levettem a listáról.`, () => markStapleAtHome(db, item))}>
          Van itthon
        </Button>
      )}
    </View>
  );

  return (
    <>
      <ScrollView contentContainerStyle={styles.container}>
        <Card mode="outlined">
          <Card.Content style={styles.gap}>
            <View style={styles.summary}>
              <View>
                <Text variant="labelSmall" style={styles.muted}>
                  Még hátra
                </Text>
                <Text variant="headlineSmall">{formatHuf(remaining)}</Text>
              </View>
              <View style={styles.right}>
                <Text variant="labelSmall" style={styles.muted}>
                  Összesen {formatHuf(total)}
                </Text>
                <Text variant="titleMedium">
                  {bought.length} / {items.length} tétel
                </Text>
              </View>
            </View>
            <ProgressBar progress={items.length ? bought.length / items.length : 0} />
            <Text variant="bodySmall" style={styles.muted}>
              Koppints a tételre, ha megvetted: bekerül a készletbe.
            </Text>
          </Card.Content>
          <Card.Actions>
            <Button icon="plus" onPress={() => setAddOpen(true)}>
              Tétel hozzáadása
            </Button>
            <Button icon="share-variant" mode="contained-tonal" onPress={share} disabled={open.length === 0}>
              Megosztás
            </Button>
          </Card.Actions>
        </Card>

        {open.length === 0 && (
          <View style={styles.allDone}>
            <Icon source="check-circle-outline" size={40} color={theme.colors.primary} />
            <Text variant="titleMedium">{items.length ? 'Minden megvan!' : 'Semmit nem kell venni.'}</Text>
          </View>
        )}

        {trips.map((trip) => {
          const tripItems = open.filter((i) => !i.isStaple && (i.shopDate ?? plan.startDate) === trip);
          const categories = [...new Set(tripItems.map((i) => i.category))].sort((a, b) => categoryMeta(a).order - categoryMeta(b).order);
          return (
            <View key={trip}>
              {trips.length > 1 && (
                <Text variant="titleMedium" style={styles.trip}>
                  {trip === trips[0] ? 'Első bevásárlás' : 'Félidei bevásárlás'} · {formatShortDate(trip, true)}
                </Text>
              )}
              {categories.map((cat) => {
                const meta = categoryMeta(cat);
                return (
                  <View key={cat} style={styles.section}>
                    <View style={styles.subheader}>
                      <Icon source={meta.icon} size={18} color={theme.colors.primary} />
                      <Text variant="titleSmall" style={{ color: theme.colors.primary }}>
                        {meta.label}
                      </Text>
                    </View>
                    {tripItems
                      .filter((i) => i.category === cat)
                      .sort((a, b) => a.ingredientName.localeCompare(b.ingredientName, 'hu'))
                      .map((i) => row(i))}
                  </View>
                );
              })}
            </View>
          );
        })}

        {staples.length > 0 && (
          <View style={styles.section}>
            <View style={styles.subheader}>
              <Icon source="home-search-outline" size={18} color={theme.colors.secondary} />
              <Text variant="titleSmall" style={{ color: theme.colors.secondary }}>
                Nézd meg, van-e itthon
              </Text>
            </View>
            <Text variant="bodySmall" style={styles.muted}>
              Alapanyagok, amik sokszor megvannak. Ha van, nyomd meg a „Van itthon” gombot.
            </Text>
            {staples.map((i) => row(i, { staple: true }))}
          </View>
        )}

        {bought.length > 0 && (
          <List.Accordion
            title={`Megvettem (${bought.length})`}
            expanded={boughtOpen}
            onPress={() => setBoughtOpen((v) => !v)}
            left={(p) => <List.Icon {...p} icon="cart-check" />}
            style={styles.accordion}
          >
            {bought.map((i) => row(i))}
          </List.Accordion>
        )}
      </ScrollView>

      {addOpen && (
        <AddItemDialog
          onDismiss={() => setAddOpen(false)}
          onAdd={(ing, qty) => {
            setAddOpen(false);
            withUndo(`${ing.name} felkerült a listára.`, () => addExtraShoppingItem(db, ing.id, qty));
            reload();
          }}
        />
      )}
    </>
  );
}

function AddItemDialog({ onDismiss, onAdd }: { onDismiss: () => void; onAdd: (ing: Ingredient, qty: number) => void }) {
  const db = getDb();
  const [ingredients, setIngredients] = useState(() => listIngredients(db));
  const [ingredient, setIngredient] = useState<Ingredient | null>(null);
  const [qtyText, setQtyText] = useState('');
  const qty = parseDecimal(qtyText);
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>Mit vegyél még?</Dialog.Title>
        <Dialog.Content style={styles.gap}>
          <IngredientPicker
            ingredients={ingredients}
            value={ingredient}
            onChange={(ing) => {
              setIngredient(ing);
              if (ing) setQtyText(formatNumber(ing.typicalPackageQty ?? (ing.defaultUnit === 'db' ? 1 : 500)));
            }}
            onIngredientCreated={() => setIngredients(listIngredients(db))}
            autoFocus
          />
          {ingredient && (
            <TextInput
              mode="outlined"
              label="Mennyiség"
              keyboardType="decimal-pad"
              value={qtyText}
              onChangeText={setQtyText}
              right={<TextInput.Affix text={ingredient.defaultUnit} />}
            />
          )}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Mégse</Button>
          <Button disabled={!ingredient || qty === null || qty <= 0} onPress={() => ingredient && qty && onAdd(ingredient, qty)}>
            Hozzáadás
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8, paddingBottom: 96, maxWidth: 720, width: '100%', alignSelf: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  right: { alignItems: 'flex-end' },
  gap: { gap: 8 },
  muted: { opacity: 0.7 },
  trip: { marginTop: 12 },
  section: { marginTop: 8, gap: 2 },
  subheader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 4 },
  flex: { flex: 1 },
  checked: { textDecorationLine: 'line-through', opacity: 0.5 },
  allDone: { alignItems: 'center', gap: 6, paddingVertical: 16 },
  accordion: { marginTop: 8 },
});
