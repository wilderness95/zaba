import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, SegmentedButtons, Switch, Text, TextInput, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients, type Ingredient } from '@/db/repositories/ingredientRepo';
import { deleteProduct, getProduct, saveProduct } from '@/db/repositories/productRepo';
import { formatNumber, parseDecimal } from '@/domain/format';
import type { OffProduct } from '@/domain/off';
import { matchIngredient } from '@/domain/textParse';
import type { Unit } from '@/domain/types';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { IngredientPicker } from '@/ui/IngredientPicker';
import { UNIT_OPTIONS } from '@/ui/labels';
import { OffSearchDialog } from '@/ui/OffSearchDialog';
import { Placeholder } from '@/ui/Placeholder';

const numText = (n: number | null | undefined) => (n == null ? '' : formatNumber(n));
/** Empty -> null, otherwise a number (or NaN when invalid, flagged by the form). */
const optionalNum = (s: string): number | null => (s.trim() === '' ? null : (parseDecimal(s) ?? NaN));

export default function ProductEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = getDb();
  const theme = useTheme();
  const isNew = id === 'new';
  const [existing] = useState(() => (isNew ? undefined : getProduct(db, id)));
  const [ingredients, setIngredients] = useState(() => listIngredients(db));

  const [ingredient, setIngredient] = useState<Ingredient | null>(
    () => (existing && ingredients.find((i) => i.id === existing.ingredientId)) || null,
  );
  const [name, setName] = useState(existing?.name ?? '');
  const [packageQty, setPackageQty] = useState(numText(existing?.packageQty));
  const [unit, setUnit] = useState<Unit>(existing?.unit ?? 'g');
  const [price, setPrice] = useState(numText(existing?.priceHuf));
  const [kcal, setKcal] = useState(numText(existing?.kcalPer100));
  const [protein, setProtein] = useState(numText(existing?.protein));
  const [carbs, setCarbs] = useState(numText(existing?.carbs));
  const [fat, setFat] = useState(numText(existing?.fat));
  const [barcode, setBarcode] = useState(existing?.barcode ?? '');
  const [favorite, setFavorite] = useState(existing?.favorite ?? true);
  const [submitted, setSubmitted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [offOpen, setOffOpen] = useState(false);

  if (!isNew && !existing) return <Placeholder title="Ez a termék már nincs meg" />;

  const qty = parseDecimal(packageQty);
  const optional = { price: optionalNum(price), kcal: optionalNum(kcal), protein: optionalNum(protein), carbs: optionalNum(carbs), fat: optionalNum(fat) };
  const invalidOptional = Object.values(optional).some((v) => v !== null && (Number.isNaN(v) || v < 0));
  const errors = {
    ingredient: !ingredient,
    name: !name.trim(),
    qty: qty === null || qty <= 0,
  };
  const valid = !errors.ingredient && !errors.name && !errors.qty && !invalidOptional;

  const selectIngredient = (ing: Ingredient | null) => {
    setIngredient(ing);
    if (!ing) return;
    if (!name.trim()) setName(ing.name);
    setUnit(ing.defaultUnit);
    if (!packageQty && ing.typicalPackageQty) setPackageQty(formatNumber(ing.typicalPackageQty));
    if (!kcal && ing.kcalPer100 != null) setKcal(formatNumber(ing.kcalPer100));
    if (!protein && ing.protein != null) setProtein(formatNumber(ing.protein));
    if (!carbs && ing.carbs != null) setCarbs(formatNumber(ing.carbs));
    if (!fat && ing.fat != null) setFat(formatNumber(ing.fat));
  };

  /** Fills the form from an Open Food Facts product (keeps the price, which OFF does not know). */
  const applyOff = (p: OffProduct) => {
    setOffOpen(false);
    setName(p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ${p.name}` : p.name);
    if (p.packageQty && p.unit) {
      setPackageQty(formatNumber(p.packageQty));
      setUnit(p.unit);
    }
    setKcal(numText(p.kcalPer100));
    setProtein(numText(p.protein));
    setCarbs(numText(p.carbs));
    setFat(numText(p.fat));
    setBarcode(p.code);
    if (!ingredient) {
      const match = matchIngredient(ingredients.map((i) => ({ ...i, aliases: i.aliases ?? [] })), p.name);
      if (match) setIngredient(ingredients.find((i) => i.id === match.id) ?? null);
    }
  };

  const save = () => {
    setSubmitted(true);
    if (!valid || !ingredient) return;
    saveProduct(db, isNew ? null : id, {
      ingredientId: ingredient.id,
      name: name.trim(),
      packageQty: qty!,
      unit,
      priceHuf: optional.price,
      kcalPer100: optional.kcal,
      protein: optional.protein,
      carbs: optional.carbs,
      fat: optional.fat,
      barcode: barcode.trim() || null,
      favorite,
    });
    router.back();
  };

  const numField = (label: string, value: string, set: (s: string) => void) => (
    <TextInput
      mode="outlined"
      label={label}
      keyboardType="decimal-pad"
      value={value}
      onChangeText={set}
      error={submitted && value.trim() !== '' && (parseDecimal(value) ?? -1) < 0}
      style={styles.flex1}
    />
  );

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: isNew ? 'Új kedvenc termék' : 'Termék szerkesztése' }} />

      <Button mode="outlined" icon="database-search-outline" onPress={() => setOffOpen(true)}>
        Keresés az Open Food Facts-ben
      </Button>

      <IngredientPicker
        ingredients={ingredients}
        value={ingredient}
        onChange={selectIngredient}
        onIngredientCreated={() => setIngredients(listIngredients(db))}
        autoFocus={isNew}
      />
      {submitted && errors.ingredient && <HelperText type="error">Melyik alapanyagról van szó?</HelperText>}

      <TextInput mode="outlined" label="Termék neve" placeholder="pl. Tejföl 20% 330 g" value={name} onChangeText={setName} error={submitted && errors.name} />

      <View style={styles.row}>
        <TextInput
          mode="outlined"
          label="Kiszerelés"
          keyboardType="decimal-pad"
          value={packageQty}
          onChangeText={setPackageQty}
          error={submitted && errors.qty}
          style={styles.flex1}
        />
        <SegmentedButtons value={unit} onValueChange={(v) => setUnit(v as Unit)} buttons={UNIT_OPTIONS} style={styles.flex1} />
      </View>
      {submitted && errors.qty && <HelperText type="error">Adj meg egy pozitív számot.</HelperText>}

      {numField('Ár (Ft / csomag)', price, setPrice)}

      <Text variant="titleSmall" style={styles.section}>
        Tápérték 100 {unit === 'ml' ? 'ml' : 'g'}-ra
      </Text>
      <View style={styles.row}>
        {numField('kcal', kcal, setKcal)}
        {numField('Fehérje (g)', protein, setProtein)}
      </View>
      <View style={styles.row}>
        {numField('Szénhidrát (g)', carbs, setCarbs)}
        {numField('Zsír (g)', fat, setFat)}
      </View>
      {submitted && invalidOptional && <HelperText type="error">A számmezőkben csak nemnegatív szám lehet.</HelperText>}

      <TextInput mode="outlined" label="Vonalkód (opcionális)" keyboardType="number-pad" value={barcode} onChangeText={setBarcode} />

      <View style={styles.switchRow}>
        <Text>Kedvenc (a tervező előnyben részesíti)</Text>
        <Switch value={favorite} onValueChange={setFavorite} />
      </View>

      <Button mode="contained" onPress={save} style={styles.submit}>
        {isNew ? 'Hozzáadás' : 'Mentés'}
      </Button>
      {!isNew && (
        <Button mode="text" textColor={theme.colors.error} onPress={() => setConfirmOpen(true)}>
          Törlés
        </Button>
      )}

      {offOpen && (
        <OffSearchDialog visible initialQuery={name || ingredient?.name || ''} onDismiss={() => setOffOpen(false)} onPick={applyOff} />
      )}

      <ConfirmDialog
        visible={confirmOpen}
        title="Törlöd a terméket?"
        message="A termék kikerül a kedvencek közül. A készletben lévő tételek megmaradnak."
        onDismiss={() => setConfirmOpen(false)}
        onConfirm={() => {
          deleteProduct(db, id);
          setConfirmOpen(false);
          router.back();
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  flex1: { flex: 1 },
  section: { marginTop: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  submit: { marginTop: 8 },
});
