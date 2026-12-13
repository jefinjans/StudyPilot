import type { SQLiteDatabase } from 'expo-sqlite';
import { useState } from 'react';

import { Choices, Field } from '@/components/Controls';
import { Editor } from '@/components/Editor';
import {
  type Chapter, type Coursework, type Exam, type Subject, type Task, type Topic,
  difficulties, priorities, saveChapter, saveExam, saveSubject, saveTask, saveTopic, subjectColors,
} from '@/db/repositories/coursework';

type EditProps = {
  close: () => void;
  mutate: <R>(write: (db: SQLiteDatabase) => Promise<R>) => Promise<R>;
};

const numbered = (labels: string[]) => labels.map((label, index) => ({ label, value: index + 1 }));
const colorOptions = subjectColors.map((value, index) => ({
  label: ['Green', 'Blue', 'Purple', 'Coral', 'Gold', 'Teal'][index], value,
}));

export function SubjectEditor({ close, mutate, subject }: EditProps & { subject?: Subject }) {
  const [name, setName] = useState(subject?.name ?? '');
  const [color, setColor] = useState(subject?.color ?? subjectColors[0]);
  const [priority, setPriority] = useState(subject?.priority ?? 2);
  return (
    <Editor title={subject ? 'Edit subject' : 'New subject'} onClose={close} onSave={() => mutate(db => saveSubject(db, { name, color, priority }, subject?.id))}>
      <Field label="Subject name" value={name} onChangeText={setName} maxLength={80} />
      <Choices label="Colour" value={color} options={colorOptions} onChange={setColor} />
      <Choices label="Priority" value={priority} options={numbered(priorities)} onChange={setPriority} />
    </Editor>
  );
}

type Content =
  | { kind: 'chapter'; subject: number; entry?: Chapter }
  | { kind: 'topic'; chapter: Chapter; entry?: Topic }
  | { kind: 'exam'; subject: number; entry?: Exam };

export function ContentEditor({ close, mutate, content }: EditProps & { content: Content }) {
  const [title, setTitle] = useState(content.entry?.title ?? '');
  const [date, setDate] = useState(content.kind === 'exam' ? content.entry?.exam_date ?? '' : '');
  const [difficulty, setDifficulty] = useState(content.kind === 'topic' ? content.entry?.difficulty ?? 2 : 2);

  function save(db: SQLiteDatabase) {
    switch (content.kind) {
      case 'chapter': return saveChapter(db, content.subject, title, content.entry?.id);
      case 'topic': return saveTopic(db, content.chapter, title, difficulty, content.entry?.id);
      case 'exam': return saveExam(db, content.subject, title, date.trim(), content.entry?.id);
    }
  }

  return (
    <Editor title={`${content.entry ? 'Edit' : 'New'} ${content.kind}`} onClose={close} onSave={() => mutate(save)}>
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={120} />
      {content.kind === 'exam' && <Field label="Exam date (YYYY-MM-DD)" value={date} onChangeText={setDate} placeholder="2027-01-20" maxLength={10} />}
      {content.kind === 'topic' && <Choices label="Difficulty" value={difficulty} options={numbered(difficulties)} onChange={setDifficulty} />}
    </Editor>
  );
}

export function TaskEditor({ close, mutate, data, subject, task }: EditProps & { data: Coursework; subject: number; task?: Task }) {
  const [subjectId, setSubjectId] = useState(subject);
  const [topic, setTopic] = useState(task?.topic_id ?? 0);
  const [title, setTitle] = useState(task?.title ?? '');
  const [kind, setKind] = useState<Task['kind']>(task?.kind ?? 'study');
  const [due, setDue] = useState(task?.due_date ?? '');
  const [minutes, setMinutes] = useState(String(task?.estimated_minutes ?? 30));
  const [priority, setPriority] = useState(task?.priority ?? 2);
  const topics = data.topics.filter(item => item.subject_id === subjectId);

  return (
    <Editor title={task ? 'Edit or reschedule task' : 'New task'} onClose={close} onSave={() => mutate(db => saveTask(db, {
      subject_id: subjectId, topic_id: topic || null, title, kind, due_date: due.trim() || null, estimated_minutes: minutes, priority,
    }, task?.id))}>
      <Field label="Task title" value={title} onChangeText={setTitle} maxLength={120} />
      <Choices label="Subject" value={subjectId}
        options={data.subjects.filter(item => item.archived_at === null).map(item => ({ label: item.name, value: item.id }))}
        onChange={value => { setSubjectId(value); setTopic(0); }} />
      {topics.length > 0 && <Choices label="Topic" value={topic}
        options={[{ label: 'No topic', value: 0 }, ...topics.map(item => ({ label: item.title, value: item.id }))]} onChange={setTopic} />}
      <Choices<Task['kind']> label="Type" value={kind} options={[{ label: 'Study', value: 'study' }, { label: 'Assignment', value: 'assignment' }]} onChange={setKind} />
      <Field label="Due date (YYYY-MM-DD, optional)" value={due} onChangeText={setDue} placeholder="2027-01-20" maxLength={10} />
      <Field label="Estimated minutes" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" maxLength={4} />
      <Choices label="Priority" value={priority} options={numbered(priorities)} onChange={setPriority} />
    </Editor>
  );
}
