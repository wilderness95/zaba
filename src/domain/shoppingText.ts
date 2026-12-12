import { formatHuf, formatNumber, formatQty } from './format';
import type { Unit } from './types';

export interface ShoppingTextItem {
  name: string;
  category: string;
  qty: number;
  unit: Unit;
  packages: number;
  isProduct: boolean;
  costHuf: number | null;
  checked: boolean;
  isStaple: boolean;
}

export function describeAmount(i: Pick<ShoppingTextItem, 'qty' | 'unit' | 'packages' | 'isProduct'>): string {
  if (i.isProduct) return `${formatNumber(i.packages)} csomag (${formatQty(i.qty, i.unit)})`;
  if (i.packages > 1 && i.unit !== 'db') return `${formatNumber(i.packages)} × ${formatQty(i.qty / i.packages, i.unit)}`;
  return formatQty(i.qty, i.unit);
}

/**
 * Plain-text shopping list for sharing (chat, notes). Unchecked items only, grouped by the given
 * category labels in order; staples go last under "ha nincs itthon".
 */
export function shoppingListText(items: ShoppingTextItem[], categoryLabel: (c: string) => { label: string; order: number }): string {
  const open = items.filter((i) => !i.checked);
  if (open.length === 0) return 'Bevásárlólista: minden megvan.';
  const lines: string[] = ['Bevásárlólista'];
  const groups = new Map<string, ShoppingTextItem[]>();
  for (const i of open.filter((x) => !x.isStaple)) {
    const list = groups.get(i.category) ?? [];
    list.push(i);
    groups.set(i.category, list);
  }
  const ordered = [...groups.keys()].sort((a, b) => categoryLabel(a).order - categoryLabel(b).order);
  for (const cat of ordered) {
    lines.push('', categoryLabel(cat).label + ':');
    for (const i of groups.get(cat)!) lines.push(`- ${i.name}: ${describeAmount(i)}`);
  }
  const staples = open.filter((x) => x.isStaple);
  if (staples.length) {
    lines.push('', 'Ha nincs itthon:');
    for (const i of staples) lines.push(`- ${i.name}: ${describeAmount(i)}`);
  }
  const total = open.reduce((s, i) => s + (i.costHuf ?? 0), 0);
  if (total > 0) lines.push('', `Becsült összeg: ${formatHuf(total)}`);
  return lines.join('\n');
}
