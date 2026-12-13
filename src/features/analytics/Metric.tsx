import { StyleSheet, Text, View } from 'react-native';

import { Muted } from '@/components/Controls';
import { useAppearance } from '@/theme/Appearance';
import { radius, spacing } from '@/theme/tokens';

export function Metric({ title, value }: { title: string; value: string }) {
  const { colors } = useAppearance();
  return (
    <View style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <Text style={[styles.value, { color: colors.ink }]}>{value}</Text>
      <Muted>{title}</Muted>
    </View>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const { colors } = useAppearance();
  return (
    <View
      accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: percent }}
      style={[styles.track, { backgroundColor: colors.tint }]}
    >
      <View style={[styles.fill, { backgroundColor: colors.accent, width: `${percent}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flexGrow: 1, flexBasis: 130, padding: spacing.md, borderWidth: 1, borderRadius: radius.card, gap: 3 },
  value: { fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 8, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 8 },
});
