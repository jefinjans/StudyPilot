import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { migrateDatabase } from '../src/db/migrate.ts';
import { versionOne } from '../src/db/migrations/v1.ts';
import { getThemePreference, setThemePreference } from '../src/db/repositories/settings.ts';

import { openDatabase } from './sqlite.mjs';


test('initializes the schema, schema version, and default settings', async (t) => {
  const { sqlite, database } = openDatabase();
  t.after(() => sqlite.close());
  await migrateDatabase(database);

  const tables = sqlite.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name").all();
  assert.deepEqual(tables.map(({ name }) => name), ['active_timer', 'availability_overrides', 'chapters', 'exams', 'plan_blocks', 'settings', 'study_sessions', 'subjects', 'tasks', 'topics', 'weekly_availability']);
  assert.equal(sqlite.prepare('PRAGMA user_version').get().user_version, 4);
  assert.equal(await getThemePreference(database), 'system');
  assert.equal(sqlite.prepare('SELECT focus_minutes FROM settings').get().focus_minutes, 25);
  assert.equal(sqlite.prepare('SELECT count(*) AS total FROM subjects').get().total, 0);
});

test('persists appearance across a close and reopen without reseeding settings', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'studypilot-test-'));
  const file = join(directory, 'studypilot.db');
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const first = openDatabase(file);
  try {
    await migrateDatabase(first.database);
    await setThemePreference(first.database, 'dark');
  } finally {
    first.sqlite.close();
  }

  const reopened = openDatabase(file);
  try {
    await migrateDatabase(reopened.database);
    assert.equal(await getThemePreference(reopened.database), 'dark');
    assert.throws(() => reopened.sqlite.exec("UPDATE settings SET theme = 'invalid'"), /CHECK constraint failed/);
    await setThemePreference(reopened.database, 'light');
    assert.equal(await getThemePreference(reopened.database), 'light');
  } finally {
    reopened.sqlite.close();
  }
});

test('enforces relationships and basic coursework constraints', async (t) => {
  const { sqlite, database } = openDatabase();
  t.after(() => sqlite.close());
  await migrateDatabase(database);
  sqlite.exec(`
    INSERT INTO subjects (id, name, color) VALUES (1, 'Signals', '#123456'), (2, 'Circuits', '#ABCDEF');
    INSERT INTO chapters (id, subject_id, title) VALUES (1, 1, 'Sampling');
    INSERT INTO topics (id, chapter_id, subject_id, title) VALUES (1, 1, 1, 'Aliasing');
    INSERT INTO exams (subject_id, title, exam_date) VALUES (1, 'Midterm', '2028-02-29');
    INSERT INTO tasks (id, subject_id, topic_id, title, estimated_minutes) VALUES (1, 1, 1, 'Review sampling', 45);
  `);
  assert.throws(() => sqlite.exec('UPDATE tasks SET subject_id = 2 WHERE id = 1'), /FOREIGN KEY constraint failed/);
  assert.throws(() => sqlite.exec('UPDATE tasks SET estimated_minutes = 0'), /CHECK constraint failed/);
  assert.throws(() => sqlite.exec("UPDATE exams SET exam_date = '2027-02-29'"), /CHECK constraint failed/);
  assert.throws(() => sqlite.exec('DELETE FROM subjects WHERE id = 1'), /FOREIGN KEY constraint failed/);
  assert.equal(sqlite.prepare('SELECT subject_id FROM tasks').get().subject_id, 1);
});

test('rolls back a migration that fails and keeps preexisting data', async (t) => {
  const { sqlite, database } = openDatabase();
  t.after(() => sqlite.close());
  sqlite.exec('CREATE TABLE settings (note TEXT); INSERT INTO settings VALUES (\'keep\');');

  await assert.rejects(migrateDatabase(database), /already exists/);
  assert.equal(sqlite.prepare('PRAGMA user_version').get().user_version, 0);
  assert.equal(sqlite.prepare("SELECT name FROM sqlite_schema WHERE name = 'subjects'").get(), undefined);
  assert.equal(sqlite.prepare('SELECT note FROM settings').get().note, 'keep');
});

test('rejects a database from a newer app version', async (t) => {
  const { sqlite, database } = openDatabase();
  t.after(() => sqlite.close());
  sqlite.exec('PRAGMA user_version = 100;');

  await assert.rejects(migrateDatabase(database), /newer version/);
  assert.equal(sqlite.prepare('PRAGMA user_version').get().user_version, 100);
});

test('upgrades the shipped Phase 1 schema while preserving preferences and coursework', async (t) => {
  const { sqlite, database } = openDatabase();
  t.after(() => sqlite.close());
  sqlite.exec(versionOne);
  sqlite.exec(`
    PRAGMA user_version = 1;
    UPDATE settings SET theme = 'dark';
    INSERT INTO subjects (id, name, color) VALUES (1, 'Signals', '#123456');
    INSERT INTO tasks (id, subject_id, title, estimated_minutes) VALUES (1, 1, 'Revise', 45);
  `);
  await migrateDatabase(database);
  assert.equal(sqlite.prepare('PRAGMA user_version').get().user_version, 4);
  assert.equal(await getThemePreference(database), 'dark');
  assert.equal(sqlite.prepare('SELECT title FROM tasks').get().title, 'Revise');
  assert.equal(sqlite.prepare('SELECT count(*) AS total FROM study_sessions').get().total, 0);
});
