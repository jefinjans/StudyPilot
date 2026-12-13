import type { SQLiteDatabase } from 'expo-sqlite';

export const themePreferences = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof themePreferences)[number];

type SettingsDatabase = Pick<SQLiteDatabase, 'getFirstAsync' | 'runAsync'>;

export async function getThemePreference(db: SettingsDatabase): Promise<ThemePreference> {
  const settings = await db.getFirstAsync<{ theme: ThemePreference }>(
    'SELECT theme FROM settings WHERE id = 1',
  );
  if (!settings) throw new Error('StudyPilot settings could not be found.');
  return settings.theme;
}

export async function setThemePreference(db: SettingsDatabase, theme: ThemePreference) {
  const result = await db.runAsync('UPDATE settings SET theme = ? WHERE id = 1', theme);
  if (result.changes !== 1) throw new Error('StudyPilot could not save this setting.');
}
