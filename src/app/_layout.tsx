import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DbGate } from '@/ui/DbGate';
import { theme } from '@/ui/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <PaperProvider
        theme={theme}
        settings={{ icon: (props) => <MaterialCommunityIcons {...(props as any)} /> }}
      >
        <DbGate>
          <Stack screenOptions={{ headerBackTitle: 'Vissza' }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          </Stack>
        </DbGate>
        <StatusBar style="dark" />
      </PaperProvider>
    </SafeAreaProvider>
  );
}
