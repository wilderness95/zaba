import { router } from 'expo-router';
import { Dialog, List, Portal } from 'react-native-paper';

const METHODS = [
  { icon: 'pencil-plus-outline', title: 'Kézzel', description: 'Egy tétel, pontos lejárattal', href: '/pantry/add' },
  { icon: 'text-box-plus-outline', title: 'Szövegből', description: 'Pl. „2 tejföl, fél kg krumpli, 10 tojás”', href: '/pantry/text' },
  { icon: 'barcode-scan', title: 'Vonalkóddal', description: 'Termékadatok az Open Food Factsből', href: '/pantry/barcode' },
  { icon: 'receipt-text-outline', title: 'Blokkfotóról', description: 'A blokk minden tétele egyszerre', href: '/pantry/receipt' },
] as const;

/** "How do you want to add?" chooser for the pantry. */
export function AddPantryDialog({ visible, onDismiss }: { visible: boolean; onDismiss: () => void }) {
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        <Dialog.Title>Hogyan viszed fel?</Dialog.Title>
        <Dialog.Content>
          {METHODS.map((m) => (
            <List.Item
              key={m.href}
              title={m.title}
              description={m.description}
              left={(p) => <List.Icon {...p} icon={m.icon} />}
              onPress={() => {
                onDismiss();
                router.push(m.href);
              }}
            />
          ))}
        </Dialog.Content>
      </Dialog>
    </Portal>
  );
}
