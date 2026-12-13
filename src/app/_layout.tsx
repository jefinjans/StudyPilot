import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { Suspense } from 'react';
import { useColorScheme } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { migrateDatabase } from '@/db/migrate';
import { AppearanceProvider, useAppearance } from '@/theme/Appearance';
import { dark, light } from '@/theme/tokens';

function AppRoutes() {
  const { colors, isDark } = useAppearance();
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
    </>
  );
}

export default function RootLayout() {
  const colors = useColorScheme() === 'dark' ? dark : light;
  return (
    <Suspense fallback={<StatusView title="Opening StudyPilot…" colors={colors} />}>
      <SQLiteProvider databaseName="studypilot.db" onInit={migrateDatabase} useSuspense>
        <AppearanceProvider>
          <AppRoutes />
        </AppearanceProvider>
      </SQLiteProvider>
    </Suspense>
  );
}

export function ErrorBoundary({ error }: { error: Error }) {
  const colors = useColorScheme() === 'dark' ? dark : light;
  return <StatusView title="Couldn’t open StudyPilot" detail={error.message} colors={colors} />;
}
