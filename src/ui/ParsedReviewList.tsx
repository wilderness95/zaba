import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, HelperText, IconButton, Text, TextInput, useTheme } from 'react-native-paper';

import type { Ingredient } from '@/db/repositories/ingredientRepo';
import { formatNumber, parseDecimal } from '@/domain/format';
import type { ParsedLine } from '@/domain/textParse';
import type { Unit } from '@/domain/types';
import { IngredientPicker } from './IngredientPicker';

export interface ReviewRow {
  key: string;
  raw: string;
  ingredient: Ingredient | null;
  qtyText: string;
  unit: Unit | null;
  guessed: boolean;
}

export function toReviewRows(lines: ParsedLine[], ingredients: Ingredient[]): ReviewRow[] {
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  return lines.map((l, idx) => ({
    key: `${Date.now()}-${idx}`,
    raw: l.raw,
    ingredient: l.ingredientId ? (byId.get(l.ingredientId) ?? null) : null,
    qtyText: l.qty !== null ? formatNumber(l.qty) : '',
    unit: l.unit,
    guessed: l.qtyGuessed,
  }));
}

export function validRows(rows: ReviewRow[]): { ingredientId: string; qty: number; unit: Unit }[] {
  return rows.flatMap((r) => {
    const qty = parseDecimal(r.qtyText);
    if (!r.ingredient || qty === null || qty <= 0) return [];
    return [{ ingredientId: r.ingredient.id, qty, unit: r.ingredient.defaultUnit }];
  });
}

interface Props {
  rows: ReviewRow[];
  onChange: (rows: ReviewRow[]) => void;
  ingredients: Ingredient[];
  onIngredientCreated: (ingredient: Ingredient) => void;
}

/** Editable approval list for parsed items (free text or receipt). */
export function ParsedReviewList({ rows, onChange, ingredients, onIngredientCreated }: Props) {
  const theme = useTheme();
  const [editing, setEditing] = useState<string | null>(null);
  const update = (key: string, patch: Partial<ReviewRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <View style={styles.list}>
      {rows.map((row) => {
        const qty = parseDecimal(row.qtyText);
        const ok = row.ingredient && qty !== null && qty > 0;
        return (
          <Card key={row.key} mode="outlined" style={!ok && { borderColor: theme.colors.error }}>
            <Card.Content style={styles.gap}>
              <View style={styles.header}>
                <Text variant="bodySmall" style={styles.raw} numberOfLines={1}>
                  {row.raw ? `„${row.raw}”` : ''}
                </Text>
                <IconButton icon="delete-outline" size={20} onPress={() => onChange(rows.filter((r) => r.key !== row.key))} accessibilityLabel="Sor törlése" />
              </View>
              {row.ingredient && editing !== row.key ? (
                <View style={styles.row}>
                  <Button compact mode="text" onPress={() => setEditing(row.key)} style={styles.grow} contentStyle={styles.left}>
                    {row.ingredient.name}
                  </Button>
                </View>
              ) : (
                <IngredientPicker
                  ingredients={ingredients}
                  value={null}
                  onChange={(ing) => {
                    if (!ing) return;
                    update(row.key, { ingredient: ing, unit: ing.defaultUnit });
                    setEditing(null);
                  }}
                  onIngredientCreated={onIngredientCreated}
                />
              )}
              <TextInput
                mode="outlined"
                dense
                label="Mennyiség"
                value={row.qtyText}
                keyboardType="decimal-pad"
                onChangeText={(t) => update(row.key, { qtyText: t, guessed: false })}
                right={<TextInput.Affix text={row.ingredient?.defaultUnit ?? row.unit ?? ''} />}
              />
              {row.guessed && ok && <HelperText type="info">Becsült mennyiség, ellenőrizd.</HelperText>}
              {!row.ingredient && <HelperText type="error">Válaszd ki, melyik alapanyag (vagy töröld a sort).</HelperText>}
              {row.ingredient && !(qty !== null && qty > 0) && <HelperText type="error">Adj meg mennyiséget.</HelperText>}
            </Card.Content>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  gap: { gap: 4 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  raw: { opacity: 0.6, flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  left: { justifyContent: 'flex-start' },
});
