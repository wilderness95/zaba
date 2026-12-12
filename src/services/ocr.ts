import { NativeModules } from 'react-native';

import { rowsFromBoxes, type TextBox } from '@/domain/receiptParse';

/** Thrown when this build cannot do OCR (Expo Go has no ML Kit). */
export class OcrUnavailableError extends Error {}

/** Native OCR: Google ML Kit, on-device. Needs a development build (not in Expo Go). */
export function ocrAvailable(): boolean {
  return Boolean(NativeModules.TextRecognition);
}

export const OCR_UNAVAILABLE_MESSAGE =
  'A blokkolvasás telefonon development buildet igényel (az Expo Go nem tartalmazza az ML Kitet). ' +
  'Addig használd a webes változatot, vagy írd be a tételeket szövegként.';

export async function recognizeText(uri: string, _onProgress?: (p: number) => void): Promise<string> {
  if (!ocrAvailable()) throw new OcrUnavailableError(OCR_UNAVAILABLE_MESSAGE);
  // Loaded lazily so Expo Go never touches the missing native module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const TextRecognition = require('@react-native-ml-kit/text-recognition').default as {
    recognize: (uri: string) => Promise<{ text: string; blocks: { lines: { text: string; frame?: { left: number; top: number; height: number } }[] }[] }>;
  };
  const result = await TextRecognition.recognize(uri);
  const boxes: TextBox[] = [];
  for (const block of result.blocks) {
    for (const line of block.lines) {
      if (!line.frame) return result.text;
      boxes.push({ text: line.text, left: line.frame.left, top: line.frame.top, height: line.frame.height });
    }
  }
  return boxes.length ? rowsFromBoxes(boxes) : result.text;
}
