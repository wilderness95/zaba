import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { Snackbar } from 'react-native-paper';

import { getDb } from '@/db/client';
import { restoreSnapshot, takeSnapshot } from '@/services/undo';
import { emitDataChanged } from './dataEvents';

interface Message {
  id: number;
  text: string;
  undo?: () => void;
}

interface FeedbackApi {
  /** Shows a short message at the bottom of the screen. */
  notify: (text: string) => void;
  /**
   * Runs a data-changing action and offers "Visszavonás" afterwards. Returns false if the action
   * threw (an error message is shown instead).
   */
  withUndo: (text: string, action: () => void) => boolean;
}

const FeedbackContext = createContext<FeedbackApi | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message | null>(null);

  const notify = useCallback((text: string) => setMessage({ id: Date.now(), text }), []);

  const withUndo = useCallback((text: string, action: () => void) => {
    const db = getDb();
    const snap = takeSnapshot(db);
    try {
      action();
    } catch (e) {
      console.error(e);
      setMessage({ id: Date.now(), text: 'Valami hiba történt, a művelet nem sikerült.' });
      return false;
    }
    emitDataChanged();
    setMessage({
      id: Date.now(),
      text,
      undo: () => {
        restoreSnapshot(db, snap);
        emitDataChanged();
        setMessage({ id: Date.now() + 1, text: 'Visszavonva' });
      },
    });
    return true;
  }, []);

  const api = useMemo(() => ({ notify, withUndo }), [notify, withUndo]);

  return (
    <FeedbackContext.Provider value={api}>
      {children}
      <Snackbar
        key={message?.id}
        visible={message !== null}
        // Paper calls onDismiss after the action too; only clear the message this snackbar showed.
        onDismiss={() => {
          const shownId = message?.id;
          setMessage((m) => (m && m.id === shownId ? null : m));
        }}
        duration={message?.undo ? 10000 : 3000}
        action={message?.undo ? { label: 'Visszavonás', onPress: message.undo } : undefined}
        wrapperStyle={styles.wrapper}
      >
        {message?.text ?? ''}
      </Snackbar>
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackApi {
  const api = useContext(FeedbackContext);
  if (!api) throw new Error('useFeedback must be used inside FeedbackProvider');
  return api;
}

const styles = StyleSheet.create({
  // Above the tab bar.
  wrapper: { bottom: 56 },
});
