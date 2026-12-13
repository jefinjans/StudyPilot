import type { SQLiteDatabase } from 'expo-sqlite';

import { dayKey } from '../../domain/calendar.ts';
import { type TimerMode, type TimerState, focusedMilliseconds, newTimer, pauseTimer, resumeTimer, skipBreak } from '../../domain/timer.ts';

import { readCoursework, wholeNumber } from './coursework.ts';

export type ActiveTimer = TimerState & { subject_id: number; task_id: number | null; plan_block_id: number | null };
export type Session = {
  id: number; subject_id: number; task_id: number | null; plan_block_id: number | null;
  started_at: number; ended_at: number; focused_seconds: number; study_date: string; mode: TimerMode;
};
type SessionEntry = Session & { subject_name: string; task_title: string | null };
type Durations = { focus_minutes: number; break_minutes: number };

export function readTimer(db: SQLiteDatabase) {
  return db.getFirstAsync<ActiveTimer>('SELECT * FROM active_timer WHERE id = 1');
}
async function readDurations(db: SQLiteDatabase) {
  const durations = await db.getFirstAsync<Durations>('SELECT focus_minutes, break_minutes FROM settings WHERE id = 1');
  if (!durations) throw new Error('Pomodoro settings could not be found.');
  return durations;
}

export async function readFocus(db: SQLiteDatabase) {
  const [coursework, timer, durations, blocks, history] = await Promise.all([
    readCoursework(db), readTimer(db), readDurations(db),
    db.getAllAsync<{ id: number; task_id: number; study_date: string }>("SELECT id, task_id, study_date FROM plan_blocks WHERE status = 'planned' AND task_id IS NOT NULL"),
    db.getAllAsync<SessionEntry>(`SELECT ss.*, s.name AS subject_name, t.title AS task_title FROM study_sessions ss
      JOIN subjects s ON s.id = ss.subject_id LEFT JOIN tasks t ON t.id = ss.task_id
      ORDER BY ss.started_at DESC, ss.id DESC LIMIT 30`),
  ]);
  return { ...coursework, timer, durations, blocks, history };
}

export function saveDurations(db: SQLiteDatabase, focus: string, rest: string) {
  return db.runAsync('UPDATE settings SET focus_minutes = ?, break_minutes = ? WHERE id = 1',
    wholeNumber(focus, 1, 180, 'Focus minutes'), wholeNumber(rest, 1, 60, 'Break minutes'));
}

export async function startSession(db: SQLiteDatabase, options: {
  subject: number; task: number | null; block: number | null; mode: TimerMode;
}, now = Date.now()) {
  if (await readTimer(db)) throw new Error('Finish your current session before starting another.');
  const active = await db.getFirstAsync<{ id: number }>('SELECT id FROM subjects WHERE id = ? AND archived_at IS NULL', options.subject);
  if (!active) throw new Error('Choose an active subject.');
  if (options.task !== null) {
    const task = await db.getFirstAsync<{ id: number }>('SELECT id FROM tasks WHERE id = ? AND subject_id = ? AND completed_at IS NULL', options.task, options.subject);
    if (!task) throw new Error('Choose an open task from this subject.');
  }
  if (options.block !== null) {
    const block = await db.getFirstAsync<{ id: number }>(
      "SELECT id FROM plan_blocks WHERE id = ? AND task_id = ? AND study_date = ? AND status = 'planned'",
      options.block, options.task, dayKey(new Date(now)),
    );
    if (!block) throw new Error('This study block is no longer scheduled for today.');
  }
  const preference = await readDurations(db);
  const timer = newTimer(options.mode, now, preference.focus_minutes, preference.break_minutes);
  return db.runAsync(`INSERT INTO active_timer
    (id, subject_id, task_id, plan_block_id, mode, started_at, phase, running_since, phase_end, remaining_ms, focused_ms, focus_minutes, break_minutes)
    VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    options.subject, options.task, options.block, timer.mode, timer.started_at, timer.phase, timer.running_since,
    timer.phase_end, timer.remaining_ms, timer.focused_ms, timer.focus_minutes, timer.break_minutes);
}

export async function changeTimer(db: SQLiteDatabase, action: 'pause' | 'resume' | 'skip', now = Date.now()) {
  const timer = await readTimer(db);
  if (!timer) throw new Error('Start a session first.');
  const transition = { pause: pauseTimer, resume: resumeTimer, skip: skipBreak }[action];
  const next = transition(timer, now);
  return db.runAsync('UPDATE active_timer SET phase = ?, running_since = ?, phase_end = ?, remaining_ms = ?, focused_ms = ? WHERE id = 1',
    next.phase, next.running_since, next.phase_end, next.remaining_ms, next.focused_ms);
}

export async function finishSession(db: SQLiteDatabase, now = Date.now()) {
  let seconds = 0;
  await db.withTransactionAsync(async () => {
    const timer = await readTimer(db);
    if (!timer) return;
    seconds = Math.floor(focusedMilliseconds(timer, now) / 1000);
    if (seconds > 0) {
      await db.runAsync(`INSERT INTO study_sessions
        (subject_id, task_id, plan_block_id, started_at, ended_at, focused_seconds, study_date, mode)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, timer.subject_id, timer.task_id, timer.plan_block_id,
        timer.started_at, Math.max(now, timer.started_at), seconds, dayKey(new Date(timer.started_at)), timer.mode);
      if (timer.plan_block_id !== null) {
        await db.runAsync(`UPDATE plan_blocks SET status = 'completed' WHERE id = ? AND status IN ('planned', 'missed')
          AND planned_minutes * 60 <= (SELECT SUM(focused_seconds) FROM study_sessions WHERE plan_block_id = ?)`,
          timer.plan_block_id, timer.plan_block_id);
      }
    }
    await db.runAsync('DELETE FROM active_timer WHERE id = 1');
  });
  return seconds;
}
