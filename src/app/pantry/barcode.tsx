import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Card, HelperText, Switch, Text, TextInput } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients, type Ingredient } from '@/db/repositories/ingredientRepo';
import { addPantryItem } from '@/db/repositories/pantryRepo';
import { getProductByBarcode, saveProduct, type Product } from '@/db/repositories/productRepo';
import { todayIso } from '@/domain/dates';
import { formatNumber, formatQty, parseDecimal } from '@/domain/format';
import { isValidBarcode, type OffProduct } from '@/domain/off';
import { matchIngredient } from '@/domain/textParse';
import { convertQty } from '@/domain/units';
import { OffError, offByBarcode } from '@/services/openFoodFacts';
import { freshPantryInput } from '@/services/pantryService';
import { BarcodeScanner, canScanBarcodes } from '@/ui/BarcodeScanner';
import { IngredientPicker } from '@/ui/IngredientPicker';
import { describeOff } from '@/ui/OffSearchDialog';

type Found = { kind: 'local'; product: Product } | { kind: 'off'; product: OffProduct } | { kind: 'none'; code: string };

export default function PantryBarcodeScreen() {
  const db = getDb();
  const [ingredients, setIngredients] = useState(() => listIngredients(db));
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [ingredient, setIngredient] = useState<Ingredient | null>(null);
  const [qtyText, setQtyText] = useState('');
  const [count, setCount] = useState('1');
  const [saveAsProduct, setSaveAsProduct] = useState(true);

  const lookup = async (raw: string) => {
    const c = raw.trim();
    setError(null);
    setFound(null);
    if (!isValidBarcode(c)) {
      setError('Ez nem érvényes vonalkód.');
      return;
    }
    const local = getProductByBarcode(db, c);
    if (local) {
      setFound({ kind: 'local', product: local });
      setIngredient(ingredients.find((i) => i.id === local.ingredientId) ?? null);
      setQtyText(formatNumber(local.packageQty));
      return;
    }
    setLoading(true);
    try {
      const p = await offByBarcode(c);
      if (!p) {
        setFound({ kind: 'none', code: c });
        setIngredient(null);
        setQtyText('');
        return;
      }
      setFound({ kind: 'off', product: p });
      const match = matchIngredient(ingredients, p.name);
      const ing = match ? (ingredients.find((i) => i.id === match.id) ?? null) : null;
      setIngredient(ing);
      setQtyText(packageInIngredientUnit(p, ing));
    } catch (e) {
      setError(e instanceof OffError ? e.message : 'Hiba történt a keresés közben.');
    } finally {
      setLoading(false);
    }
  };

  const qty = parseDecimal(qtyText);
  const n = parseDecimal(count) ?? 1;
  const canSave = ingredient && qty !== null && qty > 0 && n > 0;

  const save = () => {
    if (!canSave || !ingredient || !found) return;
    let productId: string | null = found.kind === 'local' ? found.product.id : null;
    if (found.kind !== 'local' && saveAsProduct) {
      const off = found.kind === 'off' ? found.product : null;
      productId = saveProduct(db, null, {
        ingredientId: ingredient.id,
        name: off ? [off.brand, off.name].filter(Boolean).join(' ') : ingredient.name,
        packageQty: qty!,
        unit: ingredient.defaultUnit,
        priceHuf: null,
        kcalPer100: off?.kcalPer100 ?? ingredient.kcalPer100,
        protein: off?.protein ?? ingredient.protein,
        carbs: off?.carbs ?? ingredient.carbs,
        fat: off?.fat ?? ingredient.fat,
        barcode: found.kind === 'off' ? found.product.code : found.code,
        favorite: true,
      }).id;
    }
    addPantryItem(db, freshPantryInput(ingredient, qty! * n, ingredient.defaultUnit, todayIso(), productId));
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Bevitel vonalkóddal' }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {canScanBarcodes && (
          <Button mode="contained" icon="barcode-scan" onPress={() => setScanning(true)}>
            Vonalkód beolvasása
          </Button>
        )}
        <View style={styles.row}>
          <TextInput
            mode="outlined"
            dense
            style={styles.flex}
            label="Vonalkód"
            keyboardType="number-pad"
            value={code}
            onChangeText={setCode}
            onSubmitEditing={() => lookup(code)}
          />
          <Button mode={canScanBarcodes ? 'outlined' : 'contained'} onPress={() => lookup(code)} disabled={!code.trim() || loading}>
            Keresés
          </Button>
        </View>
        {error && <HelperText type="error">{error}</HelperText>}
        {loading && <ActivityIndicator />}

        {found && (
          <Card mode="outlined">
            <Card.Title
              title={
                found.kind === 'local' ? found.product.name : found.kind === 'off' ? found.product.name : 'Ismeretlen termék'
              }
              subtitle={
                found.kind === 'local'
                  ? `Kedvenc termék · ${formatQty(found.product.packageQty, found.product.unit)}`
                  : found.kind === 'off'
                    ? describeOff(found.product) || 'Open Food Facts'
                    : 'Az Open Food Facts sem ismeri. Add meg kézzel.'
              }
              subtitleNumberOfLines={2}
            />
            <Card.Content style={styles.gap}>
              {found.kind !== 'local' && (
                <IngredientPicker
                  ingredients={ingredients}
                  value={ingredient}
                  onChange={(ing) => {
                    setIngredient(ing);
                    if (ing && found.kind === 'off') setQtyText(packageInIngredientUnit(found.product, ing));
                  }}
                  onIngredientCreated={() => setIngredients(listIngredients(db))}
                />
              )}
              <View style={styles.row}>
                <TextInput
                  mode="outlined"
                  dense
                  style={styles.flex}
                  label="Kiszerelés"
                  keyboardType="decimal-pad"
                  value={qtyText}
                  onChangeText={setQtyText}
                  right={<TextInput.Affix text={ingredient?.defaultUnit ?? ''} />}
                />
                <TextInput mode="outlined" dense style={styles.small} label="Darab" keyboardType="number-pad" value={count} onChangeText={setCount} />
              </View>
              {found.kind !== 'local' && (
                <View style={styles.switchRow}>
                  <Text>Mentés kedvenc termékként (legközelebb azonnal felismeri)</Text>
                  <Switch value={saveAsProduct} onValueChange={setSaveAsProduct} />
                </View>
              )}
              <Button mode="contained" icon="check" disabled={!canSave} onPress={save}>
                Hozzáadás a készlethez
              </Button>
            </Card.Content>
          </Card>
        )}
        <Text variant="bodySmall" style={styles.muted}>
          A termékadatok forrása az Open Food Facts nyílt adatbázis (ODbL).
        </Text>
      </ScrollView>
      <BarcodeScanner
        visible={scanning}
        onClose={() => setScanning(false)}
        onScanned={(c) => {
          setScanning(false);
          setCode(c);
          void lookup(c);
        }}
      />
    </>
  );
}

/** OFF package size expressed in the ingredient's default unit ("" when unknown). */
function packageInIngredientUnit(p: OffProduct, ing: Ingredient | null): string {
  if (!p.packageQty || !p.unit) return '';
  if (!ing) return formatNumber(p.packageQty);
  const q = convertQty(p.packageQty, p.unit, ing.defaultUnit, ing);
  return q === null ? '' : formatNumber(Math.round(q * 100) / 100);
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 48, maxWidth: 640, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  small: { width: 90 },
  gap: { gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  muted: { opacity: 0.6 },
});
