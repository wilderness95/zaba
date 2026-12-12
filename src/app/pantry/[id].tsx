import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { getDb } from '@/db/client';
import { getIngredient } from '@/db/repositories/ingredientRepo';
import { deletePantryItem, getPantryItem, updatePantryItem } from '@/db/repositories/pantryRepo';
import { useFeedback } from '@/ui/Feedback';
import { Placeholder } from '@/ui/Placeholder';
import { PantryItemForm } from '@/ui/PantryItemForm';

export default function EditPantryItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [item] = useState(() => getPantryItem(getDb(), id));
  const { withUndo } = useFeedback();

  if (!item) return <Placeholder title="Ez a tétel már nincs meg" />;

  return (
    <>
      <Stack.Screen options={{ title: 'Tétel szerkesztése' }} />
      <PantryItemForm
        initial={item}
        submitLabel="Mentés"
        onSubmit={(input) => {
          updatePantryItem(getDb(), item.id, input);
          router.back();
        }}
        onDelete={() => {
          withUndo(`${getIngredient(getDb(), item.ingredientId)?.name ?? 'A tétel'} kikerült a készletből.`, () => deletePantryItem(getDb(), item.id));
          router.back();
        }}
      />
    </>
  );
}
