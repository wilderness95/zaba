import { router, Stack } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { FAB, List, Text } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listProducts, type ProductRow } from '@/db/repositories/productRepo';
import { formatHuf, formatNumber, formatQty } from '@/domain/format';
import { useFocusData } from '@/ui/useFocusData';

export default function ProductsScreen() {
  const [rows] = useFocusData(() => listProducts(getDb()));

  return (
    <View style={styles.flex}>
      <Stack.Screen options={{ title: 'Kedvenc termékek' }} />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.muted}>
          A tervező ezeket a termékeket részesíti előnyben, és a bevásárlólistán ezek kiszerelésével számol.
        </Text>
        {rows && rows.length === 0 && (
          <View style={styles.empty}>
            <Text variant="titleMedium">Még nincs kedvenc termék</Text>
            <Text style={styles.muted}>A + gombbal vehetsz fel újat.</Text>
          </View>
        )}
        {rows?.map((p) => (
          <List.Item
            key={p.id}
            title={p.name}
            description={describe(p)}
            left={(props) => <List.Icon {...props} icon={p.favorite ? 'star' : 'star-outline'} />}
            right={(props) => <List.Icon {...props} icon="chevron-right" />}
            onPress={() => router.push({ pathname: '/products/[id]', params: { id: p.id } })}
          />
        ))}
      </ScrollView>
      <FAB
        icon="plus"
        style={styles.fab}
        onPress={() => router.push({ pathname: '/products/[id]', params: { id: 'new' } })}
        accessibilityLabel="Új termék"
      />
    </View>
  );
}

function describe(p: ProductRow): string {
  const parts = [p.ingredientName, formatQty(p.packageQty, p.unit)];
  if (p.priceHuf != null) parts.push(formatHuf(p.priceHuf));
  if (p.kcalPer100 != null) parts.push(`${formatNumber(p.kcalPer100, 0)} kcal/100 ${p.unit === 'ml' ? 'ml' : 'g'}`);
  return parts.join(' · ');
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 4, paddingBottom: 96, maxWidth: 720, width: '100%', alignSelf: 'center' },
  empty: { alignItems: 'center', padding: 32, gap: 4 },
  muted: { opacity: 0.7, marginBottom: 8 },
  fab: { position: 'absolute', right: 16, bottom: 16 },
});
