import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { Button, useTheme } from 'react-native-paper';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color, size }: { color: ColorValue; size: number }) => (
    <MaterialCommunityIcons name={icon} color={color as string} size={size} />
  ),
});

export default function TabsLayout() {
  const theme = useTheme();
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: theme.colors.primary }}>
      <Tabs.Screen name="index" options={tab('Ma', 'silverware-fork-knife')} />
      <Tabs.Screen
        name="plan"
        options={{
          ...tab('Terv', 'calendar-week'),
          headerRight: () => (
            <Button icon="book-open-page-variant-outline" onPress={() => router.push('/recipes')} style={{ marginRight: 8 }}>
              Receptek
            </Button>
          ),
        }}
      />
      <Tabs.Screen name="shopping" options={tab('Bevásárlás', 'cart-outline')} />
      <Tabs.Screen name="pantry" options={tab('Készlet', 'fridge-outline')} />
      <Tabs.Screen name="settings" options={tab('Beállítások', 'cog-outline')} />
    </Tabs>
  );
}
