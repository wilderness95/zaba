import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Checkbox, List, Text } from 'react-native-paper';

import { getDb } from '@/db/client';
import { getActivePlan, listShopping, type ShoppingRow } from '@/db/repositories/planRepo';
import { formatShortDate } from '@/domain/dates';
import { formatHuf, formatNumber, formatQty } from '@/domain/format';
import { toggleShoppingItem } from '@/services/planService';
import { useFocusData } from '@/ui/useFocusData';

export default function ShoppingScreen() {
  const db = getDb();
  const [data, reload] = useFocusData(() => {
    const plan = getActivePlan(db);
    return { plan, items: plan ? listShopping(db, plan.id) : [] };
  });
  if (!data) return null;
  const { plan, items } = data;

  if (!plan) {
    return (
      <View style={styles.empty}>
        <Text variant="titleMedium">Még nincs terv</Text>
        <Text style={styles.muted}>A bevásárlólista a tervvel együtt készül.</Text>
        <Button mode="contained" onPress={() => router.push('/plan')}>
          Terv készítése
        </Button>
      </View>
    );
  }

  const total = items.reduce((sum, i) => sum + (i.costHuf ?? 0), 0);
  const remaining = items.filter((i) => !i.checked).reduce((sum, i) => sum + (i.costHuf ?? 0), 0);
  const trips = [...new Set(items.map((i) => i.shopDate ?? plan.startDate))].sort();

  const toggle = (item: ShoppingRow) => {
    toggleShoppingItem(db, item, !item.checked);
    reload();
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Card mode="outlined">
        <Card.Content style={styles.summary}>
          <View>
            <Text variant="labelSmall" style={styles.muted}>
              Összesen
            </Text>
            <Text variant="titleMedium">{formatHuf(total)}</Text>
          </View>
          <View>
            <Text variant="labelSmall" style={styles.muted}>
              Még hátra
            </Text>
            <Text variant="titleMedium">{formatHuf(remaining)}</Text>
          </View>
          <View>
            <Text variant="labelSmall" style={styles.muted}>
              Tételek
            </Text>
            <Text variant="titleMedium">
              {items.filter((i) => i.checked).length} / {items.length}
            </Text>
          </View>
        </Card.Content>
      </Card>
      <Text variant="bodySmall" style={styles.muted}>
        A kipipált tétel bekerül a készletbe. Ha visszaveszed a pipát, kikerül onnan.
      </Text>

      {items.length === 0 && <Text style={styles.muted}>Semmit nem kell venni, minden megvan itthon.</Text>}

      {trips.map((trip) => {
        const tripItems = items.filter((i) => (i.shopDate ?? plan.startDate) === trip);
        const categories = [...new Set(tripItems.map((i) => i.category))].sort((a, b) => a.localeCompare(b, 'hu'));
        return (
          <View key={trip}>
            {trips.length > 1 && (
              <Text variant="titleMedium" style={styles.trip}>
                {trip === plan.startDate ? 'Első bevásárlás' : 'Félidei bevásárlás'} ({formatShortDate(trip, true)})
              </Text>
            )}
            {categories.map((cat) => (
              <List.Section key={cat}>
                <List.Subheader>{cat}</List.Subheader>
                {tripItems
                  .filter((i) => i.category === cat)
                  .sort((a, b) => a.ingredientName.localeCompare(b.ingredientName, 'hu'))
                  .map((item) => (
                    <List.Item
                      key={item.id}
                      title={item.productName ?? item.ingredientName}
                      titleStyle={item.checked ? styles.checked : undefined}
                      description={describe(item)}
                      onPress={() => toggle(item)}
                      left={() => (
                        <Checkbox.Android status={item.checked ? 'checked' : 'unchecked'} onPress={() => toggle(item)} />
                      )}
                      right={() => <Text style={styles.price}>{item.costHuf != null ? formatHuf(item.costHuf) : ''}</Text>}
                    />
                  ))}
              </List.Section>
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

function describe(item: ShoppingRow): string {
  const parts: string[] = [];
  if (item.productId) parts.push(`${formatNumber(item.packages)} csomag (${formatQty(item.qty, item.unit)})`);
  else if (item.packages > 1 && item.unit !== 'db') {
    parts.push(`${formatNumber(item.packages)} × ${formatQty(item.qty / item.packages, item.unit)}`);
  } else parts.push(formatQty(item.qty, item.unit));
  if (item.isStaple) parts.push('alapanyag, csak ha nincs itthon');
  return parts.join(' · ');
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8, paddingBottom: 32, maxWidth: 720, width: '100%', alignSelf: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  summary: { flexDirection: 'row', justifyContent: 'space-between' },
  muted: { opacity: 0.7 },
  trip: { marginTop: 12 },
  checked: { textDecorationLine: 'line-through', opacity: 0.5 },
  price: { alignSelf: 'center' },
});
