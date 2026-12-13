import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, isDay } from '../src/domain/calendar.ts';
import { generatePlan } from '../src/domain/planner.ts';
import { focusedMilliseconds, newTimer, pauseTimer, resumeTimer, skipBreak, timerDisplay } from '../src/domain/timer.ts';

const today = '2026-12-14';
const candidate = { id: 1, title: 'Sampling', minutes: 35, taskPriority: 2, subjectPriority: 2, difficulty: 2, due: null, exam: null };

test('planner keeps a schedulable deadline ahead of overdue and undated work', () => {
  const plan = generatePlan([
    { ...candidate, id: 3, due: '2026-12-12', taskPriority: 3 },
    { ...candidate, id: 4, subjectPriority: 3 },
    { ...candidate, id: 2, due: today },
    candidate,
  ], [{ day: today, minutes: 70 }], today);
  assert.deepEqual(plan.blocks.map(block => block.taskId), [2, 3]);
  assert.deepEqual(plan.unallocated.map(task => task.taskId), [4, 1]);
});

test('planner allocates no work on days without capacity', () => {
  const plan = generatePlan([{ ...candidate, due: today }], [{ day: today, minutes: 0 }], today);
  assert.deepEqual(plan.blocks, []);
  assert.equal(plan.unallocated[0].reason, 'deadline');
  assert.equal(plan.unallocated[0].minutes, 35);
});

test('stopping or skipping breaks does not add focused time across multiple Pomodoro cycles', () => {
  const first = newTimer('pomodoro', 1000, 1, 1);
  assert.equal(focusedMilliseconds(first, 500_000), 60_000);
  assert.deepEqual(timerDisplay(first, 500_000), { phase: 'focus', running: false, seconds: 60 });
  const pausedBreak = pauseTimer(first, 71_000);
  assert.deepEqual(timerDisplay(pausedBreak, 99_000), { phase: 'break', running: false, seconds: 50 });
  const next = resumeTimer(skipBreak(pausedBreak, 99_000), 100_000);
  assert.equal(focusedMilliseconds(next, 145_000), 105_000);
  assert.equal(focusedMilliseconds(next, 300_000), 120_000);
});

test('local calendar math respects leap days and crosses month boundaries', () => {
  assert.equal(isDay('2028-02-29'), true);
  assert.equal(isDay('2028-02-30'), false);
  assert.equal(isDay('2027-2-03'), false);
  assert.equal(addDays('2028-02-28', 2), '2028-03-01');
});
