import ingredients from '../../seed/ingredients.json';
import products from '../../seed/products.json';
import recipes from '../../seed/recipes.json';
import substitutionGroups from '../../seed/substitution_groups.json';
import type { SeedData } from './types';

/** Bump this whenever the seed JSON files change, so the app reloads them on next start. */
export const SEED_VERSION = 1;

export const seedData = {
  ingredients,
  substitutionGroups,
  recipes,
  products,
} as SeedData;
