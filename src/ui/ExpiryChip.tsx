import { StyleSheet } from 'react-native';
import { Chip } from 'react-native-paper';

import { expiryLabel, type ExpiryStatus } from '@/domain/expiry';

const COLORS: Record<ExpiryStatus, { bg: string; fg: string }> = {
  expired: { bg: '#FFCDD2', fg: '#B71C1C' },
  today: { bg: '#FFCDD2', fg: '#B71C1C' },
  soon: { bg: '#FFE0B2', fg: '#E65100' },
  ok: { bg: '#E8F5E9', fg: '#2E7D32' },
  none: { bg: '#EEEEEE', fg: '#616161' },
};

export function ExpiryChip({ status, daysLeft }: { status: ExpiryStatus; daysLeft: number | null }) {
  const c = COLORS[status];
  return (
    <Chip compact style={[styles.chip, { backgroundColor: c.bg }]} textStyle={{ color: c.fg }}>
      {expiryLabel(status, daysLeft)}
    </Chip>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: 'center' },
});
