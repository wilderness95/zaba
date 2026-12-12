import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Dialog, HelperText, IconButton, List, Portal, Text, TextInput } from 'react-native-paper';

import { formatQty } from '@/domain/format';
import { isValidBarcode, type OffProduct } from '@/domain/off';
import { OffError, offByBarcode, offSearch } from '@/services/openFoodFacts';
import { BarcodeScanner, canScanBarcodes } from './BarcodeScanner';

interface Props {
  visible: boolean;
  initialQuery?: string;
  onDismiss: () => void;
  onPick: (product: OffProduct) => void;
}

export function describeOff(p: OffProduct): string {
  return [
    p.brand,
    p.packageQty && p.unit ? formatQty(p.packageQty, p.unit) : null,
    p.kcalPer100 !== null ? `${p.kcalPer100} kcal/100` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Search Open Food Facts by name or barcode (typed or scanned). */
export function OffSearchDialog({ visible, initialQuery = '', onDismiss, onPick }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<OffProduct[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const run = async (q: string) => {
    const term = q.trim();
    if (!term) return;
    setLoading(true);
    setError(null);
    try {
      if (/^\d{8,14}$/.test(term)) {
        if (!isValidBarcode(term)) {
          setError('Ez nem érvényes vonalkód (hibás ellenőrző számjegy).');
          setResults(null);
          return;
        }
        const p = await offByBarcode(term);
        setResults(p ? [p] : []);
      } else {
        setResults(await offSearch(term));
      }
    } catch (e) {
      setError(e instanceof OffError ? e.message : 'Hiba történt a keresés közben.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title>Open Food Facts</Dialog.Title>
        <Dialog.Content style={styles.gap}>
          <View style={styles.row}>
            <TextInput
              mode="outlined"
              dense
              style={styles.flex}
              label="Terméknév vagy vonalkód"
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => run(query)}
              returnKeyType="search"
              autoFocus
            />
            {canScanBarcodes && <IconButton icon="barcode-scan" mode="contained-tonal" onPress={() => setScanning(true)} accessibilityLabel="Vonalkód beolvasása" />}
          </View>
          <Button mode="contained" icon="magnify" onPress={() => run(query)} disabled={loading || !query.trim()}>
            Keresés
          </Button>
          {error && <HelperText type="error">{error}</HelperText>}
        </Dialog.Content>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView keyboardShouldPersistTaps="handled">
            {loading && <ActivityIndicator style={styles.pad} />}
            {!loading && results?.length === 0 && <Text style={styles.pad}>Nincs találat. A termék kézzel is felvihető.</Text>}
            {!loading &&
              results?.map((p) => (
                <List.Item
                  key={p.code}
                  title={p.name}
                  description={describeOff(p)}
                  descriptionNumberOfLines={2}
                  onPress={() => onPick(p)}
                  left={(props) => <List.Icon {...props} icon="package-variant-closed" />}
                />
              ))}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Text variant="bodySmall" style={styles.credit}>
            Adatok: Open Food Facts (ODbL)
          </Text>
          <Button onPress={onDismiss}>Bezárás</Button>
        </Dialog.Actions>
      </Dialog>
      <BarcodeScanner
        visible={scanning}
        onClose={() => setScanning(false)}
        onScanned={(code) => {
          setScanning(false);
          setQuery(code);
          void run(code);
        }}
      />
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '90%' },
  gap: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  flex: { flex: 1 },
  scroll: { maxHeight: 360 },
  pad: { padding: 16 },
  credit: { flex: 1, opacity: 0.6, paddingLeft: 16 },
});
