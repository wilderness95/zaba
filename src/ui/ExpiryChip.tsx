import { expiryLabel, type ExpiryStatus } from '@/domain/expiry';
import { Tag } from './Tag';

const TONES = { expired: 'bad', today: 'bad', soon: 'warn', ok: 'good', none: 'neutral' } as const;

/** Expiry badge (static, so it can sit inside pressable rows). */
export function ExpiryChip({ status, daysLeft }: { status: ExpiryStatus; daysLeft: number | null }) {
  return <Tag tone={TONES[status]} label={expiryLabel(status, daysLeft)} />;
}
