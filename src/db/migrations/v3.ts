export const versionThree = `
  CREATE TABLE weekly_availability (
    weekday INTEGER PRIMARY KEY CHECK (weekday BETWEEN 0 AND 6),
    available_minutes INTEGER NOT NULL CHECK (available_minutes BETWEEN 0 AND 1440)
  );
  CREATE TABLE availability_overrides (
    study_date TEXT PRIMARY KEY CHECK (date(study_date, '+0 days') IS study_date),
    available_minutes INTEGER NOT NULL CHECK (available_minutes BETWEEN 0 AND 1440)
  );
  CREATE TABLE plan_blocks (
    id INTEGER PRIMARY KEY,
    task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    study_date TEXT NOT NULL CHECK (date(study_date, '+0 days') IS study_date),
    sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
    planned_minutes INTEGER NOT NULL CHECK (planned_minutes > 0),
    status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'completed', 'missed', 'superseded'))
  );
  CREATE INDEX plan_by_day ON plan_blocks(study_date, status, sort_order);
  CREATE INDEX plan_by_task ON plan_blocks(task_id);
  CREATE UNIQUE INDEX active_plan_order ON plan_blocks(study_date, sort_order) WHERE status = 'planned';
`;
