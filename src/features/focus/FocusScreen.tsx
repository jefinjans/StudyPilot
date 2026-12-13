import { useIsFocused } from 'expo-router/react-navigation';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Action, Card, Choices, DataStatus, Field, Muted, Notice, Row, Title } from '@/components/Controls';
import { Editor } from '@/components/Editor';
import { Screen, ScreenHeading } from '@/components/Screen';
import { changeTimer, finishSession, readFocus, saveDurations, startSession } from '@/db/repositories/focus';
import { dayKey, dayLabel, minutesLabel } from '@/domain/calendar';
import { type TimerMode, focusedMilliseconds, timerDisplay, timerLabel } from '@/domain/timer';
import { useClock } from '@/hooks/useClock';
import { errorMessage, useLocalData } from '@/hooks/useLocalData';
import { useAppearance } from '@/theme/Appearance';

function DurationsEditor({ initial, close, save }: {
  initial: { focus_minutes: number; break_minutes: number }; close: () => void; save: (focus: string, rest: string) => Promise<unknown>;
}) {
  const [focus, setFocus] = useState(String(initial.focus_minutes));
  const [rest, setRest] = useState(String(initial.break_minutes));
  return (
    <Editor title="Pomodoro lengths" onClose={close} onSave={() => save(focus, rest)}>
      <Field label="Focus minutes" value={focus} onChangeText={setFocus} keyboardType="number-pad" maxLength={3} />
      <Field label="Break minutes" value={rest} onChangeText={setRest} keyboardType="number-pad" maxLength={2} />
    </Editor>
  );
}

export function FocusScreen() {
  const { colors } = useAppearance();
  const { data, loadError, reload, mutate, saving } = useLocalData(readFocus);
  const { block } = useLocalSearchParams<{ block?: string }>();
  const router = useRouter();
  const visible = useIsFocused();
  const now = useClock(data?.timer ? 250 : 30_000, visible);
  const today = dayKey(new Date(now));
  const [chosenSubject, setSubject] = useState(0);
  const [chosenTask, setTask] = useState(0);
  const [mode, setMode] = useState<TimerMode>('pomodoro');
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [fault, setFault] = useState<string | null>(null);

  function act(work: () => Promise<unknown>) {
    setFault(null);
    setFeedback(null);
    void work().catch(error => setFault(errorMessage(error)));
  }

  if (!data) return <Screen><ScreenHeading title="Focus" /><DataStatus error={loadError} retry={() => { void reload(); }} /></Screen>;
  const timer = data.timer;
  const display = timer ? timerDisplay(timer, now) : null;
  const subjects = data.subjects.filter(item => item.archived_at === null);
  const linkedBlock = block ? data.blocks.find(item => String(item.id) === block && item.study_date === today) : undefined;
  const linkedTask = linkedBlock ? data.tasks.find(item => item.id === linkedBlock.task_id && item.completed_at === null) : undefined;
  const subject = linkedTask?.subject_id ?? (subjects.find(item => item.id === chosenSubject)?.id ?? subjects[0]?.id ?? 0);
  const tasks = data.tasks.filter(item => item.subject_id === subject && item.completed_at === null);
  const task = linkedTask?.id ?? (tasks.some(item => item.id === chosenTask) ? chosenTask : 0);
  const clearBlock = () => router.setParams({ block: '' });

  return (
    <Screen>
      <ScreenHeading title="Focus" description="Record study time and take structured breaks." />
      <Notice message={fault ?? loadError} />
      {!!feedback && <Muted>{feedback}</Muted>}
      {timer && display ? (
        <Card>
          <Title>{timer.mode === 'manual' ? 'Manual session' : display.phase === 'break' ? 'Break' : 'Pomodoro focus'}</Title>
          <Muted>{data.subjects.find(item => item.id === timer.subject_id)?.name}{timer.task_id ? ` · ${data.tasks.find(item => item.id === timer.task_id)?.title ?? 'Linked task'}` : ''}</Muted>
          <Text style={[styles.timer, { color: colors.accent }]}>{timerLabel(display.seconds)}</Text>
          <Muted>{display.running ? (display.phase === 'break' ? 'Break time' : 'Focusing') : 'Paused or ready'} · {timerLabel(Math.floor(focusedMilliseconds(timer, now) / 1000))} focused</Muted>
          <Row>
            <Action label={display.running ? 'Pause' : 'Resume'} disabled={saving} onPress={() =>
              act(() => mutate(db => changeTimer(db, display.running ? 'pause' : 'resume')))} />
            {display.phase === 'break' && <Action label="Skip break" disabled={saving} onPress={() => act(() => mutate(db => changeTimer(db, 'skip')))} />}
            <Action label="Stop and save" variant="primary" disabled={saving} onPress={() => act(async () => {
              const seconds = await mutate(db => finishSession(db));
              setFeedback(seconds ? `Saved ${timerLabel(seconds)} of focus time.` : 'Session stopped before any focus time was recorded.');
              clearBlock();
            })} />
          </Row>
        </Card>
      ) : (
        <Card>
          <Choices<TimerMode> label="Mode" value={mode} options={[{ label: 'Pomodoro', value: 'pomodoro' }, { label: 'Manual', value: 'manual' }]} onChange={setMode} />
          {linkedTask ? <Row><Muted>Planned block · {linkedTask.title}</Muted><Action label="Unlink block" onPress={clearBlock} /></Row>
            : subjects.length ? <>
              {block ? <Notice message="That block is no longer available. You can start a regular session." /> : null}
              <Choices label="Subject" value={subject} onChange={value => { setTask(0); setSubject(value); }}
                options={subjects.map(item => ({ label: item.name, value: item.id }))} />
              {tasks.length > 0 && <Choices label="Link a task" value={task} onChange={setTask}
                options={[{ label: 'No task', value: 0 }, ...tasks.map(item => ({ label: item.title, value: item.id }))]} />}
            </> : <Muted>Add an active subject from the Subjects tab to start a session.</Muted>}
          {mode === 'pomodoro' && <Row><Muted>{data.durations.focus_minutes} min focus · {data.durations.break_minutes} min break</Muted>
            <Action label="Edit lengths" onPress={() => setEditing(true)} /></Row>}
          <Action label="Start session" variant="primary" disabled={!subject || saving} onPress={() => act(async () => {
            await mutate(db => startSession(db, { subject, task: task || null, block: linkedTask ? linkedBlock?.id ?? null : null, mode }));
          })} />
        </Card>
      )}
      <Title>Recent sessions</Title>
      {!data.history.length && <Card><Muted>Saved sessions will appear here.</Muted></Card>}
      {data.history.map(session => <Card key={session.id}>
        <Title>{session.subject_name}</Title>
        <Muted>{dayLabel(session.study_date)} · {session.mode === 'pomodoro' ? 'Pomodoro' : 'Manual'} · {session.focused_seconds < 60 ? `${session.focused_seconds}s` : minutesLabel(session.focused_seconds / 60)}</Muted>
        {!!session.task_title && <Muted>{session.task_title}</Muted>}
      </Card>)}
      {editing && <DurationsEditor initial={data.durations} close={() => setEditing(false)} save={(focus, rest) => mutate(db => saveDurations(db, focus, rest))} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  timer: { fontSize: 56, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -2 },
});
