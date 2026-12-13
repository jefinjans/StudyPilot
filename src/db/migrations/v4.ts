export const versionFour = `
  CREATE TABLE study_sessions (
    id INTEGER PRIMARY KEY,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
    plan_block_id INTEGER REFERENCES plan_blocks(id) ON DELETE SET NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER NOT NULL CHECK (ended_at >= started_at),
    focused_seconds INTEGER NOT NULL CHECK (focused_seconds > 0),
    study_date TEXT NOT NULL CHECK (date(study_date, '+0 days') IS study_date),
    mode TEXT NOT NULL CHECK (mode IN ('manual', 'pomodoro'))
  );
  CREATE INDEX sessions_by_day ON study_sessions(study_date);
  CREATE INDEX sessions_by_subject ON study_sessions(subject_id);
  CREATE INDEX sessions_by_task ON study_sessions(task_id);
  CREATE INDEX sessions_by_block ON study_sessions(plan_block_id);
  CREATE TABLE active_timer (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
    plan_block_id INTEGER REFERENCES plan_blocks(id) ON DELETE SET NULL,
    mode TEXT NOT NULL CHECK (mode IN ('manual', 'pomodoro')),
    started_at INTEGER NOT NULL,
    phase TEXT NOT NULL CHECK (phase IN ('focus', 'break')),
    running_since INTEGER,
    phase_end INTEGER,
    remaining_ms INTEGER CHECK (remaining_ms >= 0),
    focused_ms INTEGER NOT NULL DEFAULT 0 CHECK (focused_ms >= 0),
    focus_minutes INTEGER NOT NULL CHECK (focus_minutes BETWEEN 1 AND 180),
    break_minutes INTEGER NOT NULL CHECK (break_minutes BETWEEN 1 AND 60)
  );
  CREATE TRIGGER archive_subject_plan AFTER UPDATE OF archived_at ON subjects WHEN NEW.archived_at IS NOT NULL
  BEGIN
    UPDATE plan_blocks SET status = CASE
      WHEN study_date < date(NEW.archived_at / 1000, 'unixepoch', 'localtime') THEN 'missed' ELSE 'superseded' END
      WHERE status = 'planned' AND task_id IN (SELECT id FROM tasks WHERE subject_id = NEW.id);
  END;
  CREATE TRIGGER delete_task_plan BEFORE DELETE ON tasks
  BEGIN
    UPDATE plan_blocks SET status = 'superseded' WHERE status = 'planned' AND task_id = OLD.id;
  END;
  CREATE TRIGGER complete_task_plan AFTER UPDATE OF completed_at ON tasks
    WHEN NEW.completed_at IS NOT NULL AND OLD.completed_at IS NULL
  BEGIN
    UPDATE plan_blocks SET status = CASE
      WHEN study_date < date(NEW.completed_at / 1000, 'unixepoch', 'localtime') THEN 'missed' ELSE 'superseded' END
      WHERE status = 'planned' AND task_id = NEW.id;
  END;
  CREATE TRIGGER move_task_plan AFTER UPDATE OF subject_id ON tasks WHEN OLD.subject_id <> NEW.subject_id
  BEGIN
    UPDATE plan_blocks SET status = 'superseded' WHERE status = 'planned' AND task_id = NEW.id;
    UPDATE active_timer SET task_id = NULL, plan_block_id = NULL WHERE task_id = NEW.id;
    UPDATE study_sessions SET task_id = NULL, plan_block_id = NULL WHERE task_id = NEW.id;
  END;
`;
