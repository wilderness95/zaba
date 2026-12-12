import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

interface Props {
  visible: boolean;
  onClose: () => void;
  onScanned: (code: string) => void;
}

/** Full-screen camera that reports the first EAN/UPC barcode it sees. */
export function BarcodeScanner({ visible, onClose, onScanned }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const done = useRef(false);

  if (!visible) return null;

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} onShow={() => {
        done.current = false;
      }}>
      <View style={styles.container}>
        {!permission ? (
          <View />
        ) : !permission.granted ? (
          <View style={styles.center}>
            <Text style={styles.text}>A vonalkód beolvasásához engedélyezd a kamerát.</Text>
            <Button mode="contained" onPress={requestPermission}>
              Kamera engedélyezése
            </Button>
          </View>
        ) : (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
            onBarcodeScanned={({ data }) => {
              if (done.current) return;
              done.current = true;
              onScanned(data);
            }}
          />
        )}
        <View style={styles.footer}>
          <Text style={styles.text}>Tartsd a vonalkódot a kamera elé.</Text>
          <Button mode="contained-tonal" onPress={onClose}>
            Mégse
          </Button>
        </View>
      </View>
    </Modal>
  );
}

/** Barcode scanning works on phones; on web the code is typed in. */
export const canScanBarcodes = Platform.OS !== 'web';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  footer: { position: 'absolute', bottom: 32, left: 16, right: 16, alignItems: 'center', gap: 12 },
  text: { color: '#fff', textAlign: 'center' },
});
