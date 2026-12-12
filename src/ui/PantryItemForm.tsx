import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, SegmentedButtons, Switch, Text, TextInput, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients, type Ingredient } from '@/db/repositories/ingredientRepo';
import type { PantryItem, PantryItemInput } from '@/db/repositories/pantryRepo';
import { listProducts } from '@/db/repositories/productRepo';
import { addDays, todayIso } from '@/domain/dates';
import { effectiveExpiry, expiryLabel, expiryStatus } from '@/domain/expiry';
import { formatNumber, formatQty, parseDecimal } from '@/domain/format';
import type { Storage, Unit } from '@/domain/types';
import { IngredientPicker } from './IngredientPicker';
import { DateField } from './DateField';
import { STORAGE_OPTIONS, UNIT_OPTIONS } from './labels';

type Level = 'ok' | 'low' | 'out';

const LEVEL_OPTIONS = [
  { value: 'ok', label: 'Van' },
  { value: 'low', label: 'Kevés' },
  { value: 'out', label: 'Elfogyott' },
];

interface Props {
  initial?: PantryItem;
  submitLabel: string;
  onSubmit: (input: PantryItemInput) => void;
  onDelete?: () => void;
}

/** Spices are tracked by level only (no exact quantity). */
const isLevelTracked = (ing: Ingredient | null) => ing?.category === 'fűszer';

export function PantryItemForm({ initial, submitLabel, onSubmit, onDelete }: Props) {
  const db = getDb();
  const theme = useTheme();
  const [ingredients, setIngredients] = useState(() => listIngredients(db));
  const products = useMemo(() => listProducts(db), [db]);

  const [ingredient, setIngredient] = useState<Ingredient | null>(
    () => (initial && ingredients.find((i) => i.id === initial.ingredientId)) || null,
  );
  const [productId, setProductId] = useState<string | null>(initial?.productId ?? null);
  const [qtyText, setQtyText] = useState(initial ? formatNumber(initial.qty) : '');
  const [unit, setUnit] = useState<Unit>(initial?.unit ?? 'g');
  const [level, setLevel] = useState<Level>(initial?.level ?? 'ok');
  const [location, setLocation] = useState<Storage>(initial?.location ?? 'fridge');
  const [expiresAt, setExpiresAt] = useState<string | null>(initial?.expiresAt ?? null);
  const [openedAt, setOpenedAt] = useState<string | null>(initial?.openedAt ?? null);
  const [submitted, setSubmitted] = useState(false);

  const ingredientProducts = products.filter((p) => p.ingredientId === ingredient?.id);
  const levelTracked = isLevelTracked(ingredient);
  const qty = parseDecimal(qtyText);
  const qtyError = !levelTracked && (qty === null || qty <= 0);
  const canSubmit = ingredient !== null && !qtyError;

  const selectIngredient = (ing: Ingredient | null) => {
    setIngredient(ing);
    setProductId(null);
    if (!ing) return;
    setUnit(ing.defaultUnit);
    setLocation(ing.storage);
    if (!initial && ing.shelfLifeDays && ing.shelfLifeDays < 3650) {
      setExpiresAt(addDays(todayIso(), ing.shelfLifeDays));
    }
    // Pre-fill one favorite package if there is one.
    const fav = products.find((p) => p.ingredientId === ing.id && p.favorite);
    if (fav && !initial) {
      setProductId(fav.id);
      setQtyText(formatNumber(fav.packageQty));
      setUnit(fav.unit);
    } else if (!initial && ing.typicalPackageQty) {
      setQtyText(formatNumber(ing.typicalPackageQty));
    }
  };

  const effective = effectiveExpiry({ expiresAt, openedAt }, ingredient?.shelfLifeOpenedDays ?? null);
  const status = expiryStatus(effective, todayIso());

  const submit = () => {
    setSubmitted(true);
    if (!canSubmit || !ingredient) return;
    onSubmit({
      ingredientId: ingredient.id,
      productId,
      qty: levelTracked ? 0 : qty!,
      unit,
      level: levelTracked ? level : null,
      expiresAt,
      openedAt,
      location,
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <IngredientPicker
        ingredients={ingredients}
        value={ingredient}
        onChange={selectIngredient}
        onIngredientCreated={() => setIngredients(listIngredients(db))}
        autoFocus={!initial}
      />
      {submitted && !ingredient && <HelperText type="error">Válassz alapanyagot.</HelperText>}

      {ingredient && (
        <>
          {ingredientProducts.length > 0 && !levelTracked && (
            <View>
              <Text variant="labelMedium">Kedvenc termék</Text>
              <View style={styles.chips}>
                {ingredientProducts.map((p) => (
                  <Chip
                    key={p.id}
                    selected={productId === p.id}
                    onPress={() => {
                      setProductId(p.id);
                      setQtyText(formatNumber(p.packageQty));
                      setUnit(p.unit);
                    }}
                  >
                    {p.name}
                  </Chip>
                ))}
              </View>
            </View>
          )}

          {levelTracked ? (
            <View style={styles.field}>
              <Text variant="labelMedium">Mennyi van?</Text>
              <SegmentedButtons value={level} onValueChange={(v) => setLevel(v as Level)} buttons={LEVEL_OPTIONS} />
            </View>
          ) : (
            <View style={styles.row}>
              <TextInput
                mode="outlined"
                label="Mennyiség"
                keyboardType="decimal-pad"
                value={qtyText}
                onChangeText={(t) => {
                  setQtyText(t);
                  setProductId(null);
                }}
                error={submitted && qtyError}
                style={styles.qty}
              />
              <SegmentedButtons
                value={unit}
                onValueChange={(v) => setUnit(v as Unit)}
                buttons={UNIT_OPTIONS}
                style={styles.unit}
              />
            </View>
          )}
          {submitted && qtyError && <HelperText type="error">Adj meg egy pozitív számot.</HelperText>}

          <View style={styles.field}>
            <Text variant="labelMedium">Hol van?</Text>
            <SegmentedButtons
              value={location}
              onValueChange={(v) => setLocation(v as Storage)}
              buttons={STORAGE_OPTIONS}
            />
          </View>

          <DateField
            label="Lejárat (minőségét megőrzi)"
            value={expiresAt}
            onChange={setExpiresAt}
            suggestedDays={ingredient.shelfLifeDays && ingredient.shelfLifeDays < 3650 ? ingredient.shelfLifeDays : null}
          />

          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text>Felbontva</Text>
              {ingredient.shelfLifeOpenedDays != null && (
                <Text variant="bodySmall" style={styles.muted}>
                  Felbontás után {ingredient.shelfLifeOpenedDays} napig jó
                </Text>
              )}
            </View>
            <Switch
              value={openedAt !== null}
              onValueChange={(on) => setOpenedAt(on ? (initial?.openedAt ?? todayIso()) : null)}
            />
          </View>

          {effective && (
            <Text style={styles.muted}>
              Fel kell használni: {effective} ({expiryLabel(status.status, status.daysLeft)})
            </Text>
          )}
          {!levelTracked && qty !== null && qty > 0 && (
            <Text style={styles.muted}>Mennyiség: {formatQty(qty, unit)}</Text>
          )}
        </>
      )}

      <Button mode="contained" onPress={submit} style={styles.submit} disabled={submitted && !canSubmit}>
        {submitLabel}
      </Button>
      {onDelete && (
        <Button mode="text" textColor={theme.colors.error} onPress={onDelete}>
          Törlés
        </Button>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' },
  field: { gap: 6 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  qty: { flex: 1 },
  unit: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchText: { flex: 1 },
  muted: { opacity: 0.7 },
  submit: { marginTop: 8 },
});
