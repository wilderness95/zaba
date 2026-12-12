import { asc, eq, sql } from 'drizzle-orm';

import type { Unit } from '@/domain/types';
import type { Db } from '../client';
import { newId } from '../ids';
import { ingredients, pantryItems, products } from '../schema';

export type Product = typeof products.$inferSelect;

export interface ProductRow extends Product {
  ingredientName: string;
}

export function listProducts(db: Db): ProductRow[] {
  return db
    .select({ product: products, ingredientName: ingredients.name })
    .from(products)
    .innerJoin(ingredients, eq(products.ingredientId, ingredients.id))
    .orderBy(asc(products.name))
    .all()
    .map(({ product, ingredientName }) => ({ ...product, ingredientName }));
}

export function getProduct(db: Db, id: string): Product | undefined {
  return db.select().from(products).where(eq(products.id, id)).get();
}

export interface ProductInput {
  ingredientId: string;
  name: string;
  packageQty: number;
  unit: Unit;
  priceHuf: number | null;
  kcalPer100: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  barcode: string | null;
  favorite: boolean;
}

/** Inserts or updates a product. Edited rows become user-owned so seed reloads keep the changes. */
export function saveProduct(db: Db, id: string | null, input: ProductInput): Product {
  if (id) {
    return db
      .update(products)
      .set({ ...input, source: 'user', updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))` })
      .where(eq(products.id, id))
      .returning()
      .get();
  }
  return db
    .insert(products)
    .values({ id: newId(), ...input, source: 'user' })
    .returning()
    .get();
}

export function deleteProduct(db: Db, id: string): void {
  db.transaction((tx) => {
    tx.update(pantryItems).set({ productId: null }).where(eq(pantryItems.productId, id)).run();
    tx.delete(products).where(eq(products.id, id)).run();
  });
}

export function getProductByBarcode(db: Db, barcode: string): Product | undefined {
  return db.select().from(products).where(eq(products.barcode, barcode)).get();
}
