export const versionOne = `
  CREATE TABLE subjects (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 80),
    color TEXT NOT NULL CHECK (
      length(color) = 7 AND substr(color, 1, 1) = '#'
      AND substr(color, 2) NOT GLOB '*[^0-9A-Fa-f]*'
    ),
    priority INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
    archived_at INTEGER
  );

  CREATE TABLE chapters (
    id INTEGER PRIMARY KEY,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
    sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    UNIQUE (id, subject_id)
  );
  CREATE INDEX chapters_by_subject ON chapters(subject_id, sort_order);

  CREATE TABLE topics (
    id INTEGER PRIMARY KEY,
    chapter_id INTEGER NOT NULL,
    subject_id INTEGER NOT NULL,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
    difficulty INTEGER NOT NULL DEFAULT 2 CHECK (difficulty BETWEEN 1 AND 3),
    completed_at INTEGER,
    UNIQUE (id, subject_id),
    FOREIGN KEY (chapter_id, subject_id) REFERENCES chapters(id, subject_id) ON DELETE CASCADE
  );
  CREATE INDEX topics_by_chapter ON topics(chapter_id, subject_id);

  CREATE TABLE exams (
    id INTEGER PRIMARY KEY,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
    exam_date TEXT NOT NULL CHECK (date(exam_date, '+0 days') IS exam_date)
  );
  CREATE INDEX exams_by_date ON exams(exam_date);
  CREATE INDEX exams_by_subject ON exams(subject_id);

  CREATE TABLE tasks (
    id INTEGER PRIMARY KEY,
    subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    topic_id INTEGER,
    title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
    kind TEXT NOT NULL DEFAULT 'study' CHECK (kind IN ('study', 'assignment')),
    due_date TEXT CHECK (date(due_date, '+0 days') IS due_date),
    estimated_minutes INTEGER NOT NULL CHECK (estimated_minutes > 0),
    priority INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
    completed_at INTEGER,
    FOREIGN KEY (topic_id, subject_id) REFERENCES topics(id, subject_id)
  );
  CREATE INDEX tasks_by_subject ON tasks(subject_id);
  CREATE INDEX tasks_by_topic ON tasks(topic_id, subject_id);
  CREATE INDEX open_tasks_by_due_date ON tasks(due_date) WHERE completed_at IS NULL;

  CREATE TABLE settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    theme TEXT NOT NULL DEFAULT 'system' CHECK (theme IN ('system', 'light', 'dark')),
    focus_minutes INTEGER NOT NULL DEFAULT 25 CHECK (focus_minutes BETWEEN 1 AND 180),
    break_minutes INTEGER NOT NULL DEFAULT 5 CHECK (break_minutes BETWEEN 1 AND 60)
  );
  INSERT INTO settings (id) VALUES (1);
`;
