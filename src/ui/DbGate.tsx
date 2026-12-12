import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Text, useTheme } from 'react-native-paper';

import { initDb } from '@/db/client';
import { loadSeed } from '@/seed/loadSeed';

/** Opens the database, runs migrations and the seed before rendering the app. */
export function DbGate({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;
    initDb()
      .then((db) => {
        loadSeed(db);
        if (!cancelled) setReady(true);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e : new Error(String(e)));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <View style={styles.center}>
        <Text variant="titleMedium">Nem sikerült megnyitni az adatbázist</Text>
        <Text selectable style={[styles.error, { color: theme.colors.error }]}>
          {error.message}
          {error.cause instanceof Error ? `\n\n${error.cause.message}` : null}
        </Text>
      </View>
    );
  }
  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text style={styles.loading}>Adatok betöltése…</Text>
      </View>
    );
  }
  return <>{children}</>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  error: { marginTop: 12 },
  loading: { marginTop: 12 },
});
