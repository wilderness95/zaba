import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/** Loads data synchronously every time the screen gets focus. Returns [data, reload]. */
export function useFocusData<T>(load: () => T): [T | undefined, () => void] {
  const [data, setData] = useState<T>();
  const loadRef = useRef(load);
  loadRef.current = load;
  const reload = useCallback(() => setData(loadRef.current()), []);
  useFocusEffect(reload);
  return [data, reload];
}
