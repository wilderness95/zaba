import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

export function Placeholder({ title, step }: { title: string; step?: number }) {
  return (
    <View style={styles.center}>
      <Text variant="titleMedium">{title}</Text>
      {step !== undefined && <Text style={styles.sub}>Ez a képernyő a(z) {step}. lépésben készül el.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  sub: { marginTop: 8, opacity: 0.7 },
});
