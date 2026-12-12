import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Chip, FAB, Searchbar, Text, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { normalizeText } from '@/domain/search';
import type { MealType } from '@/domain/types';
import { browseRecipes } from '@/services/planService';
import { MEAL_LABELS } from '@/ui/labels';
import { Tag } from '@/ui/Tag';
import { useFocusData } from '@/ui/useFocusData';

type MealFilter = MealType | 'all';

export default function RecipesScreen() {
  const theme = useTheme();
  const [recipes] = useFocusData(() => browseRecipes(getDb()));
  const [query, setQuery] = useState('');
  const [meal, setMeal] = useState<MealFilter>('all');
  const [vegOnly, setVegOnly] = useState(false);
  const [atHome, setAtHome] = useState(false);
  const [favOnly, setFavOnly] = useState(false);

  const visible = useMemo(() => {
    const q = normalizeText(query);
    return (recipes ?? []).filter(
      (r) =>
        (!q || normalizeText(r.name).includes(q) || r.tags.some((t) => normalizeText(t).includes(q))) &&
        (meal === 'all' || r.mealTypes.includes(meal)) &&
        (!vegOnly || r.vegetarian) &&
        (!atHome || r.coverage >= 0.75) &&
        (!favOnly || r.pref === 'favorite'),
    );
  }, [recipes, query, meal, vegOnly, atHome, favOnly]);

  return (
    <>
      <Stack.Screen options={{ title: 'Receptek' }} />
      <FlatList
        data={visible}
        keyExtractor={(r) => r.recipeId}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <Searchbar placeholder="Recept vagy címke keresése" value={query} onChangeText={setQuery} />
            <View style={styles.chips}>
              {(['all', 'breakfast', 'lunch', 'dinner', 'snack'] as MealFilter[]).map((m) => (
                <Chip key={m} compact mode={meal === m ? 'flat' : 'outlined'} selected={meal === m} onPress={() => setMeal(m)}>
                  {m === 'all' ? 'Mind' : MEAL_LABELS[m]}
                </Chip>
              ))}
            </View>
            <View style={styles.chips}>
              <Chip compact icon="fridge-outline" mode={atHome ? 'flat' : 'outlined'} selected={atHome} onPress={() => setAtHome((v) => !v)}>
                Szinte minden itthon van
              </Chip>
              <Chip compact icon="heart" mode={favOnly ? 'flat' : 'outlined'} selected={favOnly} onPress={() => setFavOnly((v) => !v)}>
                Kedvencek
              </Chip>
              <Chip compact icon="leaf" mode={vegOnly ? 'flat' : 'outlined'} selected={vegOnly} onPress={() => setVegOnly((v) => !v)}>
                Vegetáriánus
              </Chip>
            </View>
            <Text variant="bodySmall" style={styles.muted}>
              {visible.length} recept · elöl a kedvencek, aztán amelyekhez a legtöbb minden megvan
            </Text>
          </View>
        }
        ListEmptyComponent={<Text style={[styles.muted, styles.center]}>Nincs ilyen recept.</Text>}
        renderItem={({ item: r }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: r.recipeId } })}
            style={({ pressed }) => [styles.card, { backgroundColor: pressed ? theme.colors.surfaceVariant : theme.colors.elevation.level1 }, (!r.fitsSettings || r.pref === 'disliked') && styles.dim]}
            accessibilityRole="button"
            accessibilityLabel={r.name}
          >
            <Text variant="titleMedium">{r.name}</Text>
            <Text variant="bodySmall" style={styles.muted}>
              {r.mealTypes.map((m) => MEAL_LABELS[m]).join(', ')} · {r.activeMinutes} perc
              {r.totalMinutes > r.activeMinutes ? ` (összesen ${r.totalMinutes})` : ''}
            </Text>
            <View style={styles.tags}>
              <Tag
                icon="fridge-outline"
                tone={r.coverage >= 0.75 ? 'good' : r.coverage >= 0.4 ? 'warn' : 'neutral'}
                label={`itthon: ${Math.round(r.coverage * 100)}%`}
              />
              {r.pref === 'favorite' && <Tag icon="heart" tone="good" label="kedvenc" />}
              {r.pref === 'disliked' && <Tag icon="thumb-down-outline" tone="bad" label="nem kérjük" />}
              {r.vegetarian && <Tag icon="leaf" label="vegetáriánus" />}
              {r.recipeId.startsWith('user-') && <Tag icon="account-outline" label="saját" />}
              {!r.fitsSettings && <Tag icon="cog-outline" tone="bad" label="nem illik a beállításokhoz" />}
            </View>
            {r.missing.length > 0 && (
              <Text variant="bodySmall" style={styles.muted} numberOfLines={2}>
                Venni kell: {r.missing.join(', ')}
              </Text>
            )}
          </Pressable>
        )}
      />
      <FAB icon="plus" label="Új recept" style={styles.fab} onPress={() => router.push('/recipe/edit')} />
    </>
  );
}

const styles = StyleSheet.create({
  fab: { position: 'absolute', right: 16, bottom: 16 },
  container: { padding: 16, gap: 10, paddingBottom: 96, maxWidth: 720, width: '100%', alignSelf: 'center' },
  header: { gap: 10, marginBottom: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  card: { borderRadius: 12, padding: 14, gap: 2 },
  dim: { opacity: 0.6 },
  muted: { opacity: 0.7 },
  center: { textAlign: 'center', padding: 24 },
});
