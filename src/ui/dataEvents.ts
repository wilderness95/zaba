import { useEffect, useRef } from 'react';

type Listener = () => void;
const listeners = new Set<Listener>();

/** Tells every mounted screen that the stored data changed (e.g. after an undo). */
export function emitDataChanged(): void {
  for (const l of [...listeners]) l();
}

export function useDataChanged(callback: Listener): void {
  const ref = useRef(callback);
  ref.current = callback;
  useEffect(() => {
    const l = () => ref.current();
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
}
