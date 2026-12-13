import { useSQLiteContext } from 'expo-sqlite';
import { createContext, type PropsWithChildren, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';

import { StatusView } from '@/components/StatusView';
import { getThemePreference, setThemePreference, type ThemePreference } from '@/db/repositories/settings';

import { runLocally } from '@/db/operationQueue';

import { dark, light } from './tokens';

type AppearanceValue = {
  colors: typeof light;
  isDark: boolean;
  preference: ThemePreference;
  savePreference: (value: ThemePreference) => Promise<void>;
};

const AppearanceContext = createContext<AppearanceValue | null>(null);

export function AppearanceProvider({ children }: PropsWithChildren) {
  const database = useSQLiteContext();
  const systemScheme = useColorScheme();
  const [preference, setPreference] = useState<ThemePreference | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const isDark = preference === 'dark' || ((preference === 'system' || !preference) && systemScheme === 'dark');
  const colors = isDark ? dark : light;

  useEffect(() => {
    let active = true;
    getThemePreference(database).then(
      (saved) => { if (active) setPreference(saved); },
      () => { if (active) setLoadFailed(true); },
    );
    return () => { active = false; };
  }, [database, attempt]);

  if (loadFailed) {
    return <StatusView title="Couldn’t load appearance" colors={colors} onRetry={() => {
      setLoadFailed(false);
      setAttempt((current) => current + 1);
    }} />;
  }

  if (!preference) return <StatusView title="Loading preferences…" colors={colors} />;

  async function savePreference(value: ThemePreference) {
    await runLocally(database, () => setThemePreference(database, value));
    setPreference(value);
  }

  return (
    <AppearanceContext.Provider value={{ colors, isDark, preference, savePreference }}>
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance() {
  const appearance = useContext(AppearanceContext);
  if (!appearance) throw new Error('AppearanceProvider is missing.');
  return appearance;
}
