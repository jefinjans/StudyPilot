import type { PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

import { useAppearance } from '@/theme/Appearance';
import { radius, spacing } from '@/theme/tokens';

export function Card({ children }: PropsWithChildren) {
  const { colors } = useAppearance();
  return <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>{children}</View>;
}

export function Title({ children }: PropsWithChildren) {
  const { colors } = useAppearance();
  return <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>{children}</Text>;
}

export function Muted({ children }: PropsWithChildren) {
  const { colors } = useAppearance();
  return <Text style={[styles.copy, { color: colors.muted }]}>{children}</Text>;
}

export function Row({ children }: PropsWithChildren) {
  return <View style={styles.row}>{children}</View>;
}

export function Action({ label, onPress, disabled, variant = 'secondary', selected }: {
  label: string; onPress: () => void; disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger'; selected?: boolean;
}) {
  const { colors } = useAppearance();
  const primary = variant === 'primary';
  const ink = primary ? colors.onHero : variant === 'danger' ? colors.danger : colors.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.action,
        { opacity: disabled ? 0.45 : pressed ? 0.72 : 1, backgroundColor: primary ? colors.hero : colors.tint,
          borderColor: selected ? colors.accent : 'transparent' },
      ]}
    >
      <Text style={[styles.actionText, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const { colors } = useAppearance();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.ink }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...props}
        style={[styles.input, { color: colors.ink, backgroundColor: colors.background, borderColor: colors.line }]}
      />
    </View>
  );
}

export function Choices<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { label: string; value: T }[]; onChange: (next: T) => void;
}) {
  const { colors } = useAppearance();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.ink }]}>{label}</Text>
      <Row>
        {options.map((option) => (
          <Action key={option.value} label={option.label} selected={value === option.value} onPress={() => onChange(option.value)} />
        ))}
      </Row>
    </View>
  );
}

export function Notice({ message }: { message?: string | null }) {
  const { colors } = useAppearance();
  return message ? <Text accessibilityRole="alert" style={[styles.copy, { color: colors.danger }]}>{message}</Text> : null;
}

export function DataStatus({ error, retry }: { error: string | null; retry: () => void }) {
  const { colors } = useAppearance();
  return error ? <Card><Notice message={error} /><Action label="Try again" onPress={retry} /></Card>
    : <ActivityIndicator accessibilityLabel="Loading study data" color={colors.accent} />;
}

export const controlStyles = StyleSheet.create({
  group: { gap: spacing.sm },
  fill: { flex: 1, minWidth: 0 },
  dot: { width: 12, height: 12, borderRadius: 6 },
});

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  title: { fontSize: 17, fontWeight: '800' },
  copy: { fontSize: 14, lineHeight: 21 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  action: { minHeight: 46, paddingHorizontal: 12, paddingVertical: 9, justifyContent: 'center', borderRadius: radius.control, borderWidth: 1 },
  actionText: { fontSize: 14, fontWeight: '700' },
  field: { gap: spacing.xs },
  label: { fontSize: 14, fontWeight: '700' },
  input: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderRadius: radius.control, fontSize: 16 },
});
