import { useState } from 'react';

import { Action, Card, DataStatus, Field, Muted, Notice, Row, Title } from '@/components/Controls';
import { Editor } from '@/components/Editor';
import { Screen, ScreenHeading } from '@/components/Screen';
import {
  type Block, type PlannerData, applyPlan, availableMinutes, completeBlock, moveBlock, openMissed,
  plannedMinutesRemaining, previewPlan, readPlanner, removeOverride, saveOverride, saveWeeklyAvailability, usedMinutes,
} from '@/db/repositories/planner';
import { dayKey, dayLabel, daysFrom, minutesLabel } from '@/domain/calendar';
import type { StudyPlan } from '@/domain/planner';
import { useClock } from '@/hooks/useClock';
import { errorMessage, useLocalData } from '@/hooks/useLocalData';

import { BlockCard } from './BlockCard';

const weekdayLabels = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
type EditorProps = { close: () => void };
type ActiveEditor = 'weekly' | 'override' | Block;

function WeeklyEditor({ data, close, save }: EditorProps & { data: PlannerData; save: (values: string[]) => Promise<unknown> }) {
  const [values, setValues] = useState(weekdayLabels.map((_, index) =>
    String(data.weekdays.find(item => item.weekday === index)?.available_minutes ?? 0)));
  return (
    <Editor title="Weekly study time" onClose={close} onSave={() => save(values)}>
      <Muted>Enter 0 for a day off. A date override takes precedence over this weekly budget.</Muted>
      {weekdayOrder.map(index => <Field key={index} label={`${weekdayLabels[index]} (minutes)`} value={values[index]}
        onChangeText={value => setValues(previous => previous.map((item, at) => at === index ? value : item))}
        keyboardType="number-pad" maxLength={4} />)}
    </Editor>
  );
}

function DateEditor({ mode, today, close, save }: EditorProps & {
  mode: 'override' | 'move'; today: string; save: (day: string, minutes: string) => Promise<unknown>;
}) {
  const [date, setDate] = useState(today);
  const [minutes, setMinutes] = useState('60');
  return (
    <Editor title={mode === 'move' ? 'Move study block' : 'Date override'} onClose={close} onSave={() => save(date.trim(), minutes)}>
      <Field label="Study date (YYYY-MM-DD)" value={date} onChangeText={setDate} maxLength={10} />
      {mode === 'override' && <Field label="Available minutes" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" maxLength={4} />}
      {mode === 'move' && <Muted>The destination needs enough free time. Check the task deadline before moving.</Muted>}
    </Editor>
  );
}

export function PlanScreen() {
  const today = dayKey(new Date(useClock()));
  const { data, loadError, reload, mutate, saving } = useLocalData(readPlanner);
  const [range, setRange] = useState(7);
  const [preview, setPreview] = useState<{ today: string; days: string[]; plan: StudyPlan } | null>(null);
  const [editor, setEditor] = useState<ActiveEditor | null>(null);
  const [showMissed, setShowMissed] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  const days = daysFrom(today, range);

  async function commit(work: () => Promise<unknown>, message: string) {
    setFault(null);
    await work();
    setPreview(null);
    setFeedback(message);
  }

  function act(work: () => Promise<unknown>, message: string) {
    void commit(work, message).catch(error => setFault(errorMessage(error)));
  }

  if (!data) return <Screen><ScreenHeading title="Plan" /><DataStatus error={loadError} retry={() => { void reload(); }} /></Screen>;
  const allMissed = openMissed(data, today).slice().reverse();
  const futureTasks = new Set(data.blocks.filter(block => block.status === 'planned' && block.study_date >= today).map(block => block.task_id));
  const unresolved = allMissed.filter(block => !futureTasks.has(block.task_id)).length;
  const visiblePreview = preview?.today === today ? preview : null;
  const close = () => setEditor(null);
  function renderBlock(block: Block) {
    const task = data?.tasks.find(item => item.id === block.task_id);
    return <BlockCard key={block.id} block={block} today={today} task={task} busy={saving} moved={futureTasks.has(block.task_id)}
      subject={data?.subjects.find(item => item.id === task?.subject_id)?.name}
      onMove={() => setEditor(block)}
      onComplete={() => act(() => mutate(db => completeBlock(db, block.id)), 'Block completed.')} />;
  }

  return (
    <Screen>
      <ScreenHeading title="Plan" description="Fit study blocks around the time you actually have." />
      <Notice message={fault ?? loadError} />
      {!!feedback && <Muted>{feedback}</Muted>}
      <Card>
        <Title>Availability</Title>
        <Muted>{data.weekdays.length > 0 || data.overrides.length > 0 ? 'Edit your weekly budget or set a different budget for a specific date.' : 'Set your available minutes to start planning.'}</Muted>
        <Row>
          <Action label="Weekly budget" onPress={() => setEditor('weekly')} />
          <Action label="Date override" onPress={() => setEditor('override')} />
        </Row>
        {data.overrides.filter(item => item.study_date >= today).map(item => (
          <Row key={item.study_date}><Muted>{dayLabel(item.study_date)} · {minutesLabel(item.available_minutes)}</Muted>
            <Action label="Remove override" disabled={saving} onPress={() => act(() => mutate(db => removeOverride(db, item.study_date)), 'Date override removed.')} /></Row>
        ))}
      </Card>
      {allMissed.length > 0 && <Card>
        <Title>{unresolved ? `${unresolved} missed ${unresolved === 1 ? 'block' : 'blocks'} to review` : 'Missed block history'}</Title>
        <Muted>A revised plan can place unfinished work into your remaining time.</Muted>
        <Action label={showMissed ? 'Hide missed blocks' : 'Show missed blocks'} onPress={() => setShowMissed(!showMissed)} />
      </Card>}
      {showMissed && allMissed.map(renderBlock)}
      <Row>
        <Action label="Today" selected={range === 1} onPress={() => { setRange(1); setPreview(null); }} />
        <Action label="Next 7 days" selected={range === 7} onPress={() => { setRange(7); setPreview(null); }} />
        <Action variant="primary" label={unresolved ? 'Preview revision' : 'Generate preview'} disabled={saving} onPress={() => {
          setFault(null); setFeedback(null); setPreview({ days, today, plan: previewPlan(data, days, today) });
        }} />
      </Row>
      {visiblePreview && (
        <Card>
          <Title>Proposed schedule</Title>
          {visiblePreview.plan.blocks.length === 0 && <Muted>No study blocks fit this window. Add availability or review your open tasks.</Muted>}
          {visiblePreview.days.map(day => {
            const blocks = visiblePreview.plan.blocks.filter(block => block.day === day);
            return blocks.length > 0 && <Muted key={day}>{dayLabel(day)}{'\n'}{blocks.map(block => `${block.title} · ${minutesLabel(block.minutes)}`).join('\n')}</Muted>;
          })}
          {visiblePreview.plan.unallocated.length > 0 && <>
            <Title>Unallocated work</Title>
            {visiblePreview.plan.unallocated.map(item => <Muted key={item.taskId}>{item.title} · {minutesLabel(item.minutes)} · {item.reason === 'deadline' ? 'Deadline at risk' : 'Window full'}</Muted>)}
          </>}
          <Muted>Applying replaces adjustable blocks in this window. Completed, missed, and in-progress blocks are kept.</Muted>
          <Row>
            <Action label="Apply preview" variant="primary" disabled={saving} onPress={() => act(
              () => mutate(db => applyPlan(db, visiblePreview.days, visiblePreview.today, visiblePreview.plan)), 'Schedule saved.',
            )} />
            <Action label="Discard" onPress={() => setPreview(null)} />
          </Row>
        </Card>
      )}
      {days.map(day => {
        const blocks = data.blocks.filter(block => block.study_date === day && block.status !== 'missed');
        const reserved = blocks.filter(block => block.status === 'planned').reduce((sum, block) => sum + plannedMinutesRemaining(data, block), 0);
        const used = usedMinutes(data, day);
        const budget = availableMinutes(data, day);
        return <Card key={day}>
          <Title>{day === today ? 'Today' : dayLabel(day)}</Title>
          <Muted>{minutesLabel(reserved)} planned · {minutesLabel(used)} used · {minutesLabel(budget)} available</Muted>
          {reserved + used > budget && <Notice message="This day exceeds its budget. Move a block or generate a revised plan." />}
          {blocks.length ? blocks.map(renderBlock) : <Muted>No saved blocks.</Muted>}
        </Card>;
      })}
      {editor === 'weekly' && <WeeklyEditor data={data} close={close} save={values =>
        commit(() => mutate(db => saveWeeklyAvailability(db, values)), 'Weekly budget saved.')} />}
      {editor === 'override' && <DateEditor mode="override" close={close} today={today} save={(day, minutes) =>
        commit(() => mutate(db => saveOverride(db, day, minutes)), 'Date override saved.')} />}
      {editor && typeof editor === 'object' && <DateEditor mode="move" close={close} today={today} save={date =>
        commit(() => mutate(db => moveBlock(db, editor.id, date)), 'Study block moved.')} />}
    </Screen>
  );
}
