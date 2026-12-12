import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Stack, ThemeProvider } from 'expo-router';
import { useColorScheme } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DbGate } from '@/ui/DbGate';
import { FeedbackProvider } from '@/ui/Feedback';
import { ReminderSync } from '@/ui/ReminderSync';
import { darkTheme, lightTheme, navigationTheme } from '@/ui/theme';

export default function RootLayout() {
  const dark = useColorScheme() === 'dark';
  const theme = dark ? darkTheme : lightTheme;
  return (
    <SafeAreaProvider>
      <PaperProvider
        theme={theme}
        settings={{ icon: (props) => <MaterialCommunityIcons {...(props as any)} /> }}
      >
        <ThemeProvider value={navigationTheme(theme, dark)}>
        <DbGate>
          <FeedbackProvider>
            <ReminderSync />
            <Stack screenOptions={{ headerBackTitle: 'Vissza' }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            </Stack>
          </FeedbackProvider>
        </DbGate>
        </ThemeProvider>
        <StatusBar style={dark ? 'light' : 'dark'} />
      </PaperProvider>
    </SafeAreaProvider>
  );
}
