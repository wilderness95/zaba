import { convertQty } from '@/domain/units';
import type { SeedData } from './types';

/** Checks references, duplicate ids and unit convertibility. Returns a list of problems (empty = OK). */
export function validateSeed(data: SeedData): string[] {
  const errors: string[] = [];
  const ingredientById = new Map(data.ingredients.map((i) => [i.id, i]));
  const groupById = new Map(data.substitutionGroups.map((g) => [g.id, g]));

  const checkDuplicates = (kind: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) errors.push(`${kind}: duplicate id "${id}"`);
      seen.add(id);
    }
  };
  checkDuplicates('ingredient', data.ingredients.map((i) => i.id));
  checkDuplicates('substitution group', data.substitutionGroups.map((g) => g.id));
  checkDuplicates('recipe', data.recipes.map((r) => r.id));
  checkDuplicates('product', data.products.map((p) => p.id));

  const checkConvertible = (where: string, ingredientId: string, qty: number, unit: SeedData['ingredients'][number]['default_unit']) => {
    const ing = ingredientById.get(ingredientId);
    if (!ing) return;
    const info = { unitWeightG: ing.unit_weight_g, density: ing.density };
    if (convertQty(qty, unit, ing.default_unit, info) === null) {
      errors.push(`${where}: "${unit}" cannot be converted to "${ing.default_unit}" for ${ingredientId}`);
    }
  };

  for (const g of data.substitutionGroups) {
    for (const id of g.ingredient_ids) {
      if (!ingredientById.has(id)) errors.push(`group ${g.id}: unknown ingredient "${id}"`);
    }
  }

  for (const r of data.recipes) {
    if (r.ingredients.length === 0) errors.push(`recipe ${r.id}: no ingredients`);
    for (const ri of r.ingredients) {
      const where = `recipe ${r.id}`;
      if (Boolean(ri.ingredient_id) === Boolean(ri.substitution_group)) {
        errors.push(`${where}: each ingredient needs exactly one of ingredient_id / substitution_group`);
        continue;
      }
      if (ri.ingredient_id) {
        if (!ingredientById.has(ri.ingredient_id)) errors.push(`${where}: unknown ingredient "${ri.ingredient_id}"`);
        checkConvertible(where, ri.ingredient_id, ri.qty, ri.unit);
      } else if (ri.substitution_group) {
        const group = groupById.get(ri.substitution_group);
        if (!group) {
          errors.push(`${where}: unknown substitution group "${ri.substitution_group}"`);
          continue;
        }
        for (const id of group.ingredient_ids) checkConvertible(`${where} (group ${group.id})`, id, ri.qty, ri.unit);
      }
    }
  }

  for (const p of data.products) {
    if (!ingredientById.has(p.ingredient_id)) errors.push(`product ${p.id}: unknown ingredient "${p.ingredient_id}"`);
    else checkConvertible(`product ${p.id}`, p.ingredient_id, p.package_qty, p.unit);
  }

  return errors;
}
