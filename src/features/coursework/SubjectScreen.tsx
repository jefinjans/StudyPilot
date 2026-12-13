import { type ComponentProps, useState } from 'react';
import { Alert, View } from 'react-native';

import { Action, Card, controlStyles, DataStatus, Muted, Notice, Row, Title } from '@/components/Controls';
import { Screen, ScreenHeading } from '@/components/Screen';
import {
  type Subject, type Task, difficulties, priorities, readCoursework, removeChapter, removeExam,
  removeSubject, removeTask, removeTopic, restoreSubject, setTaskCompletion, setTopicCompletion,
} from '@/db/repositories/coursework';
import { dayKey, dayLabel } from '@/domain/calendar';
import { useClock } from '@/hooks/useClock';
import { errorMessage, useLocalData } from '@/hooks/useLocalData';

import { ContentEditor, SubjectEditor, TaskEditor } from './Editors';
import { TaskCard } from './TaskCard';

type Edit =
  | { type: 'subject'; subject?: Subject }
  | { type: 'content'; content: ComponentProps<typeof ContentEditor>['content'] }
  | { type: 'task'; subject: number; task?: Task };

export function SubjectScreen() {
  const { data, loadError, reload, mutate, saving } = useLocalData(readCoursework);
  const [selected, setSelected] = useState<number | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  const today = dayKey(new Date(useClock()));

  function act(work: () => Promise<unknown>) {
    setFault(null);
    void work().catch(error => setFault(errorMessage(error)));
  }

  function confirm(title: string, message: string, work: () => Promise<unknown>) {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => act(work) },
    ]);
  }

  if (!data) return <Screen><ScreenHeading title="Subjects" /><DataStatus error={loadError} retry={() => { void reload(); }} /></Screen>;
  const subject = data.subjects.find(item => item.id === selected && item.archived_at === null);
  const active = data.subjects.filter(item => item.archived_at === null);
  const archived = data.subjects.filter(item => item.archived_at !== null);
  const editorProps = { close: () => setEdit(null), mutate };

  return (
    <Screen>
      {subject && <Action label="All subjects" onPress={() => { setSelected(null); setFault(null); }} />}
      <ScreenHeading title={subject?.name ?? 'Subjects'} description={subject ? `${priorities[subject.priority - 1]} priority` : 'Organize coursework, exams, and study tasks.'} />
      <Notice message={fault ?? loadError} />
      {!subject && <>
        <Action label="Add subject" variant="primary" onPress={() => setEdit({ type: 'subject' })} />
        {active.length === 0 && <Card><Title>No subjects yet</Title><Muted>Add a course to organize its chapters, assignments, and exams.</Muted></Card>}
        {active.map(item => {
          const topics = data.topics.filter(topic => topic.subject_id === item.id);
          const pending = data.tasks.filter(task => task.subject_id === item.id && task.completed_at === null).length;
          return <Card key={item.id}>
            <Row><View style={[controlStyles.dot, { backgroundColor: item.color }]} /><Title>{item.name}</Title></Row>
            <Muted>{topics.filter(topic => topic.completed_at !== null).length}/{topics.length} topics complete · {pending} open tasks</Muted>
            <Action label="Open subject" onPress={() => { setFault(null); setSelected(item.id); }} />
          </Card>;
        })}
        {archived.length > 0 && <Title>Archived subjects</Title>}
        {archived.map(item => <Card key={item.id}><Title>{item.name}</Title><Action label="Restore" disabled={saving} onPress={() => act(() => mutate(db => restoreSubject(db, item.id)))} /></Card>)}
      </>}
      {subject && <>
        <Row>
          <Action label="Edit subject" onPress={() => setEdit({ type: 'subject', subject })} />
          <Action label="Remove subject" variant="danger" disabled={saving} onPress={() => confirm(
            'Remove this subject?', 'Subjects with tasks or study history are archived. An unused subject and its coursework are deleted.',
            () => mutate(db => removeSubject(db, subject.id)),
          )} />
        </Row>
        <Row><Title>Tasks</Title><Action label="Add task" onPress={() => setEdit({ type: 'task', subject: subject.id })} /></Row>
        {data.tasks.filter(task => task.subject_id === subject.id).map(task => (
          <TaskCard key={task.id} task={task} today={today} busy={saving} topic={data.topics.find(topic => topic.id === task.topic_id)?.title}
            onToggle={() => act(() => mutate(db => setTaskCompletion(db, task.id, task.completed_at === null)))}
            onEdit={() => setEdit({ type: 'task', subject: subject.id, task })}
            onDelete={() => confirm('Delete this task?', 'Recorded study time is kept in your history.', () => mutate(db => removeTask(db, task.id)))} />
        ))}
        {!data.tasks.some(task => task.subject_id === subject.id) && <Muted>No tasks yet.</Muted>}
        <Row><Title>Exams</Title><Action label="Add exam" onPress={() => setEdit({ type: 'content', content: { kind: 'exam', subject: subject.id } })} /></Row>
        {data.exams.filter(exam => exam.subject_id === subject.id).map(exam => (
          <Card key={exam.id}><Title>{exam.title}</Title><Muted>{dayLabel(exam.exam_date)}</Muted><Row>
            <Action label="Edit" onPress={() => setEdit({ type: 'content', content: { kind: 'exam', subject: subject.id, entry: exam } })} />
            <Action label="Delete" variant="danger" disabled={saving} onPress={() => confirm('Delete this exam?', 'The date will be removed from your planner.', () => mutate(db => removeExam(db, exam.id)))} />
          </Row></Card>
        ))}
        {!data.exams.some(exam => exam.subject_id === subject.id) && <Muted>No exams yet.</Muted>}
        <Row><Title>Chapters and topics</Title><Action label="Add chapter" onPress={() => setEdit({ type: 'content', content: { kind: 'chapter', subject: subject.id } })} /></Row>
        {data.chapters.filter(chapter => chapter.subject_id === subject.id).map(chapter => (
          <Card key={chapter.id}>
            <Title>{chapter.title}</Title>
            <Row>
              <Action label="Add topic" onPress={() => setEdit({ type: 'content', content: { kind: 'topic', chapter } })} />
              <Action label="Edit chapter" onPress={() => setEdit({ type: 'content', content: { kind: 'chapter', subject: subject.id, entry: chapter } })} />
              <Action label="Delete chapter" variant="danger" disabled={saving} onPress={() => confirm('Delete this chapter?', 'Its topics are removed. Linked tasks stay available.', () => mutate(db => removeChapter(db, chapter.id)))} />
            </Row>
            {data.topics.filter(topic => topic.chapter_id === chapter.id).map(topic => (
              <View key={topic.id} style={controlStyles.group}>
                <Title>{topic.title}</Title>
                <Muted>{difficulties[topic.difficulty - 1]} · {topic.completed_at === null ? 'Open' : 'Complete'}</Muted>
                <Row>
                  <Action label={topic.completed_at === null ? 'Complete topic' : 'Reopen topic'} disabled={saving}
                    onPress={() => act(() => mutate(db => setTopicCompletion(db, topic.id, topic.completed_at === null)))} />
                  <Action label="Edit topic" onPress={() => setEdit({ type: 'content', content: { kind: 'topic', chapter, entry: topic } })} />
                  <Action label="Delete topic" variant="danger" disabled={saving} onPress={() => confirm('Delete this topic?', 'Linked tasks stay available.', () => mutate(db => removeTopic(db, topic.id)))} />
                </Row>
              </View>
            ))}
          </Card>
        ))}
        {!data.chapters.some(chapter => chapter.subject_id === subject.id) && <Muted>No chapters yet.</Muted>}
      </>}
      {edit?.type === 'subject' && <SubjectEditor {...editorProps} subject={edit.subject} />}
      {edit?.type === 'content' && <ContentEditor {...editorProps} content={edit.content} />}
      {edit?.type === 'task' && <TaskEditor {...editorProps} data={data} subject={edit.subject} task={edit.task} />}
    </Screen>
  );
}
