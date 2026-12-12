import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip, HelperText, TextInput } from 'react-native-paper';

import { addDays, isIsoDate, todayIso } from '@/domain/dates';

interface Props {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  /** Extra quick option, e.g. the ingredient's typical shelf life. */
  suggestedDays?: number | null;
}

const QUICK = [
  { days: 3, label: '+3 nap' },
  { days: 7, label: '+1 hét' },
  { days: 14, label: '+2 hét' },
];

/** Date input as YYYY-MM-DD text (works the same on web and mobile) with quick-pick chips. */
export function DateField({ label, value, onChange, suggestedDays }: Props) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => setText(value ?? ''), [value]);

  const invalid = text.length > 0 && !isIsoDate(text);
  const today = todayIso();
  const quick = [...QUICK];
  if (suggestedDays && !quick.some((q) => q.days === suggestedDays)) {
    quick.unshift({ days: suggestedDays, label: `+${suggestedDays} nap (szokásos)` });
  }

  return (
    <View>
      <TextInput
        mode="outlined"
        label={label}
        placeholder="ÉÉÉÉ-HH-NN"
        value={text}
        onChangeText={(t) => {
          setText(t);
          if (t === '') onChange(null);
          else if (isIsoDate(t)) onChange(t);
        }}
        error={invalid}
        right={text ? <TextInput.Icon icon="close" onPress={() => onChange(null)} /> : undefined}
      />
      {invalid && <HelperText type="error">Formátum: ÉÉÉÉ-HH-NN</HelperText>}
      <View style={styles.chips}>
        {quick.map((q) => (
          <Chip key={q.days} compact onPress={() => onChange(addDays(today, q.days))}>
            {q.label}
          </Chip>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
});
