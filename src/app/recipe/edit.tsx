import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, HelperText, Switch, Text, TextInput, useTheme } from 'react-native-paper';

import { getDb } from '@/db/client';
import { listIngredients, type Ingredient } from '@/db/repositories/ingredientRepo';
import { deleteUserRecipe, getRecipeDetail, isRecipeUsed, saveUserRecipe } from '@/db/repositories/recipeRepo';
import { formatNumber, parseDecimal } from '@/domain/format';
import { parseIngredientText } from '@/domain/textParse';
import type { Equipment, MealType } from '@/domain/types';
import { setRecipePref } from '@/services/recipePrefs';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { useFeedback } from '@/ui/Feedback';
import { MEAL_LABELS } from '@/ui/labels';
import { ParsedReviewList, toReviewRows, type ReviewRow } from '@/ui/ParsedReviewList';
import { Stepper } from '@/ui/Stepper';

const EQUIPMENT: { value: Equipment; label: string }[] = [
  { value: 'stovetop', label: 'Tűzhely' },
  { value: 'oven', label: 'Sütő' },
  { value: 'microwave', label: 'Mikró' },
  { value: 'airfryer', label: 'Airfryer' },
];
const toggle = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/**
 * New recipe, editing a user recipe (?id=) or customising a built-in one (?copyOf=, saved as a
 * new user recipe; the original is then excluded from planning so the two do not compete).
 */
export default function RecipeEditScreen() {
  const { id, copyOf } = useLocalSearchParams<{ id?: string; copyOf?: string }>();
  const db = getDb();
  const theme = useTheme();
  const { notify } = useFeedback();
  const [ingredients, setIngredients] = useState<Ingredient[]>(() => listIngredients(db));
  const source = useMemo(() => getRecipeDetail(db, id ?? copyOf ?? ''), [db, id, copyOf]);
  const byId = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);

  const [name, setName] = useState(source ? (copyOf ? `${source.name} (saját)` : source.name) : '');
  const [servings, setServings] = useState(source?.servings ?? 4);
  const [activeMinutes, setActiveMinutes] = useState(source?.activeMinutes ?? 30);
  const [totalMinutes, setTotalMinutes] = useState(source?.totalMinutes ?? 30);
  const [mealTypes, setMealTypes] = useState<MealType[]>((source?.mealTypes as MealType[]) ?? ['lunch', 'dinner']);
  const [equipment, setEquipment] = useState<string[]>(source?.equipment ?? ['stovetop']);
  const [vegetarian, setVegetarian] = useState(source?.dietFlags.includes('vegetarian') ?? false);
  const [leftoverFriendly, setLeftoverFriendly] = useState(source?.leftoverFriendly ?? true);
  const [leftoverDays, setLeftoverDays] = useState(source?.maxLeftoverDays ?? 2);
  const [tagsText, setTagsText] = useState(source?.tags.join(', ') ?? '');
  const [stepsText, setStepsText] = useState(source?.steps.join('\n') ?? '');
  const [rows, setRows] = useState<ReviewRow[]>(() =>
    (source?.lines ?? []).flatMap((l, idx) => {
      // Substitution groups are not editable here: the first member stands in for the group.
      const ingId = l.ingredientId ?? l.groupIngredientIds[0];
      if (!ingId) return [];
      return [{ key: `src-${idx}`, raw: '', ingredient: byId.get(ingId) ?? null, qtyText: formatNumber(l.qty), unit: l.unit, guessed: false }];
    }),
  );
  const [optional, setOptional] = useState<Set<string>>(
    () => new Set((source?.lines ?? []).flatMap((l, idx) => (l.optional ? [`src-${idx}`] : []))),
  );
  const [pasteText, setPasteText] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const steps = stepsText
    .split('\n')
    .map((s) => s.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter(Boolean);
  const lines = rows.flatMap((r) => {
    const qty = parseDecimal(r.qtyText);
    if (!r.ingredient || qty === null || qty <= 0) return [];
    return [{ ingredientId: r.ingredient.id, qty, unit: r.ingredient.defaultUnit, optional: optional.has(r.key) }];
  });
  const problems = [
    !name.trim() && 'Adj nevet a receptnek.',
    mealTypes.length === 0 && 'Válassz legalább egy étkezést.',
    equipment.length === 0 && 'Válassz legalább egy eszközt.',
    lines.length === 0 && 'Adj meg legalább egy hozzávalót.',
    lines.length < rows.length && 'Néhány hozzávalónál hiányzik az alapanyag vagy a mennyiség.',
    steps.length === 0 && 'Írd le az elkészítés lépéseit.',
  ].filter((p): p is string => Boolean(p));

  const save = () => {
    if (problems.length) return;
    const newId = saveUserRecipe(
      db,
      {
        name: name.trim(),
        servings,
        activeMinutes,
        totalMinutes: Math.max(totalMinutes, activeMinutes),
        mealTypes,
        equipment,
        dietFlags: vegetarian ? ['vegetarian'] : [],
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        steps,
        leftoverFriendly,
        maxLeftoverDays: leftoverFriendly ? leftoverDays : null,
        lines,
      },
      id,
    );
    if (copyOf) setRecipePref(db, copyOf, 'disliked');
    notify(copyOf ? 'Elmentve saját receptként. Az eredetit ezentúl nem tervezem be.' : 'Recept elmentve.');
    // A new recipe opens its own page in place of the editor; an edited one returns to it.
    if (id && router.canGoBack()) router.back();
    else router.replace({ pathname: '/recipe/[id]', params: { id: newId } });
  };

  const addFromText = () => {
    const parsed = toReviewRows(parseIngredientText(pasteText, ingredients), ingredients);
    setRows((r) => [...r, ...parsed]);
    setPasteText('');
  };

  return (
    <>
      <Stack.Screen options={{ title: id ? 'Recept szerkesztése' : 'Új recept' }} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <TextInput mode="outlined" label="A recept neve" value={name} onChangeText={setName} />

        <Card mode="outlined">
          <Card.Content style={styles.gap}>
            <Stepper label="Adag" value={servings} onChange={setServings} min={1} max={20} />
            <Stepper label="Munkaidő" value={activeMinutes} onChange={setActiveMinutes} min={5} max={240} step={5} suffix="perc" />
            <Stepper
              label="Teljes idő (sütéssel)"
              value={Math.max(totalMinutes, activeMinutes)}
              onChange={setTotalMinutes}
              min={activeMinutes}
              max={600}
              step={5}
              suffix="perc"
            />
            <Text variant="labelLarge">Mikor ennétek?</Text>
            <View style={styles.chips}>
              {(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]).map((m) => (
                <Chip key={m} mode={mealTypes.includes(m) ? 'flat' : 'outlined'} selected={mealTypes.includes(m)} onPress={() => setMealTypes(toggle(mealTypes, m))}>
                  {MEAL_LABELS[m]}
                </Chip>
              ))}
            </View>
            <Text variant="labelLarge">Mi kell hozzá?</Text>
            <View style={styles.chips}>
              {EQUIPMENT.map((e) => (
                <Chip
                  key={e.value}
                  mode={equipment.includes(e.value) ? 'flat' : 'outlined'}
                  selected={equipment.includes(e.value)}
                  onPress={() => setEquipment(toggle(equipment, e.value))}
                >
                  {e.label}
                </Chip>
              ))}
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.flex}>Vegetáriánus</Text>
              <Switch value={vegetarian} onValueChange={setVegetarian} />
            </View>
            <View style={styles.switchRow}>
              <View style={styles.flex}>
                <Text>Maradéknak is jó</Text>
                <Text variant="bodySmall" style={styles.muted}>
                  Főzhető dupla adag, a fele későbbre marad.
                </Text>
              </View>
              <Switch value={leftoverFriendly} onValueChange={setLeftoverFriendly} />
            </View>
            {leftoverFriendly && (
              <Stepper label="Meddig áll el?" value={leftoverDays} onChange={setLeftoverDays} min={1} max={5} suffix="nap" />
            )}
          </Card.Content>
        </Card>

        <Text variant="titleMedium">Hozzávalók ({formatNumber(servings)} adaghoz)</Text>
        <TextInput
          mode="outlined"
          multiline
          numberOfLines={3}
          label="Sorold fel, és felismerem őket"
          placeholder={'50 dkg krumpli, 4 tojás\n2 dl tejföl'}
          value={pasteText}
          onChangeText={setPasteText}
        />
        <View style={styles.row}>
          <Button mode="contained-tonal" icon="text-search" disabled={!pasteText.trim()} onPress={addFromText}>
            Hozzáadás a listához
          </Button>
          <Button
            icon="plus"
            onPress={() => setRows((r) => [...r, { key: `new-${Date.now()}`, raw: '', ingredient: null, qtyText: '', unit: null, guessed: false }])}
          >
            Egy hozzávaló
          </Button>
        </View>
        <ParsedReviewList rows={rows} onChange={setRows} ingredients={ingredients} onIngredientCreated={() => setIngredients(listIngredients(db))} />
        {rows.length > 0 && (
          <View style={styles.chips}>
            <Text variant="bodySmall" style={styles.muted}>
              Opcionális:
            </Text>
            {rows
              .filter((r) => r.ingredient)
              .map((r) => (
                <Chip
                  key={r.key}
                  compact
                  mode={optional.has(r.key) ? 'flat' : 'outlined'}
                  selected={optional.has(r.key)}
                  onPress={() => setOptional((o) => new Set(o.has(r.key) ? [...o].filter((k) => k !== r.key) : [...o, r.key]))}
                >
                  {r.ingredient!.name}
                </Chip>
              ))}
          </View>
        )}

        <Text variant="titleMedium">Elkészítés</Text>
        <TextInput
          mode="outlined"
          multiline
          numberOfLines={8}
          label="Egy sor = egy lépés"
          placeholder={'A krumplit megfőzzük.\nA tojást keményre főzzük.\n180 °C-on 30 percig sütjük.'}
          value={stepsText}
          onChangeText={setStepsText}
        />
        <Text variant="bodySmall" style={styles.muted}>
          {steps.length} lépés. Ha egy lépésben időt írsz („20 percig”), a főző módban időzítőt indíthatsz belőle.
        </Text>

        <TextInput mode="outlined" label="Címkék (vesszővel)" placeholder="gyors, olcsó" value={tagsText} onChangeText={setTagsText} />

        {problems.map((p) => (
          <HelperText key={p} type="error">
            {p}
          </HelperText>
        ))}
        <Button mode="contained" icon="content-save" disabled={problems.length > 0} onPress={save} contentStyle={styles.big}>
          Mentés
        </Button>
        {id && source?.source === 'user' && (
          <Button textColor={theme.colors.error} icon="delete-outline" onPress={() => setConfirmDelete(true)}>
            Recept törlése
          </Button>
        )}
      </ScrollView>
      <ConfirmDialog
        visible={confirmDelete}
        title="Törlöd a receptet?"
        message={
          id && isRecipeUsed(db, id)
            ? 'Ez a recept szerepel egy tervben, ezért nem törölhető. Helyette kizárom: a tervező többé nem használja.'
            : 'A recept véglegesen törlődik.'
        }
        confirmLabel={id && isRecipeUsed(db, id) ? 'Kizárás' : 'Törlés'}
        onDismiss={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          if (!id) return;
          if (isRecipeUsed(db, id)) {
            setRecipePref(db, id, 'disliked');
            notify('A receptet kizártam a tervezésből.');
          } else {
            deleteUserRecipe(db, id);
            notify('Recept törölve.');
            router.dismissTo('/recipes');
            return;
          }
          if (router.canGoBack()) router.back();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 48, maxWidth: 720, width: '100%', alignSelf: 'center' },
  gap: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  muted: { opacity: 0.7 },
  big: { paddingVertical: 6 },
});
