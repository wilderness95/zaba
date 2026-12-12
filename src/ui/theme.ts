import { DarkTheme as NavDark, DefaultTheme as NavLight, type Theme as NavTheme } from 'expo-router';
import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

export const lightTheme: MD3Theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#2E7D32',
    onPrimary: '#FFFFFF',
    primaryContainer: '#C8E6C9',
    onPrimaryContainer: '#0B3D0F',
    secondary: '#E65100',
    secondaryContainer: '#FFE0B2',
    onSecondaryContainer: '#4A1A00',
  },
};

export const darkTheme: MD3Theme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#81C784',
    onPrimary: '#0B3D0F',
    primaryContainer: '#1E4D22',
    onPrimaryContainer: '#C8E6C9',
    secondary: '#FFB74D',
    secondaryContainer: '#5C2E00',
    onSecondaryContainer: '#FFE0B2',
  },
};

/** @deprecated use useTheme(); kept for places outside React. */
export const theme = lightTheme;

/** Navigation (headers, tab bar, screen background) colors matching the Paper theme. */
export function navigationTheme(paper: MD3Theme, dark: boolean): NavTheme {
  const base = dark ? NavDark : NavLight;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: paper.colors.primary,
      background: paper.colors.background,
      card: paper.colors.surface,
      text: paper.colors.onSurface,
      border: paper.colors.outlineVariant,
      notification: paper.colors.error,
    },
  };
}
