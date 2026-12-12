/** Web OCR: Tesseract.js (WebAssembly) with Hungarian language data, running in the browser. */
export class OcrUnavailableError extends Error {}

export function ocrAvailable(): boolean {
  return true;
}

export const OCR_UNAVAILABLE_MESSAGE = '';

export async function recognizeText(uri: string, onProgress?: (p: number) => void): Promise<string> {
  const { createWorker, PSM } = await import('tesseract.js');
  // The image never leaves the device; only the engine and the language data are downloaded.
  const worker = await createWorker('hun', 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress?.(m.progress);
    },
  });
  try {
    // PSM 4: a single column of text of variable sizes, works best for receipts.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN, preserve_interword_spaces: '1' });
    const { data } = await worker.recognize(uri);
    return data.text;
  } finally {
    await worker.terminate();
  }
}
