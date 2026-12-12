import type { ReactNode } from 'react';
import { Chip } from 'react-native-paper';

/** A chip that clearly differs when selected (filled) vs. not (outlined). */
export function ToggleChip({ selected, onPress, children }: { selected: boolean; onPress: () => void; children: ReactNode }) {
  return (
    <Chip mode={selected ? 'flat' : 'outlined'} selected={selected} showSelectedOverlay onPress={onPress}>
      {children}
    </Chip>
  );
}
