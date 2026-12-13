import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { migrateDatabase } from '../src/db/migrate.ts';
import {
  readCoursework, removeChapter, removeSubject, removeTask, restoreSubject, saveChapter, saveExam,
  saveSubject, saveTask, saveTopic, setTaskCompletion, setTopicCompletion,
} from '../src/db/repositories/coursework.ts';
import { changeTimer, finishSession, readFocus, saveDurations, startSession } from '../src/db/repositories/focus.ts';
import { readInsights } from '../src/db/repositories/insights.ts';
import {
  applyPlan, completeBlock, moveBlock, openMissed, previewPlan, readPlanner,
  saveOverride, saveWeeklyAvailability, usedMinutes,
} from '../src/db/repositories/planner.ts';
import { dayKey } from '../src/domain/calendar.ts';
import { currentStreak, productivity, ratioPercent } from '../src/domain/progress.ts';
import { timerDisplay } from '../src/domain/timer.ts';

import { openDatabase } from './sqlite.mjs';

const today = '2026-12-14';
const tomorrow = '2026-12-15';
const yesterday = '2026-12-13';
const opening = new Date(2026, 11, 14, 9).getTime();
const basicSubject = { name: 'Signals', color: '#268269', priority: 2 };
const basicTask = {
  subject_id: 1, topic_id: null, title: 'Sampling review', kind: 'study',
  due_date: null, estimated_minutes: 45, priority: 2,
};

async function seeded(t) {
  const store = openDatabase();
  t.after(() => store.sqlite.close());
  await migrateDatabase(store.database);
  await saveSubject(store.database, basicSubject);
  return store;
}

test('creates and edits subject coursework, switches task topic safely, completes and reopens work', async (t) => {
  const { database: db } = await seeded(t);
  await saveSubject(db, { ...basicSubject, name: '  Digital Signals  ', priority: 3 }, 1);
  await saveSubject(db, { ...basicSubject, name: 'Circuits' });
  await saveChapter(db, 1, 'Transforms');
  await saveChapter(db, 1, 'Sampling', 1);
  const chapter = (await readCoursework(db)).chapters[0];
  await saveTopic(db, chapter, 'Aliasing', 3);
  await saveTopic(db, chapter, 'Nyquist rate', 2, 1);
  await setTopicCompletion(db, 1, true, opening);
  await saveExam(db, 1, 'Quiz', tomorrow);
  await saveExam(db, 1, 'Midterm', '2027-01-08', 1);
  await saveTask(db, { ...basicTask, topic_id: 1, due_date: today });
  await assert.rejects(saveTask(db, { ...basicTask, subject_id: 2, topic_id: 1 }, 1), /FOREIGN KEY/);
  await saveTask(db, { ...basicTask, title: 'Worksheet', kind: 'assignment', due_date: tomorrow, estimated_minutes: '75', topic_id: 1 }, 1);
  await setTaskCompletion(db, 1, true, opening);
  let data = await readCoursework(db);
  assert.equal(data.subjects.find(item => item.id === 1).name, 'Digital Signals');
  assert.equal(data.chapters[0].title, 'Sampling');
  assert.equal(data.topics[0].completed_at, opening);
  assert.equal(data.topics[0].title, 'Nyquist rate');
  assert.equal(data.tasks[0].estimated_minutes, 75);
  assert.equal(data.tasks[0].due_date, tomorrow);
  assert.equal(data.tasks[0].completed_at, opening);
  assert.equal(data.exams[0].title, 'Midterm');

  await setTaskCompletion(db, 1, false);
  await removeChapter(db, 1);
  data = await readCoursework(db);
  assert.equal(data.topics.length, 0);
  assert.equal(data.tasks[0].topic_id, null);
  assert.equal(data.tasks[0].completed_at, null);
  await removeSubject(db, 1, opening);
  await removeSubject(db, 2, opening);
  assert.deepEqual((await readCoursework(db)).subjects.map(item => item.archived_at), [opening]);
  await restoreSubject(db, 1);
  assert.equal((await readCoursework(db)).subjects[0].archived_at, null);
});

test('validates blank titles, impossible dates and duration bounds', async (t) => {
  const { database: db } = await seeded(t);
  await assert.rejects(saveSubject(db, { ...basicSubject, name: '   ' }), /Subject name/);
  await assert.rejects(saveTask(db, { ...basicTask, due_date: '2027-02-29' }), /valid due date/);
  await assert.rejects(saveTask(db, { ...basicTask, estimated_minutes: '1.5' }), /whole number/);
  await assert.rejects(saveTask(db, { ...basicTask, estimated_minutes: '' }), /whole number/);
  assert.throws(() => saveOverride(db, today, '1441'), /between 0 and 1440/);
  assert.throws(() => saveDurations(db, '25', '0'), /between 1 and 60/);
});

test('protects deadlines, splits long work, and skips completed tasks when scheduling', async (t) => {
  const { database: db } = await seeded(t);
  await saveWeeklyAvailability(db, ['0', '90', '60', '0', '0', '0', '0']);
  await saveOverride(db, today, '70');
  await saveExam(db, 1, 'Exam', tomorrow);
  await saveTask(db, { ...basicTask, estimated_minutes: 80 });
  await saveTask(db, { ...basicTask, title: 'Submit lab', kind: 'assignment', due_date: tomorrow, estimated_minutes: 30 });
  await saveTask(db, { ...basicTask, title: 'Old notes', estimated_minutes: 25 });
  await setTaskCompletion(db, 3, true, opening);
  const preview = previewPlan(await readPlanner(db), [today, tomorrow], today);
  assert.deepEqual(preview.blocks.map(item => [item.taskId, item.day, item.minutes]), [[1, today, 50], [1, today, 20], [2, tomorrow, 30]]);
  assert.deepEqual(preview.unallocated, [{ taskId: 1, title: basicTask.title, minutes: 10, reason: 'deadline' }]);
  await applyPlan(db, [today, tomorrow], today, preview, today);
  const applied = await readPlanner(db);
  assert.equal(applied.blocks.filter(block => block.status === 'planned').length, 3);
  assert.deepEqual(previewPlan(applied, [today, tomorrow], today), preview);
});

test('revises missed blocks without deleting history, rejects stale previews, and limits manual moves', async (t) => {
  const { database: db } = await seeded(t);
  await saveTask(db, basicTask);
  await saveOverride(db, yesterday, '45');
  await saveOverride(db, today, '30');
  await saveOverride(db, tomorrow, '30');
  await applyPlan(db, [yesterday], yesterday, previewPlan(await readPlanner(db), [yesterday], yesterday), yesterday);

  let data = await readPlanner(db);
  const missedId = openMissed(data, today)[0].id;
  const original = previewPlan(data, [today, tomorrow], today);
  assert.deepEqual(original.blocks.map(block => block.minutes), [30, 15]);
  await saveOverride(db, today, '20');
  await assert.rejects(applyPlan(db, [today, tomorrow], today, original, today), /changed/);
  data = await readPlanner(db);
  assert.equal(data.blocks.find(block => block.id === missedId).status, 'planned');
  const revised = previewPlan(data, [today, tomorrow], today);
  await applyPlan(db, [today, tomorrow], today, revised, today);
  data = await readPlanner(db);
  assert.equal(data.blocks.find(block => block.id === missedId).status, 'missed');
  assert.equal(data.tasks[0].completed_at, null);

  const block = data.blocks.find(item => item.study_date === today);
  await assert.rejects(moveBlock(db, block.id, tomorrow, today), /Only 5 minutes/);
  await saveOverride(db, tomorrow, '60');
  await moveBlock(db, block.id, tomorrow, today);
  data = await readPlanner(db);
  assert.deepEqual(data.blocks.filter(item => item.status === 'planned').map(item => item.planned_minutes), [25, 20]);
  await assert.rejects(completeBlock(db, data.blocks.find(item => item.study_date === tomorrow).id, today), /no longer available/);
});

test('persists timer and completed sessions across reopen, counting paused time and break time correctly', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'studypilot-workflow-'));
  const filename = join(directory, 'study.db');
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  let store = openDatabase(filename);
  let closed = false;
  t.after(() => { if (!closed) store.sqlite.close(); });
  let db = store.database;
  await migrateDatabase(db);
  await saveSubject(db, basicSubject);
  await saveTask(db, { ...basicTask, estimated_minutes: 1 });
  await saveOverride(db, today, '10');
  await applyPlan(db, [today], today, previewPlan(await readPlanner(db), [today], today), today);
  await saveDurations(db, '1', '1');
  await startSession(db, { subject: 1, task: 1, block: 1, mode: 'pomodoro' }, opening);
  await assert.rejects(startSession(db, { subject: 1, task: null, block: null, mode: 'manual' }, opening), /current session/);
  await changeTimer(db, 'pause', opening + 20_000);
  store.sqlite.close();
  closed = true;
  store = openDatabase(filename);
  closed = false;
  db = store.database;
  await migrateDatabase(db);

  assert.equal((await readFocus(db)).durations.focus_minutes, 1);
  assert.deepEqual(timerDisplay((await readFocus(db)).timer, opening + 100_000), { phase: 'focus', running: false, seconds: 40 });
  await changeTimer(db, 'resume', opening + 100_000);
  assert.deepEqual(timerDisplay((await readFocus(db)).timer, opening + 145_000), { phase: 'break', running: true, seconds: 55 });
  assert.equal(await finishSession(db, opening + 300_000), 60);
  assert.equal(await finishSession(db, opening + 310_000), 0);
  const focus = await readFocus(db);
  assert.equal(focus.timer, null);
  assert.equal(focus.history[0].focused_seconds, 60);
  assert.equal(focus.history[0].study_date, dayKey(new Date(opening)));
  const planner = await readPlanner(db);
  assert.equal(planner.blocks[0].status, 'completed');
  assert.equal(planner.tasks[0].completed_at, null);
  assert.equal(usedMinutes(planner, today), 1);
  await removeTask(db, 1);
  assert.equal((await readFocus(db)).history[0].task_id, null);
  await removeSubject(db, 1, opening + 320_000);
  assert.equal((await readFocus(db)).history[0].subject_name, 'Signals');
  assert.equal((await readCoursework(db)).subjects[0].archived_at, opening + 320_000);
});

test('derives weekly productivity, subject totals, and streaks from saved sessions', async (t) => {
  const { database: db } = await seeded(t);
  for (const [day, seconds] of [[7, 30], [13, 90], [14, 120]]) {
    const started = new Date(2026, 11, day, 9).getTime();
    await startSession(db, { subject: 1, task: null, block: null, mode: 'manual' }, started);
    await changeTimer(db, 'pause', started + seconds * 1000);
    await finishSession(db, started + 360_000);
  }
  const data = await readInsights(db);
  assert.equal(data.studyBySubject[0].seconds, 240);
  assert.equal(currentStreak(data.studyByDay, today), 2);
  assert.equal(currentStreak(data.studyByDay, tomorrow), 2);
  assert.equal(currentStreak(data.studyByDay, '2026-12-16'), 0);
  assert.deepEqual(productivity(data.studyByDay, today), { current: 210, previous: 30 });
  assert.equal(ratioPercent(1, 3), 33);
  assert.equal(ratioPercent(0, 0), 0);
});

test('rescheduling preserves a block linked to an active timer and credits partially logged time', async (t) => {
  const { database: db } = await seeded(t);
  await saveTask(db, basicTask);
  await saveOverride(db, today, '60');
  const first = previewPlan(await readPlanner(db), [today], today);
  await applyPlan(db, [today], today, first, today);
  const id = (await readPlanner(db)).blocks[0].id;
  await startSession(db, { subject: 1, task: 1, block: id, mode: 'manual' }, opening);
  const revised = previewPlan(await readPlanner(db), [today], today);
  assert.deepEqual(revised.blocks, []);
  await applyPlan(db, [today], today, revised, today);
  assert.equal((await readPlanner(db)).blocks[0].id, id);
  await assert.rejects(moveBlock(db, id, tomorrow, today), /linked focus session/);
  await saveTask(db, { ...basicTask, title: 'Take notes', estimated_minutes: 15 });
  const next = previewPlan(await readPlanner(db), [today], today);
  await applyPlan(db, [today], today, next, today);
  assert.deepEqual((await readPlanner(db)).blocks.map(block => [block.task_id, block.sort_order]), [[1, 0], [2, 1]]);
  await finishSession(db, opening + 15 * 60_000);
  const partlyLogged = await readPlanner(db);
  assert.equal(usedMinutes(partlyLogged, today), 15);
  assert.equal(previewPlan(partlyLogged, [today], today).blocks[0].minutes, 30);
});
