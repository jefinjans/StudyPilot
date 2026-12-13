import type { SQLiteDatabase } from 'expo-sqlite';

import { isDay } from '../../domain/calendar.ts';

type DataStore = Pick<SQLiteDatabase, 'getAllAsync' | 'getFirstAsync' | 'runAsync'>;
export const subjectColors = ['#268269', '#5276C4', '#9867BA', '#C66648', '#A4771C', '#2D8692'];
export const priorities = ['Low', 'Medium', 'High'];
export const difficulties = ['Easy', 'Moderate', 'Hard'];

export type Subject = { id: number; name: string; color: string; priority: number; archived_at: number | null };
export type Chapter = { id: number; subject_id: number; title: string };
export type Topic = { id: number; chapter_id: number; subject_id: number; title: string; difficulty: number; completed_at: number | null };
export type Exam = { id: number; subject_id: number; title: string; exam_date: string };
export type Task = {
  id: number; subject_id: number; topic_id: number | null; title: string; kind: 'study' | 'assignment';
  due_date: string | null; estimated_minutes: number; priority: number; completed_at: number | null;
};
export type Coursework = { subjects: Subject[]; chapters: Chapter[]; topics: Topic[]; exams: Exam[]; tasks: Task[] };

export async function readCoursework(db: DataStore): Promise<Coursework> {
  const [subjects, chapters, topics, exams, tasks] = await Promise.all([
    db.getAllAsync<Subject>('SELECT * FROM subjects ORDER BY archived_at IS NOT NULL, name COLLATE NOCASE, id'),
    db.getAllAsync<Chapter>('SELECT * FROM chapters ORDER BY sort_order, id'),
    db.getAllAsync<Topic>('SELECT * FROM topics ORDER BY id'),
    db.getAllAsync<Exam>('SELECT * FROM exams ORDER BY exam_date, id'),
    db.getAllAsync<Task>('SELECT * FROM tasks ORDER BY completed_at IS NOT NULL, due_date IS NULL, due_date, priority DESC, id'),
  ]);
  return { subjects, chapters, topics, exams, tasks };
}

function cleanTitle(value: string, field: string, max = 120) {
  const title = value.trim();
  if (!title || title.length > max) throw new Error(`${field} must be 1–${max} characters.`);
  return title;
}

export function wholeNumber(value: string | number, min: number, max: number, field: string) {
  if (typeof value === 'string' && !/^\d+$/.test(value.trim())) throw new Error(`${field} must be a whole number.`);
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw new Error(`${field} must be between ${min} and ${max}.`);
  return number;
}

export async function saveSubject(db: DataStore, value: Pick<Subject, 'name' | 'color' | 'priority'>, id?: number) {
  const name = cleanTitle(value.name, 'Subject name', 80);
  const priority = wholeNumber(value.priority, 1, 3, 'Priority');
  if (!/^#[\da-f]{6}$/i.test(value.color)) throw new Error('Choose a valid subject colour.');
  return id === undefined
    ? db.runAsync('INSERT INTO subjects (name, color, priority) VALUES (?, ?, ?)', name, value.color, priority)
    : db.runAsync('UPDATE subjects SET name = ?, color = ?, priority = ? WHERE id = ?', name, value.color, priority, id);
}

export async function removeSubject(db: DataStore, id: number, now = Date.now()) {
  // Keep coursework and focus history available when a subject is removed.
  const result = await db.runAsync(`UPDATE subjects SET archived_at = ?
    WHERE id = ? AND (
      EXISTS (SELECT 1 FROM tasks WHERE subject_id = subjects.id)
      OR EXISTS (SELECT 1 FROM study_sessions WHERE subject_id = subjects.id)
      OR EXISTS (SELECT 1 FROM active_timer WHERE subject_id = subjects.id)
    )`, now, id);
  if (!result.changes) await db.runAsync('DELETE FROM subjects WHERE id = ?', id);
}

export function restoreSubject(db: DataStore, id: number) {
  return db.runAsync('UPDATE subjects SET archived_at = NULL WHERE id = ?', id);
}

export async function saveChapter(db: DataStore, subject: number, title: string, id?: number) {
  const name = cleanTitle(title, 'Chapter title');
  return id === undefined
    ? db.runAsync('INSERT INTO chapters (subject_id, title) VALUES (?, ?)', subject, name)
    : db.runAsync('UPDATE chapters SET title = ? WHERE id = ? AND subject_id = ?', name, id, subject);
}

export async function saveTopic(db: DataStore, chapter: Chapter, title: string, difficulty: number, id?: number) {
  const name = cleanTitle(title, 'Topic title');
  const level = wholeNumber(difficulty, 1, 3, 'Difficulty');
  return id === undefined
    ? db.runAsync('INSERT INTO topics (chapter_id, subject_id, title, difficulty) VALUES (?, ?, ?, ?)', chapter.id, chapter.subject_id, name, level)
    : db.runAsync('UPDATE topics SET title = ?, difficulty = ? WHERE id = ? AND chapter_id = ?', name, level, id, chapter.id);
}

export function setTopicCompletion(db: DataStore, id: number, complete: boolean, now = Date.now()) {
  return db.runAsync('UPDATE topics SET completed_at = ? WHERE id = ?', complete ? now : null, id);
}

export async function saveExam(db: DataStore, subject: number, title: string, examDate: string, id?: number) {
  const name = cleanTitle(title, 'Exam title');
  if (!isDay(examDate)) throw new Error('Enter a valid exam date in YYYY-MM-DD format.');
  return id === undefined
    ? db.runAsync('INSERT INTO exams (subject_id, title, exam_date) VALUES (?, ?, ?)', subject, name, examDate)
    : db.runAsync('UPDATE exams SET title = ?, exam_date = ? WHERE id = ? AND subject_id = ?', name, examDate, id, subject);
}

export async function saveTask(db: DataStore, value: Omit<Task, 'id' | 'completed_at' | 'estimated_minutes'> & { estimated_minutes: string | number }, id?: number) {
  const title = cleanTitle(value.title, 'Task title');
  const minutes = wholeNumber(value.estimated_minutes, 1, 1_440, 'Estimated minutes');
  const priority = wholeNumber(value.priority, 1, 3, 'Priority');
  if (value.due_date !== null && !isDay(value.due_date)) throw new Error('Enter a valid due date in YYYY-MM-DD format.');
  const subject = await db.getFirstAsync<{ id: number }>('SELECT id FROM subjects WHERE id = ? AND archived_at IS NULL', value.subject_id);
  if (!subject) throw new Error('Choose an active subject.');
  const values = [value.subject_id, value.topic_id, title, value.kind, value.due_date, minutes, priority] as const;
  return id === undefined
    ? db.runAsync('INSERT INTO tasks (subject_id, topic_id, title, kind, due_date, estimated_minutes, priority) VALUES (?, ?, ?, ?, ?, ?, ?)', ...values)
    : db.runAsync('UPDATE tasks SET subject_id = ?, topic_id = ?, title = ?, kind = ?, due_date = ?, estimated_minutes = ?, priority = ? WHERE id = ?', ...values, id);
}

export function setTaskCompletion(db: DataStore, id: number, complete: boolean, now = Date.now()) {
  return db.runAsync('UPDATE tasks SET completed_at = ? WHERE id = ?', complete ? now : null, id);
}

export const removeExam = (db: DataStore, id: number) => db.runAsync('DELETE FROM exams WHERE id = ?', id);
export const removeTask = (db: DataStore, id: number) => db.runAsync('DELETE FROM tasks WHERE id = ?', id);
export const removeChapter = (db: DataStore, id: number) => db.runAsync('DELETE FROM chapters WHERE id = ?', id);
export const removeTopic = (db: DataStore, id: number) => db.runAsync('DELETE FROM topics WHERE id = ?', id);
