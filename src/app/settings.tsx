import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen, ScreenHeading } from '@/components/Screen';
import { type ThemePreference, themePreferences } from '@/db/repositories/settings';
import { useAppearance } from '@/theme/Appearance';
import { radius, spacing } from '@/theme/tokens';

const labels: Record<ThemePreference, string> = { system: 'Follow device', light: 'Light', dark: 'Dark' };

export default function SettingsScreen() {
  const { colors, preference, savePreference } = useAppearance();
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const writeInProgress = useRef(false);

  async function choose(value: ThemePreference) {
    if (writeInProgress.current || value === preference) return;
    writeInProgress.current = true;
    setSaving(true);
    setError(false);
    try {
      await savePreference(value);
    } catch {
      setError(true);
    } finally {
      writeInProgress.current = false;
      setSaving(false);
    }
  }

  return (
    <Screen>
      <Link href="/" dismissTo asChild>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to Today" style={styles.back}>
          <Ionicons name="arrow-back" size={20} color={colors.accent} />
          <Text style={[styles.backText, { color: colors.accent }]}>Today</Text>
        </Pressable>
      </Link>
      <ScreenHeading title="Settings" />
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>Appearance</Text>
        <View accessibilityRole="radiogroup" style={styles.options}>
          {themePreferences.map((value) => {
            const selected = value === preference;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: saving }}
                disabled={saving}
                onPress={() => { void choose(value); }}
                style={[styles.option, { backgroundColor: selected ? colors.tint : colors.surface }]}
              >
                <Text style={[styles.optionText, { color: colors.ink }]}>{labels[value]}</Text>
                <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? colors.accent : colors.muted} />
              </Pressable>
            );
          })}
        </View>
        {error && <Text accessibilityRole="alert" style={{ color: colors.danger }}>Couldn’t save appearance. Try again.</Text>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'flex-start' },
  backText: { fontSize: 15, fontWeight: '700' },
  card: { padding: spacing.md, gap: spacing.sm, borderRadius: radius.card, borderWidth: 1 },
  title: { fontSize: 17, fontWeight: '800' },
  options: { gap: spacing.xs },
  option: { minHeight: 48, padding: spacing.sm, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, borderRadius: radius.control },
  optionText: { flex: 1, fontSize: 15, fontWeight: '600' },
});
