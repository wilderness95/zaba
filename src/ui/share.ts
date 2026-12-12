import { Platform, Share } from 'react-native';

/**
 * Shares text with the system share sheet. On web without the Web Share API the text goes to the
 * clipboard. Returns 'shared', 'copied' or 'failed'.
 */
export async function shareText(text: string, title: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (Platform.OS === 'web') {
      const nav = globalThis.navigator as Navigator | undefined;
      if (nav?.share) {
        await nav.share({ title, text });
        return 'shared';
      }
      await nav?.clipboard.writeText(text);
      return 'copied';
    }
    await Share.share({ message: text, title });
    return 'shared';
  } catch (e) {
    // The user closing the share sheet is not an error worth reporting.
    if ((e as Error).name === 'AbortError') return 'shared';
    return 'failed';
  }
}
