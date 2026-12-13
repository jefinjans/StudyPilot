import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';

import { useAppearance } from '@/theme/Appearance';

type Icon = ComponentProps<typeof Ionicons>['name'];

const tabs = [
  { name: 'index', title: 'Today', icon: 'sunny-outline', activeIcon: 'sunny' },
  { name: 'subjects', title: 'Subjects', icon: 'book-outline', activeIcon: 'book' },
  { name: 'plan', title: 'Plan', icon: 'calendar-outline', activeIcon: 'calendar' },
  { name: 'focus', title: 'Focus', icon: 'timer-outline', activeIcon: 'timer' },
  { name: 'progress', title: 'Progress', icon: 'bar-chart-outline', activeIcon: 'bar-chart' },
] satisfies { name: string; title: string; icon: Icon; activeIcon: Icon }[];

export default function TabLayout() {
  const { colors } = useAppearance();

  return (
    <Tabs screenOptions={{
      headerShown: false,
      sceneStyle: { backgroundColor: colors.background },
      tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line },
      tabBarActiveTintColor: colors.accent,
      tabBarInactiveTintColor: colors.muted,
      tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
    }}>
      {tabs.map(({ name, title, icon, activeIcon }) => (
        <Tabs.Screen key={name} name={name} options={{
          title,
          tabBarIcon: ({ size, focused }) => (
            <Ionicons color={focused ? colors.accent : colors.muted} size={size} name={focused ? activeIcon : icon} />
          ),
        }} />
      ))}
    </Tabs>
  );
}
