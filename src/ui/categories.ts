/** Display name, icon and shop-walk order of ingredient categories (seed category keys). */
export const CATEGORY_META: Record<string, { label: string; icon: string; order: number }> = {
  'zöldség': { label: 'Zöldség', icon: 'carrot', order: 1 },
  'gyümölcs': { label: 'Gyümölcs', icon: 'food-apple-outline', order: 2 },
  'pékáru': { label: 'Pékáru', icon: 'baguette', order: 3 },
  'hús': { label: 'Hús', icon: 'food-drumstick-outline', order: 4 },
  'felvágott': { label: 'Felvágott', icon: 'food-steak', order: 5 },
  'tejtermék': { label: 'Tejtermék', icon: 'cheese', order: 6 },
  'tojás': { label: 'Tojás', icon: 'egg-outline', order: 7 },
  'konzerv': { label: 'Konzerv', icon: 'food-variant', order: 8 },
  'száraz': { label: 'Tészta, rizs, liszt', icon: 'barley', order: 9 },
  'alap': { label: 'Olaj, cukor', icon: 'bottle-tonic-outline', order: 10 },
  'fűszer': { label: 'Fűszer', icon: 'shaker-outline', order: 11 },
};

export function categoryMeta(category: string) {
  return CATEGORY_META[category] ?? { label: category.charAt(0).toUpperCase() + category.slice(1), icon: 'basket-outline', order: 99 };
}
