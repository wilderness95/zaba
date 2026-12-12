import { addDays, diffDays } from './dates';

export type ExpiryStatus = 'none' | 'expired' | 'today' | 'soon' | 'ok';

/** Days left at or below this count as "soon". */
export const SOON_DAYS = 2;

/**
 * The date the item should be used by: the printed expiry date, shortened after opening
 * by the ingredient's shelf life once opened.
 */
export function effectiveExpiry(
  item: { expiresAt: string | null; openedAt: string | null },
  shelfLifeOpenedDays: number | null,
): string | null {
  const candidates: string[] = [];
  if (item.expiresAt) candidates.push(item.expiresAt.slice(0, 10));
  if (item.openedAt && shelfLifeOpenedDays != null) {
    candidates.push(addDays(item.openedAt.slice(0, 10), shelfLifeOpenedDays));
  }
  if (candidates.length === 0) return null;
  return candidates.sort()[0]!;
}

export function expiryStatus(expiry: string | null, today: string): { status: ExpiryStatus; daysLeft: number | null } {
  if (!expiry) return { status: 'none', daysLeft: null };
  const daysLeft = diffDays(today, expiry);
  if (daysLeft < 0) return { status: 'expired', daysLeft };
  if (daysLeft === 0) return { status: 'today', daysLeft };
  if (daysLeft <= SOON_DAYS) return { status: 'soon', daysLeft };
  return { status: 'ok', daysLeft };
}

export function expiryLabel(status: ExpiryStatus, daysLeft: number | null): string {
  switch (status) {
    case 'none':
      return 'nincs lejárat';
    case 'expired':
      return 'lejárt';
    case 'today':
      return 'ma lejár';
    case 'soon':
      return daysLeft === 1 ? 'holnap lejár' : `${daysLeft} nap`;
    case 'ok':
      return `${daysLeft} nap`;
  }
}
