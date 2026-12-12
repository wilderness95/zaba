import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, TextInput } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients, type Ingredient } from '@/db/repositories/ingredientRepo';
import { todayIso } from '@/domain/dates';
import { parseIngredientText } from '@/domain/textParse';
import { addFreshItems } from '@/services/pantryService';
import { ParsedReviewList, toReviewRows, validRows, type ReviewRow } from '@/ui/ParsedReviewList';

export default function PantryTextScreen() {
  const db = getDb();
  const [ingredients, setIngredients] = useState<Ingredient[]>(() => listIngredients(db));
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const valid = rows ? validRows(rows) : [];

  return (
    <>
      <Stack.Screen options={{ title: 'Bevitel szövegből' }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {rows === null ? (
          <>
            <Text variant="bodyMedium">
              Írd be vagy másold be, mi van itthon. Egy sorba egy tételt, vagy vesszővel elválasztva.
            </Text>
            <TextInput
              mode="outlined"
              multiline
              numberOfLines={8}
              style={styles.input}
              placeholder={'2 tejföl\nfél kg krumpli\n10 tojás, 1 l tej\n20 dkg sajt'}
              value={text}
              onChangeText={setText}
              autoFocus
            />
            <Button mode="contained" icon="text-search" disabled={!text.trim()} onPress={() => setRows(toReviewRows(parseIngredientText(text, ingredients), ingredients))}>
              Feldolgozás
            </Button>
          </>
        ) : (
          <>
            <Text variant="bodyMedium">
              {rows.length} tételt találtam. Ellenőrizd, javítsd, aztán mentsd a készletbe. A lejáratot az alapanyag szokásos
              eltarthatóságából számolom, utána a készletben módosítható.
            </Text>
            <ParsedReviewList
              rows={rows}
              onChange={setRows}
              ingredients={ingredients}
              onIngredientCreated={() => setIngredients(listIngredients(db))}
            />
            <View style={styles.actions}>
              <Button onPress={() => setRows(null)}>Vissza a szöveghez</Button>
              <Button
                mode="contained"
                icon="check"
                disabled={valid.length === 0}
                onPress={() => {
                  addFreshItems(db, valid, todayIso());
                  router.back();
                }}
              >
                {valid.length} tétel mentése
              </Button>
            </View>
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 48, maxWidth: 720, width: '100%', alignSelf: 'center' },
  input: { minHeight: 160 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' },
});
