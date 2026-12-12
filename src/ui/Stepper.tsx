import { StyleSheet, View } from 'react-native';
import { IconButton, Text } from 'react-native-paper';

interface Props {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}

export function Stepper({ label, value, onChange, min = 0, max = 99, step = 1, suffix }: Props) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <IconButton
        icon="minus"
        mode="outlined"
        size={18}
        disabled={value - step < min}
        onPress={() => onChange(Math.max(min, value - step))}
        accessibilityLabel={`${label} csökkentése`}
      />
      <Text variant="titleMedium" style={styles.value}>
        {value}
        {suffix ? ` ${suffix}` : ''}
      </Text>
      <IconButton
        icon="plus"
        mode="outlined"
        size={18}
        disabled={value + step > max}
        onPress={() => onChange(Math.min(max, value + step))}
        accessibilityLabel={`${label} növelése`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { flex: 1 },
  value: { minWidth: 64, textAlign: 'center' },
});
