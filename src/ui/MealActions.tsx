import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Dialog, IconButton, List, Portal, Text } from 'react-native-paper';

import { getDb } from '@/db/client';
import type { PlannedMealRow } from '@/db/repositories/planRepo';
import { formatNumber } from '@/domain/format';
import {
  cookMeal,
  reportLeftover,
  setLocked,
  skipMeal,
  swapCandidates,
  swapMeal,
  unskipMeal,
  type SwapCandidate,
} from '@/services/planService';
import { useFeedback } from './Feedback';
import { Stepper } from './Stepper';

interface Props {
  meal: PlannedMealRow;
  onChanged: () => void;
}

/** Megfőztem / Csere / Kihagyom / Maradt belőle + lock, for one planned meal. */
export function MealActions({ meal, onChanged }: Props) {
  const db = getDb();
  const [busy, setBusy] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const [candidates, setCandidates] = useState<SwapCandidate[]>([]);
  const [leftoverOpen, setLeftoverOpen] = useState(false);
  const [leftover, setLeftover] = useState(meal.leftoverServings);

  const { withUndo } = useFeedback();

  /** Runs a (possibly slow, re-planning) action after the spinner rendered, with undo. */
  const act = (message: string, fn: () => void) => {
    setBusy(true);
    setTimeout(() => {
      try {
        withUndo(message, fn);
      } finally {
        setBusy(false);
        onChanged();
      }
    }, 30);
  };

  if (busy) {
    return (
      <View style={styles.row}>
        <ActivityIndicator size="small" />
        <Text>Frissítem a tervet…</Text>
      </View>
    );
  }

  const isLeftover = Boolean(meal.isLeftoverOf);

  return (
    <View>
      {meal.status === 'planned' && (
        <View style={styles.row}>
          <Button mode="contained" icon="check" onPress={() =>
              act(
                isLeftover ? 'Megettük, a maradékot levontam.' : 'Megfőzve. A hozzávalókat levontam a készletből.',
                () => cookMeal(db, meal.id),
              )
            }>
            {isLeftover ? 'Megettük' : 'Megfőztem'}
          </Button>
          {!isLeftover && (
            <Button
              mode="outlined"
              icon="swap-horizontal"
              onPress={() => {
                setCandidates(swapCandidates(db, meal.id));
                setSwapOpen(true);
              }}
            >
              Csere
            </Button>
          )}
          <Button mode="text" onPress={() => act('Kihagyva, a terv többi részét újraterveztem.', () => skipMeal(db, meal.id))}>
            Kihagyom
          </Button>
          {!isLeftover && (
            <IconButton
              icon={meal.locked ? 'lock' : 'lock-open-variant-outline'}
              selected={meal.locked}
              onPress={() =>
                act(meal.locked ? 'Zárolás feloldva' : 'Zárolva: újratervezéskor is marad.', () => setLocked(db, meal.id, !meal.locked))
              }
              accessibilityLabel={meal.locked ? 'Zárolás feloldása' : 'Zárolás (újratervezéskor marad)'}
            />
          )}
        </View>
      )}

      {meal.status === 'cooked' && !isLeftover && (
        <View style={styles.row}>
          <Text style={styles.muted}>
            {meal.leftoverServings > 0 ? `Maradék: ${formatNumber(meal.leftoverServings)} adag` : 'Megfőzve'}
          </Text>
          <Button
            mode="outlined"
            icon="pot-mix-outline"
            onPress={() => {
              setLeftover(meal.leftoverServings);
              setLeftoverOpen(true);
            }}
          >
            Maradt belőle…
          </Button>
        </View>
      )}
      {meal.status === 'cooked' && isLeftover && <Text style={styles.muted}>Megettük</Text>}

      {meal.status === 'skipped' && (
        <View style={styles.row}>
          <Text style={styles.muted}>Kihagyva</Text>
          <Button mode="text" onPress={() => act('Visszatettem a tervbe.', () => unskipMeal(db, meal.id))}>
            Mégis megcsinálom
          </Button>
        </View>
      )}

      <Portal>
        <Dialog visible={swapOpen} onDismiss={() => setSwapOpen(false)} style={styles.dialog}>
          <Dialog.Title>Mit főznél helyette?</Dialog.Title>
          <Dialog.ScrollArea>
            <ScrollView>
              {candidates.length === 0 && <Text style={styles.pad}>Nincs más megfelelő recept erre az étkezésre.</Text>}
              {candidates.map((c) => (
                <List.Item
                  key={c.recipeId}
                  title={c.name}
                  description={
                    `${c.activeMinutes} perc · itthon: ${Math.round(c.coverage * 100)}%` +
                    (c.missing.length ? ` · venni: ${c.missing.join(', ')}` : '')
                  }
                  descriptionNumberOfLines={2}
                  onPress={() => {
                    setSwapOpen(false);
                    act(`Lecseréltem: ${c.name}. A terv többi részét újraterveztem.`, () => swapMeal(db, meal.id, c.recipeId));
                  }}
                />
              ))}
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setSwapOpen(false)}>Mégse</Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog visible={leftoverOpen} onDismiss={() => setLeftoverOpen(false)}>
          <Dialog.Title>Mennyi maradt?</Dialog.Title>
          <Dialog.Content style={styles.gap}>
            <Stepper
              label="Maradék"
              value={leftover}
              onChange={setLeftover}
              min={0}
              max={Math.max(10, Math.ceil(meal.cookServings))}
              step={0.5}
              suffix="adag"
            />
            <Text variant="bodySmall" style={styles.muted}>
              A tervező beosztja a következő napok ebédjeibe vagy vacsoráiba.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setLeftoverOpen(false)}>Mégse</Button>
            <Button
              onPress={() => {
                setLeftoverOpen(false);
                act('Maradék rögzítve, beosztottam a következő napokra.', () => reportLeftover(db, meal.id, leftover));
              }}
            >
              Mentés
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  muted: { opacity: 0.7 },
  gap: { gap: 8 },
  pad: { padding: 16 },
  dialog: { maxHeight: '80%' },
});
