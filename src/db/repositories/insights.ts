import type { SQLiteDatabase } from 'expo-sqlite';

import { readPlanner } from './planner.ts';

type SubjectTime = { subject_id: number; seconds: number };

export async function readInsights(db: SQLiteDatabase) {
  const [planner, studyBySubject] = await Promise.all([
    readPlanner(db),
    db.getAllAsync<SubjectTime>('SELECT subject_id, SUM(focused_seconds) AS seconds FROM study_sessions GROUP BY subject_id'),
  ]);
  return { ...planner, studyBySubject };
}
