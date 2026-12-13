import { Action, Card, Muted, Row, Title } from '@/components/Controls';
import { type Task, priorities } from '@/db/repositories/coursework';
import { dayLabel, minutesLabel } from '@/domain/calendar';

export function TaskCard({ task, today, subject, topic, onToggle, onEdit, onDelete, busy }: {
  task: Task; today: string; subject?: string; topic?: string; onToggle?: () => void;
  onEdit?: () => void; onDelete?: () => void; busy?: boolean;
}) {
  const complete = task.completed_at !== null;
  const overdue = !complete && !!task.due_date && task.due_date < today;
  return (
    <Card>
      <Title>{task.title}</Title>
      <Muted>{[subject, topic, task.kind === 'assignment' ? 'Assignment' : 'Study', minutesLabel(task.estimated_minutes), priorities[task.priority - 1]].filter(Boolean).join(' · ')}</Muted>
      <Muted>{complete ? 'Completed' : task.due_date ? `${overdue ? 'Overdue' : 'Due'} ${dayLabel(task.due_date)}` : 'No deadline'}</Muted>
      {(onToggle || onEdit || onDelete) && <Row>
        {onToggle && <Action label={complete ? 'Reopen' : 'Complete task'} disabled={busy} onPress={onToggle} />}
        {onEdit && <Action label="Edit" disabled={busy} onPress={onEdit} />}
        {onDelete && <Action label="Delete" variant="danger" disabled={busy} onPress={onDelete} />}
      </Row>}
    </Card>
  );
}
