import { useState } from 'react';
import { View } from 'react-native';

import { Action, Card, controlStyles, DataStatus, Muted, Notice, Row, Title } from '@/components/Controls';
import { Screen, ScreenHeading } from '@/components/Screen';
import { readInsights } from '@/db/repositories/insights';
import { dayKey, dayLabel } from '@/domain/calendar';
import { currentStreak, dailyFocus, focusLabel, productivity, ratioPercent } from '@/domain/progress';
import { useClock } from '@/hooks/useClock';
import { useLocalData } from '@/hooks/useLocalData';

import { FocusChart } from './FocusChart';
import { Metric, ProgressBar } from './Metric';

export function ProgressScreen() {
  const today = dayKey(new Date(useClock()));
  const [range, setRange] = useState(7);
  const [showValues, setShowValues] = useState(false);
  const { data, loadError, reload } = useLocalData(readInsights);

  if (!data) return <Screen><ScreenHeading title="Progress" /><DataStatus error={loadError} retry={() => { void reload(); }} /></Screen>;
  const subjects = data.subjects.filter(subject => subject.archived_at === null);
  const active = new Set(subjects.map(subject => subject.id));
  const tasks = data.tasks.filter(task => active.has(task.subject_id));
  const done = tasks.filter(task => task.completed_at !== null).length;
  const rate = ratioPercent(done, tasks.length);
  const days = dailyFocus(data.studyByDay, today, range);
  const rangeTotal = days.reduce((sum, day) => sum + day.seconds, 0);
  const { current, previous } = productivity(data.studyByDay, today);
  const total = data.studyByDay.reduce((sum, day) => sum + day.seconds, 0);

  return (
    <Screen>
      <ScreenHeading title="Progress" description="Review study time, consistent habits, and coursework completion." />
      <Notice message={loadError} />
      <Row>
        <Metric title="Total focused time" value={focusLabel(total)} />
        <Metric title="Current study streak" value={`${currentStreak(data.studyByDay, today)} days`} />
      </Row>
      <Card>
        <Title>Focus over time</Title>
        <Row>
          <Action label="7 days" selected={range === 7} onPress={() => setRange(7)} />
          <Action label="28 days" selected={range === 28} onPress={() => setRange(28)} />
        </Row>
        <Muted>{focusLabel(rangeTotal)} recorded in this period</Muted>
        {rangeTotal > 0 ? <>
          <FocusChart days={days} />
          <Action label={showValues ? 'Hide daily totals' : 'Show daily totals'} onPress={() => setShowValues(!showValues)} />
          {showValues && days.slice().reverse().map(day => <Muted key={day.study_date}>{dayLabel(day.study_date)} · {focusLabel(day.seconds)}</Muted>)}
        </> : <Muted>Start and save a focus session to see your study time here.</Muted>}
      </Card>
      <Card>
        <Title>Weekly productivity</Title>
        <Muted>Last 7 days · {focusLabel(current)}</Muted>
        <Muted>Previous 7 days · {focusLabel(previous)}</Muted>
        {previous > 0 && <Muted>{Math.round((current - previous) / previous * 100)}% change from the previous period</Muted>}
      </Card>
      <Card>
        <Title>Task completion</Title>
        <Muted>{done} of {tasks.length} tasks complete across active subjects</Muted>
        <ProgressBar label="Task completion" percent={rate} />
      </Card>
      <Title>By subject</Title>
      {data.subjects.length === 0 && <Card><Muted>Add a subject to start tracking its progress.</Muted></Card>}
      {data.subjects.map(subject => {
        const topics = data.topics.filter(topic => topic.subject_id === subject.id);
        const finished = topics.filter(topic => topic.completed_at !== null).length;
        const seconds = data.studyBySubject.find(item => item.subject_id === subject.id)?.seconds ?? 0;
        return <Card key={subject.id}>
          <Row><View style={[controlStyles.dot, { backgroundColor: subject.color }]} /><Title>{subject.name}</Title></Row>
          <Muted>{subject.archived_at !== null ? 'Archived · ' : ''}{focusLabel(seconds)} focused · {finished}/{topics.length} topics complete</Muted>
          <ProgressBar label={`${subject.name} topic completion`} percent={ratioPercent(finished, topics.length)} />
        </Card>;
      })}
    </Screen>
  );
}
