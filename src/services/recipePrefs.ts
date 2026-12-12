import type { Db } from '@/db/client';
import { getSettings, saveSettings } from '@/db/repositories/settingsRepo';

export type RecipePref = 'favorite' | 'disliked' | null;

export function recipePref(db: Db, recipeId: string): RecipePref {
  const s = getSettings(db);
  if (s.favoriteRecipes.includes(recipeId)) return 'favorite';
  if (s.dislikedRecipes.includes(recipeId)) return 'disliked';
  return null;
}

/** Marks a recipe as liked or never-to-plan (the two exclude each other); null clears it. */
export function setRecipePref(db: Db, recipeId: string, pref: RecipePref): void {
  const s = getSettings(db);
  const favoriteRecipes = s.favoriteRecipes.filter((id) => id !== recipeId);
  const dislikedRecipes = s.dislikedRecipes.filter((id) => id !== recipeId);
  if (pref === 'favorite') favoriteRecipes.push(recipeId);
  if (pref === 'disliked') dislikedRecipes.push(recipeId);
  saveSettings(db, { ...s, favoriteRecipes, dislikedRecipes });
}
