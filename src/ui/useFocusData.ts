import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { useDataChanged } from './dataEvents';

/** Loads data synchronously every time the screen gets focus or the data changes. Returns [data, reload]. */
export function useFocusData<T>(load: () => T): [T | undefined, () => void] {
  const [data, setData] = useState<T>();
  const loadRef = useRef(load);
  loadRef.current = load;
  const reload = useCallback(() => setData(loadRef.current()), []);
  useFocusEffect(reload);
  // Also reload when data changed elsewhere (undo, a re-plan started from another screen).
  useDataChanged(reload);
  return [data, reload];
}
