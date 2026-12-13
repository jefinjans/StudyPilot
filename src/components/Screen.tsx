import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppearance } from '@/theme/Appearance';
import { spacing } from '@/theme/tokens';

export function Screen({ children }: PropsWithChildren) {
  const { colors } = useAppearance();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll} contentInsetAdjustmentBehavior="never">
        <View style={styles.column}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function ScreenHeading({ title, description }: { title: string; description?: string }) {
  const { colors } = useAppearance();
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>{title}</Text>
      {description && <Text style={[styles.description, { color: colors.muted }]}>{description}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: spacing.lg, paddingBottom: 48, alignItems: 'center' },
  column: { width: '100%', maxWidth: 680, gap: spacing.lg },
  heading: { gap: spacing.xs },
  title: { fontSize: 34, fontWeight: '800', letterSpacing: -1.1 },
  description: { fontSize: 15, lineHeight: 22 },
});
