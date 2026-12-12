import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Button, Dialog, Portal, SegmentedButtons, Text, TextInput } from 'react-native-paper';

import { getDb } from '@/db/client';
import { createIngredient, type Ingredient } from '@/db/repositories/ingredientRepo';
import { parseDecimal } from '@/domain/format';
import type { Storage, Unit } from '@/domain/types';
import { STORAGE_OPTIONS, UNIT_OPTIONS } from './labels';

interface Props {
  visible: boolean;
  initialName: string;
  onDismiss: () => void;
  onCreated: (ingredient: Ingredient) => void;
}

export function NewIngredientDialog({ visible, initialName, onDismiss, onCreated }: Props) {
  const [name, setName] = useState(initialName);
  const [unit, setUnit] = useState<Unit>('g');
  const [storage, setStorage] = useState<Storage>('fridge');
  const [shelfLife, setShelfLife] = useState('');

  useEffect(() => {
    if (visible) setName(initialName);
  }, [visible, initialName]);

  const save = () => {
    const ingredient = createIngredient(getDb(), {
      name,
      defaultUnit: unit,
      storage,
      shelfLifeDays: parseDecimal(shelfLife),
    });
    onCreated(ingredient);
  };

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        <Dialog.Title>Új alapanyag</Dialog.Title>
        <Dialog.Content style={styles.content}>
          <TextInput mode="outlined" label="Név" value={name} onChangeText={setName} />
          <Text variant="labelMedium">Alap mértékegység</Text>
          <SegmentedButtons value={unit} onValueChange={(v) => setUnit(v as Unit)} buttons={UNIT_OPTIONS} />
          <Text variant="labelMedium">Hol tárolod?</Text>
          <SegmentedButtons
            value={storage}
            onValueChange={(v) => setStorage(v as Storage)}
            buttons={STORAGE_OPTIONS}
          />
          <TextInput
            mode="outlined"
            label="Szokásos eltarthatóság (nap)"
            keyboardType="numeric"
            value={shelfLife}
            onChangeText={setShelfLife}
          />
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Mégse</Button>
          <Button onPress={save} disabled={!name.trim()}>
            Létrehozás
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  content: { gap: 10 },
});
