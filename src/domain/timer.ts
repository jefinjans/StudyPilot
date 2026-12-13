export type TimerMode = 'manual' | 'pomodoro';
export type TimerState = {
  mode: TimerMode; started_at: number; phase: 'focus' | 'break'; running_since: number | null;
  phase_end: number | null; remaining_ms: number | null; focused_ms: number;
  focus_minutes: number; break_minutes: number;
};
const minute = 60_000;

export function newTimer(mode: TimerMode, now: number, focusMinutes: number, breakMinutes: number): TimerState {
  return {
    mode, started_at: now, phase: 'focus', running_since: now, phase_end: mode === 'pomodoro' ? now + focusMinutes * minute : null,
    remaining_ms: null, focused_ms: 0, focus_minutes: focusMinutes, break_minutes: breakMinutes,
  };
}

export function settleTimer<T extends TimerState>(timer: T, now: number): T {
  if (timer.phase_end === null || now < timer.phase_end) return timer;
  if (timer.phase === 'focus') {
    const ended = timer.phase_end;
    const breakEnds = ended + timer.break_minutes * minute;
    const next = {
      ...timer, phase: 'break' as const, running_since: ended, phase_end: breakEnds,
      focused_ms: timer.focused_ms + Math.max(0, ended - (timer.running_since ?? ended)),
    };
    if (now < breakEnds) return next;
    return { ...next, phase: 'focus', running_since: null, phase_end: null, remaining_ms: timer.focus_minutes * minute };
  }
  return { ...timer, phase: 'focus', running_since: null, phase_end: null, remaining_ms: timer.focus_minutes * minute };
}

export function focusedMilliseconds(timer: TimerState, now: number) {
  const current = settleTimer(timer, now);
  return current.focused_ms + (current.phase === 'focus' && current.running_since !== null
    ? Math.max(0, now - current.running_since) : 0);
}

export function timerDisplay(timer: TimerState, now: number) {
  const current = settleTimer(timer, now);
  const running = current.running_since !== null;
  const milliseconds = current.mode === 'manual' ? focusedMilliseconds(current, now)
    : current.phase_end === null ? current.remaining_ms ?? 0 : Math.max(0, current.phase_end - now);
  return { phase: current.phase, running, seconds: current.mode === 'manual' ? Math.floor(milliseconds / 1000) : Math.ceil(milliseconds / 1000) };
}

export function pauseTimer<T extends TimerState>(timer: T, now: number): T {
  const current = settleTimer(timer, now);
  if (current.running_since === null) return current;
  return {
    ...current, running_since: null, remaining_ms: current.phase_end === null ? null : Math.max(0, current.phase_end - now),
    phase_end: null, focused_ms: focusedMilliseconds(current, now),
  };
}

export function resumeTimer<T extends TimerState>(timer: T, now: number): T {
  const current = settleTimer(timer, now);
  if (current.running_since !== null) return current;
  return {
    ...current, running_since: now, remaining_ms: null,
    phase_end: current.mode === 'manual' ? null : now + (current.remaining_ms ?? current.focus_minutes * minute),
  };
}

export function skipBreak<T extends TimerState>(timer: T, now: number): T {
  const current = settleTimer(timer, now);
  if (current.phase !== 'break') return current;
  return { ...current, phase: 'focus', running_since: null, phase_end: null, remaining_ms: current.focus_minutes * minute };
}

export function timerLabel(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60].map(value => String(value).padStart(2, '0'));
  return hours ? `${hours}:${parts.join(':')}` : parts.join(':');
}
