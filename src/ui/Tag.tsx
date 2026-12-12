import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';

interface Props {
  label: string;
  icon?: string;
  tone?: 'neutral' | 'good' | 'warn' | 'bad';
}

/** Small static label (not pressable, so it can sit inside pressable rows). */
export function Tag({ label, icon, tone = 'neutral' }: Props) {
  const theme = useTheme();
  const colors = {
    neutral: { bg: theme.colors.surfaceVariant, fg: theme.colors.onSurfaceVariant },
    good: { bg: theme.colors.primaryContainer, fg: theme.colors.onPrimaryContainer },
    warn: { bg: theme.colors.secondaryContainer, fg: theme.colors.onSecondaryContainer },
    bad: { bg: theme.colors.errorContainer, fg: theme.colors.onErrorContainer },
  }[tone];
  return (
    <View style={[styles.tag, { backgroundColor: colors.bg }]}>
      {icon && <Icon source={icon} size={14} color={colors.fg} />}
      <Text variant="labelMedium" style={{ color: colors.fg }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
});
