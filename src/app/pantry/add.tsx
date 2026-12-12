import { router, Stack } from 'expo-router';

import { getDb } from '@/db/client';
import { addPantryItem } from '@/db/repositories/pantryRepo';
import { PantryItemForm } from '@/ui/PantryItemForm';

export default function AddPantryItemScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Új tétel a készletbe' }} />
      <PantryItemForm
        submitLabel="Hozzáadás"
        onSubmit={(input) => {
          addPantryItem(getDb(), input);
          router.back();
        }}
      />
    </>
  );
}
