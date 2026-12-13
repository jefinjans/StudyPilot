import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { type light, radius, spacing } from '@/theme/tokens';

type Props = { title: string; detail?: string; colors: typeof light; onRetry?: () => void };

export function StatusView({ title, detail, colors, onRetry }: Props) {
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {!onRetry && !detail && <ActivityIndicator color={colors.accent} />}
      <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>{title}</Text>
      {detail && <Text selectable style={{ color: colors.muted, textAlign: 'center' }}>{detail}</Text>}
      {onRetry && (
        <Pressable accessibilityRole="button" onPress={onRetry} style={[styles.retry, { backgroundColor: colors.tint }]}>
          <Text style={{ color: colors.accent, fontWeight: '700' }}>Try again</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, gap: spacing.md },
  title: { fontSize: 18, fontWeight: '600', textAlign: 'center' },
  retry: { borderRadius: radius.control, padding: spacing.md, minHeight: 48 },
});
