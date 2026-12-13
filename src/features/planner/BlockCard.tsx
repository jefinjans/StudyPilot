import { useRouter } from 'expo-router';

import { Action, Card, Muted, Row, Title } from '@/components/Controls';
import type { Task } from '@/db/repositories/coursework';
import { type Block, isMissed } from '@/db/repositories/planner';
import { dayLabel, minutesLabel } from '@/domain/calendar';

export function BlockCard({ block, today, task, subject, moved, busy, onComplete, onMove }: {
  block: Block; today: string; task?: Task; subject?: string; moved?: boolean; busy?: boolean;
  onComplete?: () => void; onMove?: () => void;
}) {
  const router = useRouter();
  const missed = isMissed(block, today);
  const available = !!task && task.completed_at === null && (block.status === 'planned' || missed);
  const status = missed ? (moved ? 'Missed · replanned' : 'Missed') : block.status === 'completed' ? 'Block complete' : 'Planned';
  return (
    <Card>
      <Title>{task?.title ?? block.title}</Title>
      <Muted>{[subject, minutesLabel(block.planned_minutes), missed ? dayLabel(block.study_date) : undefined, status].filter(Boolean).join(' · ')}</Muted>
      {available && <Row>
        {block.study_date === today && block.status === 'planned' &&
          <Action label="Focus" disabled={busy} onPress={() => router.navigate({ pathname: '/focus', params: { block: String(block.id) } })} />}
        {block.study_date <= today && onComplete && <Action label="Mark block done" disabled={busy} onPress={onComplete} />}
        {onMove && !(missed && moved) && <Action label="Move" disabled={busy} onPress={onMove} />}
      </Row>}
    </Card>
  );
}
