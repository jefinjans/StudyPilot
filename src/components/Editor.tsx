import { type PropsWithChildren, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Action, Notice, Row, Title } from '@/components/Controls';
import { errorMessage } from '@/hooks/useLocalData';
import { useAppearance } from '@/theme/Appearance';
import { spacing } from '@/theme/tokens';

export function Editor({ title, onClose, onSave, children }: PropsWithChildren<{
  title: string; onClose: () => void; onSave: () => Promise<unknown>;
}>) {
  const { colors } = useAppearance();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave();
      onClose();
    } catch (failure) {
      setError(errorMessage(failure));
      setSaving(false);
    }
  }

  return (
    <Modal animationType="slide" onRequestClose={() => { if (!saving) onClose(); }}>
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
            <View style={styles.form}>
              <Title>{title}</Title>
              {children}
              <Notice message={error} />
              <Row>
                <Action variant="primary" label={saving ? 'Saving…' : 'Save'} disabled={saving} onPress={() => { void submit(); }} />
                <Action label="Cancel" disabled={saving} onPress={onClose} />
              </Row>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { alignItems: 'center', padding: spacing.lg },
  form: { width: '100%', maxWidth: 650, gap: spacing.md },
});
