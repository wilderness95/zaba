import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, List, ProgressBar, Switch, Text, TextInput } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients, type Ingredient } from '@/db/repositories/ingredientRepo';
import { todayIso } from '@/domain/dates';
import { parseReceipt } from '@/domain/receiptParse';
import { OCR_UNAVAILABLE_MESSAGE, ocrAvailable, OcrUnavailableError, recognizeText } from '@/services/ocr';
import { addFreshItems } from '@/services/pantryService';
import { ParsedReviewList, toReviewRows, validRows, type ReviewRow } from '@/ui/ParsedReviewList';

export default function PantryReceiptScreen() {
  const db = getDb();
  const [ingredients, setIngredients] = useState<Ingredient[]>(() => listIngredients(db));
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const [showUnknown, setShowUnknown] = useState(false);
  const available = ocrAvailable();

  const analyse = (text: string) => setRows(toReviewRows(parseReceipt(text, ingredients), ingredients));

  const pick = async (camera: boolean) => {
    setError(null);
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setError('A fotózáshoz engedélyezd a kamerát.');
        return;
      }
    }
    const res = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const uri = res.canceled ? null : res.assets[0]?.uri;
    if (!uri) return;
    setImageUri(uri);
    setRows(null);
    setProgress(0);
    try {
      const text = await recognizeText(uri, setProgress);
      setOcrText(text);
      analyse(text);
    } catch (e) {
      setError(e instanceof OcrUnavailableError ? e.message : 'Nem sikerült beolvasni a képet. Próbáld élesebb, egyenes fotóval.');
    } finally {
      setProgress(null);
    }
  };

  const visible = rows ? (showUnknown ? rows : rows.filter((r) => r.ingredient)) : [];
  const unknownCount = rows ? rows.filter((r) => !r.ingredient).length : 0;
  const valid = rows ? validRows(rows) : [];

  return (
    <>
      <Stack.Screen options={{ title: 'Bevitel blokkfotóról' }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {!available ? (
          <HelperText type="info">{OCR_UNAVAILABLE_MESSAGE}</HelperText>
        ) : (
          <>
            <Text variant="bodyMedium">
              Fotózd le a blokkot egyenesen, jó fényben. A szöveg felismerése a készüléken történik, a kép nem kerül fel sehova.
            </Text>
            <View style={styles.actions}>
              {Platform.OS !== 'web' && (
                <Button mode="contained" icon="camera" onPress={() => pick(true)} disabled={progress !== null}>
                  Fotó készítése
                </Button>
              )}
              <Button mode={Platform.OS === 'web' ? 'contained' : 'outlined'} icon="image" onPress={() => pick(false)} disabled={progress !== null}>
                Kép kiválasztása
              </Button>
            </View>
          </>
        )}
        {error && <HelperText type="error">{error}</HelperText>}
        {imageUri && <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" />}
        {progress !== null && (
          <View style={styles.gap}>
            <Text>Szöveg felismerése… {Math.round(progress * 100)}%</Text>
            <ProgressBar progress={progress} />
            {Platform.OS === 'web' && progress === 0 && (
              <Text variant="bodySmall" style={styles.muted}>
                Első alkalommal a felismerő és a magyar nyelvi adat letöltése eltarthat egy ideig.
              </Text>
            )}
          </View>
        )}

        {rows && (
          <>
            <List.Accordion title="Felismert szöveg" description="Javíthatod, utána dolgozd fel újra" left={(p) => <List.Icon {...p} icon="text-recognition" />}>
              <TextInput mode="outlined" multiline value={ocrText} onChangeText={setOcrText} style={styles.ocr} />
              <Button icon="refresh" onPress={() => analyse(ocrText)}>
                Újrafeldolgozás
              </Button>
            </List.Accordion>

            <Text variant="bodyMedium">
              {rows.length - unknownCount} tételt ismertem fel{unknownCount ? `, ${unknownCount} sort nem` : ''}. Ellenőrizd a
              mennyiségeket, aztán mentsd a készletbe.
            </Text>
            {unknownCount > 0 && (
              <View style={styles.switchRow}>
                <Text>Nem felismert sorok mutatása</Text>
                <Switch value={showUnknown} onValueChange={setShowUnknown} />
              </View>
            )}
            <ParsedReviewList
              rows={visible}
              onChange={(next) => setRows(showUnknown ? next : [...next, ...rows.filter((r) => !r.ingredient)])}
              ingredients={ingredients}
              onIngredientCreated={() => setIngredients(listIngredients(db))}
            />
            <View style={styles.actions}>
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
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' },
  image: { width: '100%', height: 260, backgroundColor: '#0001', borderRadius: 8 },
  gap: { gap: 6 },
  muted: { opacity: 0.6 },
  ocr: { minHeight: 160, fontFamily: Platform.select({ web: 'monospace', default: undefined }) },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
});
