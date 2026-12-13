import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Action, Card, DataStatus, Muted, Notice, Row, Title } from '@/components/Controls';
import { Screen, ScreenHeading } from '@/components/Screen';
import { setTaskCompletion } from '@/db/repositories/coursework';
import { completeBlock, openMissed, plannedMinutesRemaining, readPlanner } from '@/db/repositories/planner';
import { addDays, dayKey, dayLabel, minutesLabel } from '@/domain/calendar';
import { currentStreak, focusLabel, ratioPercent } from '@/domain/progress';
import { Metric, ProgressBar } from '@/features/analytics/Metric';
import { TaskCard } from '@/features/coursework/TaskCard';
import { BlockCard } from '@/features/planner/BlockCard';
import { useClock } from '@/hooks/useClock';
import { errorMessage, useLocalData } from '@/hooks/useLocalData';
import { useAppearance } from '@/theme/Appearance';
import { radius, spacing } from '@/theme/tokens';

export default function TodayScreen() {
  const { colors } = useAppearance();
  const router = useRouter();
  const today = dayKey(new Date(useClock()));
  const { data, loadError, reload, mutate, saving } = useLocalData(readPlanner);
  const [fault, setFault] = useState<string | null>(null);
  const [showPending, setShowPending] = useState(false);

  function act(work: () => Promise<unknown>) {
    setFault(null);
    void work().catch(error => setFault(errorMessage(error)));
  }

  const activeSubjects = data?.subjects.filter(subject => subject.archived_at === null) ?? [];
  const subjectNames = new Map(data?.subjects.map(subject => [subject.id, subject.name]));
  const activeIds = new Set(activeSubjects.map(subject => subject.id));
  const tasks = data?.tasks.filter(task => activeIds.has(task.subject_id)) ?? [];
  const pending = tasks.filter(task => task.completed_at === null);
  const overdue = pending.filter(task => task.due_date !== null && task.due_date < today);
  const exams = data?.exams.filter(exam => activeIds.has(exam.subject_id) && exam.exam_date >= today) ?? [];
  const blocks = data?.blocks.filter(block => block.study_date === today && block.status !== 'missed') ?? [];
  const planned = blocks.filter(block => block.status === 'planned');
  const replanned = new Set(data?.blocks.filter(block => block.status === 'planned' && block.study_date >= today).map(block => block.task_id));
  const missed = data ? openMissed(data, today).filter(block => !replanned.has(block.task_id)).length : 0;
  const topics = data?.topics.filter(topic => activeIds.has(topic.subject_id)) ?? [];
  const finishedTopics = topics.filter(topic => topic.completed_at !== null).length;
  const todayFocus = data?.studyByDay.find(item => item.study_date === today)?.seconds ?? 0;
  const allFocus = data?.studyByDay.reduce((sum, item) => sum + item.seconds, 0) ?? 0;
  const dueSoon = pending.filter(task => task.due_date && task.due_date >= today && task.due_date <= addDays(today, 6));

  return (
    <Screen>
      <View style={styles.toolbar}>
        <View style={styles.brand}>
          <View style={[styles.brandIcon, { backgroundColor: colors.tint }]}>
            <Ionicons name="compass-outline" size={22} color={colors.accent} />
          </View>
          <Text style={[styles.brandName, { color: colors.ink }]}>StudyPilot</Text>
        </View>
        <Link href="/settings" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Open settings" style={StyleSheet.flatten([
            styles.button, { borderColor: colors.line, backgroundColor: colors.surface },
          ])}>
            <Ionicons name="settings-outline" size={21} color={colors.ink} />
          </Pressable>
        </Link>
      </View>
      <ScreenHeading title="Today" description={dayLabel(today, { weekday: 'long', month: 'long', day: 'numeric' })} />
      {!data ? <DataStatus error={loadError} retry={() => { void reload(); }} /> : <>
        <Notice message={fault ?? loadError} />
        <View style={[styles.hero, { backgroundColor: colors.hero }]}>
          <Ionicons name="sunny-outline" size={28} color={colors.onHeroMuted} />
          <Text accessibilityRole="header" style={[styles.heroTitle, { color: colors.onHero }]}>Today’s schedule</Text>
          <Text style={[styles.heroDescription, { color: colors.onHeroMuted }]}>
            {planned.length ? `${minutesLabel(planned.reduce((sum, block) => sum + plannedMinutesRemaining(data, block), 0))} planned across ${planned.length} ${planned.length === 1 ? 'block' : 'blocks'}`
              : blocks.length ? 'All saved blocks for today are complete.' : 'No blocks scheduled for today.'}
          </Text>
          <Row>
            <Action label={activeSubjects.length ? 'Open planner' : 'Set up subjects'} onPress={() => router.navigate(activeSubjects.length ? '/plan' : '/subjects')} />
            {activeSubjects.length > 0 && <Action label="Start focus" onPress={() => router.navigate('/focus')} />}
          </Row>
        </View>
        {blocks.map(block => {
          const task = data.tasks.find(item => item.id === block.task_id);
          return <BlockCard key={block.id} block={block} task={task} today={today} subject={task ? subjectNames.get(task.subject_id) : undefined}
            busy={saving} onComplete={() => act(() => mutate(db => completeBlock(db, block.id)))} />;
        })}
        {missed > 0 && <Card>
          <Title>{missed} missed {missed === 1 ? 'block' : 'blocks'} to review</Title>
          <Action label="Review missed work" onPress={() => router.navigate('/plan')} />
        </Card>}
        <Row>
          <Metric title="Focused today" value={focusLabel(todayFocus)} />
          <Metric title="Total focused time" value={focusLabel(allFocus)} />
          <Metric title="Pending tasks" value={String(pending.length)} />
          <Metric title="Completed tasks" value={String(tasks.length - pending.length)} />
          <Metric title="Study streak" value={`${currentStreak(data.studyByDay, today)} days`} />
        </Row>
        <Card>
          <Title>Overall topic progress</Title>
          <Muted>{finishedTopics} of {topics.length} topics complete</Muted>
          <ProgressBar label="Overall topic progress" percent={ratioPercent(finishedTopics, topics.length)} />
          <Action label="See progress" onPress={() => router.navigate('/progress')} />
        </Card>
        {overdue.length > 0 && <Title>Overdue tasks</Title>}
        {overdue.map(task => <TaskCard key={task.id} task={task} today={today} subject={subjectNames.get(task.subject_id)} busy={saving}
          onToggle={() => act(() => mutate(db => setTaskCompletion(db, task.id, true)))} />)}
        <Card>
          <Title>Upcoming exams</Title>
          {exams.length ? exams.slice(0, 5).map(exam => <Muted key={exam.id}>{exam.title} · {subjectNames.get(exam.subject_id)} · {dayLabel(exam.exam_date)}</Muted>)
            : <Muted>No exams scheduled.</Muted>}
        </Card>
        <Card>
          <Title>Upcoming tasks</Title>
          <Muted>{dueSoon.length} due in the next 7 days</Muted>
          {pending.length > overdue.length && <Action label={showPending ? 'Hide pending tasks' : 'Show pending tasks'} onPress={() => setShowPending(!showPending)} />}
        </Card>
        {showPending && pending.filter(task => !task.due_date || task.due_date >= today).map(task =>
          <TaskCard key={task.id} task={task} today={today} subject={subjectNames.get(task.subject_id)} busy={saving}
            onToggle={() => act(() => mutate(db => setTaskCompletion(db, task.id, true)))} />)}
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
  brandName: { flexShrink: 1, fontSize: 17, fontWeight: '800' },
  button: { width: 48, height: 48, borderWidth: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control },
  hero: { gap: spacing.sm, borderRadius: radius.card, padding: spacing.lg },
  heroTitle: { fontSize: 23, fontWeight: '800', letterSpacing: -0.35 },
  heroDescription: { fontSize: 15, lineHeight: 22 },
});
