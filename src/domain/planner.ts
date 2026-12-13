import { addDays } from './calendar.ts';

export type Candidate = {
  id: number; title: string; minutes: number; taskPriority: number; subjectPriority: number;
  difficulty: number; due: string | null; exam: string | null;
};
export type Capacity = { day: string; minutes: number };
export type SuggestedBlock = { taskId: number; title: string; day: string; minutes: number };
export type Unallocated = { taskId: number; title: string; minutes: number; reason: 'deadline' | 'capacity' };
export type StudyPlan = { blocks: SuggestedBlock[]; unallocated: Unallocated[] };

export function effectiveDue(task: Candidate) {
  const examCutoff = task.exam ? addDays(task.exam, -1) : null;
  return task.due && examCutoff ? (task.due < examCutoff ? task.due : examCutoff) : task.due ?? examCutoff;
}

const priorityScore = (task: Candidate) => task.taskPriority * 4 + task.subjectPriority * 2 + task.difficulty;
const MAX_BLOCK_MINUTES = 50;

export function generatePlan(tasks: Candidate[], capacity: Capacity[], today: string): StudyPlan {
  const days = capacity.map(day => ({ ...day })).sort((a, b) => a.day.localeCompare(b.day));
  const blocks: SuggestedBlock[] = [];
  const unallocated: Unallocated[] = [];
  const candidates = tasks.filter(task => task.minutes > 0)
    .map(task => ({ ...task, cutoff: effectiveDue(task) }))
    .sort((a, b) => {
      // Protect time for deadlines that can still be met, then work through overdue and undated tasks.
      const tier = (cutoff: string | null) => cutoff === null ? 2 : cutoff < today ? 1 : 0;
      return tier(a.cutoff) - tier(b.cutoff) || (a.cutoff ?? '').localeCompare(b.cutoff ?? '')
        || priorityScore(b) - priorityScore(a) || a.id - b.id;
    });

  for (const task of candidates) {
    let remaining = task.minutes;
    const cutoff = task.cutoff;
    for (const day of days) {
      if (!remaining) break;
      if (cutoff && cutoff >= today && day.day > cutoff) break;
      while (remaining > 0 && day.minutes > 0) {
        const minutes = Math.min(remaining, day.minutes, MAX_BLOCK_MINUTES);
        blocks.push({ taskId: task.id, title: task.title, day: day.day, minutes });
        day.minutes -= minutes;
        remaining -= minutes;
      }
    }
    if (remaining > 0) {
      const lastDay = days.at(-1)?.day;
      const deadline = !!cutoff && cutoff >= today && !!lastDay && cutoff <= lastDay;
      unallocated.push({ taskId: task.id, title: task.title, minutes: remaining, reason: deadline ? 'deadline' : 'capacity' });
    }
  }
  return { blocks, unallocated };
}
