import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { expiryLabel, type ExpiryStatus } from '@/domain/expiry';

const COLORS: Record<ExpiryStatus, { bg: string; fg: string }> = {
  expired: { bg: '#FFCDD2', fg: '#B71C1C' },
  today: { bg: '#FFCDD2', fg: '#B71C1C' },
  soon: { bg: '#FFE0B2', fg: '#E65100' },
  ok: { bg: '#E8F5E9', fg: '#2E7D32' },
  none: { bg: '#EEEEEE', fg: '#616161' },
};

/** Static badge (not a Chip: a pressable inside a pressable list row nests buttons on web). */
export function ExpiryChip({ status, daysLeft }: { status: ExpiryStatus; daysLeft: number | null }) {
  const c = COLORS[status];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text variant="labelMedium" style={{ color: c.fg }}>
        {expiryLabel(status, daysLeft)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'center', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
});
