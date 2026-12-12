import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { getDb } from '@/db/client';
import { deletePantryItem, getPantryItem, updatePantryItem } from '@/db/repositories/pantryRepo';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { Placeholder } from '@/ui/Placeholder';
import { PantryItemForm } from '@/ui/PantryItemForm';

export default function EditPantryItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [item] = useState(() => getPantryItem(getDb(), id));
  const [confirmOpen, setConfirmOpen] = useState(false);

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
        onDelete={() => setConfirmOpen(true)}
      />
      <ConfirmDialog
        visible={confirmOpen}
        title="Törlöd a tételt?"
        message="A tétel kikerül a készletből."
        onDismiss={() => setConfirmOpen(false)}
        onConfirm={() => {
          deletePantryItem(getDb(), item.id);
          setConfirmOpen(false);
          router.back();
        }}
      />
    </>
  );
}
