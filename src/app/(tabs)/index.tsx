import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Card, Text } from 'react-native-paper';

import { getDb } from '@/db/client';
import { getDbStats, type DbStats } from '@/db/repositories/statsRepo';

export default function TodayScreen() {
  const [stats, setStats] = useState<DbStats | null>(null);

  useEffect(() => {
    setStats(getDbStats(getDb()));
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text variant="headlineSmall">Mai terv</Text>
      <Text style={styles.muted}>Még nincs terv. A tervezés a 4. lépésben készül el.</Text>

      <Card style={styles.card}>
        <Card.Title title="Adatbázis" subtitle="Az ősfeltöltés állapota" />
        <Card.Content>
          <Text testID="stat-recipes">Receptek: {stats?.recipes ?? '…'}</Text>
          <Text>Alapanyagok: {stats?.ingredients ?? '…'}</Text>
          <Text>Kedvenc termékek: {stats?.products ?? '…'}</Text>
          <Text>Készlettételek: {stats?.pantryItems ?? '…'}</Text>
        </Card.Content>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  muted: { opacity: 0.7 },
  card: { marginTop: 8 },
});
