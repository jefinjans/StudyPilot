import type { SQLiteDatabase } from 'expo-sqlite';

import { dayKey, isDay, localDate } from '../../domain/calendar.ts';
import { type Capacity, type Candidate, type StudyPlan, effectiveDue, generatePlan } from '../../domain/planner.ts';

import { readCoursework, wholeNumber } from './coursework.ts';

export type Block = {
  id: number; task_id: number | null; title: string; study_date: string; sort_order: number;
  planned_minutes: number; status: 'planned' | 'completed' | 'missed' | 'superseded';
};
export type Weekday = { weekday: number; available_minutes: number };
export type Override = { study_date: string; available_minutes: number };
type DayTime = { study_date: string; seconds: number };
type TaskTime = { task_id: number; seconds: number };

export async function readPlanner(db: SQLiteDatabase) {
  const [coursework, blocks, weekdays, overrides, studyByDay, studyByTask, studyByBlock, activeTimer] = await Promise.all([
    readCoursework(db),
    db.getAllAsync<Block>("SELECT * FROM plan_blocks WHERE status <> 'superseded' ORDER BY study_date, sort_order, id"),
    db.getAllAsync<Weekday>('SELECT * FROM weekly_availability ORDER BY weekday'),
    db.getAllAsync<Override>('SELECT * FROM availability_overrides ORDER BY study_date'),
    db.getAllAsync<DayTime>('SELECT study_date, SUM(focused_seconds) AS seconds FROM study_sessions GROUP BY study_date'),
    db.getAllAsync<TaskTime>('SELECT task_id, SUM(focused_seconds) AS seconds FROM study_sessions WHERE task_id IS NOT NULL GROUP BY task_id'),
    db.getAllAsync<{ plan_block_id: number; seconds: number }>('SELECT plan_block_id, SUM(focused_seconds) AS seconds FROM study_sessions WHERE plan_block_id IS NOT NULL GROUP BY plan_block_id'),
    db.getFirstAsync<{ plan_block_id: number | null }>('SELECT plan_block_id FROM active_timer WHERE id = 1'),
  ]);
  return { ...coursework, blocks, weekdays, overrides, studyByDay, studyByTask, studyByBlock, activeBlockId: activeTimer?.plan_block_id ?? null };
}
export type PlannerData = Awaited<ReturnType<typeof readPlanner>>;

export function availableMinutes(data: PlannerData, day: string) {
  return data.overrides.find(item => item.study_date === day)?.available_minutes
    ?? data.weekdays.find(item => item.weekday === localDate(day).getDay())?.available_minutes ?? 0;
}

function unloggedMinutes(data: PlannerData, block: Block) {
  const seconds = data.studyByBlock.find(time => time.plan_block_id === block.id)?.seconds ?? 0;
  return Math.max(0, block.planned_minutes - seconds / 60);
}

export function plannedMinutesRemaining(data: PlannerData, block: Block) {
  return Math.ceil(unloggedMinutes(data, block));
}

export function usedMinutes(data: PlannerData, day: string) {
  const focused = data.studyByDay.find(item => item.study_date === day)?.seconds ?? 0;
  const completed = data.blocks.filter(block => block.study_date === day && block.status === 'completed');
  return Math.ceil(focused / 60 + completed.reduce((total, block) => total + unloggedMinutes(data, block), 0));
}

export function isMissed(block: Block, today: string) {
  return block.task_id !== null && (block.status === 'missed' || (block.status === 'planned' && block.study_date < today));
}

export function openMissed(data: PlannerData, today: string) {
  const tasks = new Set(data.tasks.filter(task => task.completed_at === null).map(task => task.id));
  const archived = new Set(data.subjects.filter(subject => subject.archived_at !== null).map(subject => subject.id));
  const activeTasks = new Set(data.tasks.filter(task => !archived.has(task.subject_id)).map(task => task.id));
  return data.blocks.filter(block => block.task_id !== null && tasks.has(block.task_id) && activeTasks.has(block.task_id) && isMissed(block, today));
}

export function previewPlan(data: PlannerData, days: string[], today: string): StudyPlan {
  const active = data.blocks.find(block => block.id === data.activeBlockId && block.status === 'planned');
  const capacity: Capacity[] = days.map(day => {
    const protectedMinutes = active?.study_date === day ? plannedMinutesRemaining(data, active) : 0;
    return { day, minutes: Math.max(0, availableMinutes(data, day) - usedMinutes(data, day) - protectedMinutes) };
  });
  const scope = new Set(days);
  const subjects = new Map(data.subjects.map(subject => [subject.id, subject]));
  const topics = new Map(data.topics.map(topic => [topic.id, topic]));
  const candidates: Candidate[] = [];
  for (const task of data.tasks) {
    const subject = subjects.get(task.subject_id);
    if (task.completed_at !== null || !subject || subject.archived_at !== null) continue;
    const topic = task.topic_id === null ? undefined : topics.get(task.topic_id);
    const exam = data.exams.find(item => item.subject_id === subject.id && item.exam_date >= today)?.exam_date ?? null;
    const focused = (data.studyByTask.find(item => item.task_id === task.id)?.seconds ?? 0) / 60;
    const completed = data.blocks.filter(block => block.task_id === task.id && block.status === 'completed');
    const credited = focused + completed.reduce((total, block) => total + unloggedMinutes(data, block), 0);
    const estimate = Math.ceil(task.estimated_minutes - credited);
    const candidate = {
      id: task.id, title: task.title, minutes: estimate > 0 ? estimate : 15, taskPriority: task.priority,
      subjectPriority: subject.priority, difficulty: topic?.completed_at === null ? topic.difficulty : 1,
      due: task.due_date, exam: task.kind === 'study' ? exam : null,
    };
    const cutoff = effectiveDue(candidate);
    const reserved = data.blocks.filter(block =>
      block.task_id === task.id && block.status === 'planned' && block.study_date >= today
      && (block.id === active?.id || (!scope.has(block.study_date) && (!cutoff || cutoff < today || block.study_date <= cutoff))),
    );
    candidate.minutes -= reserved.reduce((total, block) => total + plannedMinutesRemaining(data, block), 0);
    candidates.push(candidate);
  }
  return generatePlan(candidates, capacity, today);
}

export async function saveWeeklyAvailability(db: SQLiteDatabase, values: string[]) {
  if (values.length !== 7) throw new Error('Enter a budget for every day of the week.');
  const minutes = values.map(value => wholeNumber(value, 0, 1440, 'Available minutes'));
  await db.withTransactionAsync(async () => {
    for (const [weekday, available] of minutes.entries()) {
      await db.runAsync('INSERT INTO weekly_availability VALUES (?, ?) ON CONFLICT(weekday) DO UPDATE SET available_minutes = excluded.available_minutes', weekday, available);
    }
  });
}

export function saveOverride(db: SQLiteDatabase, day: string, value: string) {
  if (!isDay(day)) throw new Error('Enter a valid date in YYYY-MM-DD format.');
  return db.runAsync('INSERT INTO availability_overrides VALUES (?, ?) ON CONFLICT(study_date) DO UPDATE SET available_minutes = excluded.available_minutes',
    day, wholeNumber(value, 0, 1440, 'Available minutes'));
}

export function removeOverride(db: SQLiteDatabase, day: string) {
  return db.runAsync('DELETE FROM availability_overrides WHERE study_date = ?', day);
}

async function markPastBlocks(db: SQLiteDatabase, today: string) {
  await db.runAsync("UPDATE plan_blocks SET status = 'missed' WHERE study_date < ? AND status = 'planned'", today);
}

export async function applyPlan(db: SQLiteDatabase, days: string[], today: string, expected: StudyPlan, currentDate = dayKey()) {
  if (today !== currentDate || !days.length || days.some(day => day < today)) throw new Error('The date changed. Generate a fresh preview.');
  await db.withTransactionAsync(async () => {
    const data = await readPlanner(db);
    const fresh = previewPlan(data, days, today);
    if (JSON.stringify(expected) !== JSON.stringify(fresh)) throw new Error('Your study data changed. Generate a fresh preview.');
    await markPastBlocks(db, today);
    for (const day of days) {
      await db.runAsync("UPDATE plan_blocks SET status = 'superseded' WHERE study_date = ? AND status = 'planned' AND id IS NOT ?",
        day, data.activeBlockId);
      const protectedBlock = data.blocks.find(block => block.study_date === day && block.status === 'planned' && block.id === data.activeBlockId);
      const offset = (protectedBlock?.sort_order ?? -1) + 1;
      for (const [order, block] of fresh.blocks.filter(item => item.day === day).entries()) {
        await db.runAsync('INSERT INTO plan_blocks (task_id, title, study_date, sort_order, planned_minutes) VALUES (?, ?, ?, ?, ?)',
          block.taskId, block.title, block.day, offset + order, block.minutes);
      }
    }
  });
}

export async function completeBlock(db: SQLiteDatabase, id: number, today = dayKey()) {
  const result = await db.runAsync(`UPDATE plan_blocks SET status = 'completed'
    WHERE id = ? AND task_id IS NOT NULL AND study_date <= ? AND status IN ('planned', 'missed')`, id, today);
  if (!result.changes) throw new Error('This block is no longer available to complete.');
}

export async function moveBlock(db: SQLiteDatabase, id: number, date: string, today = dayKey()) {
  if (!isDay(date) || date < today) throw new Error('Enter today or a future date in YYYY-MM-DD format.');
  await db.withTransactionAsync(async () => {
    await markPastBlocks(db, today);
    const data = await readPlanner(db);
    const block = data.blocks.find(item => item.id === id);
    if (!block || !block.task_id || !['planned', 'missed'].includes(block.status)) throw new Error('This block is no longer available to move.');
    if (block.id === data.activeBlockId) throw new Error('Stop and save the linked focus session before moving this block.');
    const task = data.tasks.find(item => item.id === block.task_id && item.completed_at === null);
    if (!task || !data.subjects.some(subject => subject.id === task.subject_id && subject.archived_at === null)) {
      throw new Error('This task is closed or archived.');
    }
    if (block.study_date === date) throw new Error('Choose a different date for this block.');
    if (block.status === 'missed' && data.blocks.some(item => item.task_id === task.id && item.study_date >= today && item.status === 'planned')) {
      throw new Error('This task already has future blocks. Move one of those blocks or generate a revised plan.');
    }
    const other = data.blocks.filter(item => item.study_date === date && item.status === 'planned' && item.id !== block.id);
    const free = availableMinutes(data, date) - usedMinutes(data, date) - other.reduce((sum, item) => sum + plannedMinutesRemaining(data, item), 0);
    const remaining = plannedMinutesRemaining(data, block);
    if (remaining < 1) throw new Error('You already logged enough focus time for this block. Mark it done instead.');
    if (free < remaining) throw new Error(`Only ${Math.max(0, free)} minutes are free on that date. Adjust availability or revise the plan.`);
    await db.runAsync("UPDATE plan_blocks SET status = 'superseded' WHERE id = ? AND status = 'planned'", id);
    await db.runAsync('INSERT INTO plan_blocks (task_id, title, study_date, sort_order, planned_minutes) VALUES (?, ?, ?, ?, ?)',
      block.task_id, task.title, date, Math.max(-1, ...other.map(item => item.sort_order)) + 1, remaining);
  });
}
