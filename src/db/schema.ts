import { sql } from 'drizzle-orm';
import { integer, real, sqliteTable, text, primaryKey } from 'drizzle-orm/sqlite-core';

export interface PlannedMealDetails {
  ingredients: { ingredientId: string; qty: number; unit: 'g' | 'ml' | 'db'; source: 'pantry' | 'purchase' }[];
  kcalPerPortion: number | null;
  costHuf: number;
  activeMinutes: number;
  makesLeftover: boolean;
}

/** Shared columns: every record has an id and timestamps so a later sync can be added. */
const timestamps = {
  createdAt: text('created_at')
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
};

/** 'seed' rows may be refreshed by a seed reload; 'user' rows are never overwritten. */
const source = text('source', { enum: ['seed', 'user'] }).notNull().default('user');

export const ingredients = sqliteTable('ingredients', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  aliases: text('aliases', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  category: text('category').notNull(),
  defaultUnit: text('default_unit', { enum: ['g', 'ml', 'db'] }).notNull(),
  unitWeightG: real('unit_weight_g'),
  density: real('density'),
  shelfLifeDays: integer('shelf_life_days'),
  shelfLifeOpenedDays: integer('shelf_life_opened_days'),
  storage: text('storage', { enum: ['fridge', 'freezer', 'pantry'] }).notNull(),
  isStaple: integer('is_staple', { mode: 'boolean' }).notNull().default(false),
  typicalPackageQty: real('typical_package_qty'),
  kcalPer100: real('kcal_per_100'),
  protein: real('protein'),
  carbs: real('carbs'),
  fat: real('fat'),
  avgPriceHufPerUnit: real('avg_price_huf_per_unit'),
  source,
  ...timestamps,
});

export const products = sqliteTable('products', {
  id: text('id').primaryKey(),
  ingredientId: text('ingredient_id')
    .notNull()
    .references(() => ingredients.id),
  name: text('name').notNull(),
  packageQty: real('package_qty').notNull(),
  unit: text('unit', { enum: ['g', 'ml', 'db'] }).notNull(),
  priceHuf: real('price_huf'),
  kcalPer100: real('kcal_per_100'),
  protein: real('protein'),
  carbs: real('carbs'),
  fat: real('fat'),
  barcode: text('barcode'),
  favorite: integer('favorite', { mode: 'boolean' }).notNull().default(true),
  source,
  ...timestamps,
});

export const pantryItems = sqliteTable('pantry_items', {
  id: text('id').primaryKey(),
  ingredientId: text('ingredient_id')
    .notNull()
    .references(() => ingredients.id),
  productId: text('product_id').references(() => products.id),
  qty: real('qty').notNull(),
  unit: text('unit', { enum: ['g', 'ml', 'db'] }).notNull(),
  /** For staples tracked by level only (spices): 'ok' | 'low' | 'out'. */
  level: text('level', { enum: ['ok', 'low', 'out'] }),
  expiresAt: text('expires_at'),
  openedAt: text('opened_at'),
  location: text('location', { enum: ['fridge', 'freezer', 'pantry'] }).notNull(),
  ...timestamps,
});

export const substitutionGroups = sqliteTable('substitution_groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  ingredientIds: text('ingredient_ids', { mode: 'json' }).$type<string[]>().notNull(),
  source,
  ...timestamps,
});

export const recipes = sqliteTable('recipes', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  servings: real('servings').notNull(),
  activeMinutes: integer('active_minutes').notNull(),
  totalMinutes: integer('total_minutes').notNull(),
  equipment: text('equipment', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  tags: text('tags', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  mealTypes: text('meal_types', { mode: 'json' }).$type<string[]>().notNull(),
  dietFlags: text('diet_flags', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  steps: text('steps', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
  leftoverFriendly: integer('leftover_friendly', { mode: 'boolean' }).notNull().default(false),
  maxLeftoverDays: integer('max_leftover_days'),
  source,
  ...timestamps,
});

export const recipeIngredients = sqliteTable(
  'recipe_ingredients',
  {
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    /** Exactly one of ingredientId / substitutionGroupId is set. */
    ingredientId: text('ingredient_id').references(() => ingredients.id),
    substitutionGroupId: text('substitution_group_id').references(() => substitutionGroups.id),
    qty: real('qty').notNull(),
    unit: text('unit', { enum: ['g', 'ml', 'db'] }).notNull(),
    optional: integer('optional', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.recipeId, t.position] })],
);

export const mealPlans = sqliteTable('meal_plans', {
  id: text('id').primaryKey(),
  startDate: text('start_date').notNull(),
  days: integer('days').notNull(),
  status: text('status', { enum: ['active', 'archived'] }).notNull().default('active'),
  score: real('score'),
  summaryJson: text('summary_json', { mode: 'json' }),
  ...timestamps,
});

export const plannedMeals = sqliteTable('planned_meals', {
  id: text('id').primaryKey(),
  planId: text('plan_id')
    .notNull()
    .references(() => mealPlans.id, { onDelete: 'cascade' }),
  date: text('date').notNull(),
  mealType: text('meal_type', { enum: ['breakfast', 'lunch', 'dinner', 'snack'] }).notNull(),
  recipeId: text('recipe_id')
    .notNull()
    .references(() => recipes.id),
  servings: real('servings').notNull(),
  isLeftoverOf: text('is_leftover_of'),
  locked: integer('locked', { mode: 'boolean' }).notNull().default(false),
  status: text('status', { enum: ['planned', 'cooked', 'skipped'] }).notNull().default('planned'),
  /** Cooked portions (0 for a leftover meal). */
  cookServings: real('cook_servings').notNull().default(0),
  /** Portions of this cooked dish still left over (eaten by later leftover meals). */
  leftoverServings: real('leftover_servings').notNull().default(0),
  /** Planner output for display: ingredients used, kcal, cost, minutes. */
  details: text('details', { mode: 'json' }).$type<PlannedMealDetails>(),
  ...timestamps,
});

export const shoppingItems = sqliteTable('shopping_items', {
  id: text('id').primaryKey(),
  planId: text('plan_id')
    .notNull()
    .references(() => mealPlans.id, { onDelete: 'cascade' }),
  ingredientId: text('ingredient_id')
    .notNull()
    .references(() => ingredients.id),
  productId: text('product_id').references(() => products.id),
  packages: real('packages').notNull(),
  qty: real('qty').notNull(),
  unit: text('unit', { enum: ['g', 'ml', 'db'] }).notNull(),
  costHuf: real('cost_huf'),
  shopDate: text('shop_date'),
  isStaple: integer('is_staple', { mode: 'boolean' }).notNull().default(false),
  checked: integer('checked', { mode: 'boolean' }).notNull().default(false),
  /** Pantry item created when the line was ticked off (removed again on untick). */
  pantryItemId: text('pantry_item_id'),
  ...timestamps,
});

/** Single-row table (id = 'default'); the settings object is stored as JSON. */
export const settings = sqliteTable('settings', {
  id: text('id').primaryKey(),
  data: text('data', { mode: 'json' }).notNull(),
  ...timestamps,
});

/** Key/value metadata, e.g. the applied seed version. */
export const meta = sqliteTable('meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

/** What happened to food: used up (cooking, "elfogyott") or thrown away. Feeds the waste statistics. */
export const foodLog = sqliteTable('food_log', {
  id: text('id').primaryKey(),
  date: text('date').notNull(),
  kind: text('kind', { enum: ['used', 'wasted'] }).notNull(),
  ingredientId: text('ingredient_id')
    .notNull()
    .references(() => ingredients.id),
  /** In the ingredient's default unit. */
  qty: real('qty').notNull(),
  valueHuf: real('value_huf').notNull().default(0),
  /** Used at most two days before it would have expired. */
  rescued: integer('rescued', { mode: 'boolean' }).notNull().default(false),
  ...timestamps,
});
