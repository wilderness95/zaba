import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { List, Surface, TextInput } from 'react-native-paper';

import type { Ingredient } from '@/db/repositories/ingredientRepo';
import { searchIngredients } from '@/domain/search';
import { NewIngredientDialog } from './NewIngredientDialog';

interface Props {
  ingredients: Ingredient[];
  value: Ingredient | null;
  onChange: (ingredient: Ingredient | null) => void;
  /** Called after a new ingredient was created, so the caller can refresh its list. */
  onIngredientCreated?: (ingredient: Ingredient) => void;
  autoFocus?: boolean;
}

/** Text field with accent-insensitive autocomplete over the ingredient dictionary. */
export function IngredientPicker({ ingredients, value, onChange, onIngredientCreated, autoFocus }: Props) {
  const [query, setQuery] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const matches = useMemo(() => searchIngredients(ingredients, query), [ingredients, query]);

  if (value) {
    return (
      <TextInput
        mode="outlined"
        label="Alapanyag"
        value={value.name}
        editable={false}
        right={<TextInput.Icon icon="close" onPress={() => onChange(null)} accessibilityLabel="Másik alapanyag" />}
      />
    );
  }

  return (
    <View>
      <TextInput
        mode="outlined"
        label="Alapanyag"
        placeholder="pl. tejföl, krumpli"
        value={query}
        onChangeText={setQuery}
        autoFocus={autoFocus}
        left={<TextInput.Icon icon="magnify" />}
      />
      {query.trim().length > 0 && (
        <Surface style={styles.results} elevation={1}>
          {matches.map((ing) => (
            <List.Item
              key={ing.id}
              title={ing.name}
              description={ing.category}
              onPress={() => {
                onChange(ing);
                setQuery('');
              }}
            />
          ))}
          <List.Item
            title={`Új alapanyag: „${query.trim()}”`}
            left={(p) => <List.Icon {...p} icon="plus" />}
            onPress={() => setDialogOpen(true)}
          />
        </Surface>
      )}
      <NewIngredientDialog
        visible={dialogOpen}
        initialName={query.trim()}
        onDismiss={() => setDialogOpen(false)}
        onCreated={(ing) => {
          setDialogOpen(false);
          setQuery('');
          onIngredientCreated?.(ing);
          onChange(ing);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  results: { marginTop: 4, borderRadius: 8 },
});
