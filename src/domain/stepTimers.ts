/** A cooking time mentioned in a recipe step, e.g. "35–40 percig" → 35..40 minutes. */
export interface StepTimer {
  minMinutes: number;
  maxMinutes: number;
  /** The matched text, for the button label. */
  text: string;
}

const MINUTES = /(\d+)(?:\s*[–-]\s*(\d+))?\s*perc/gi;
const HOURS = /(\d+(?:[,.]\d+)?)\s*órá?/gi;

/** Timers found in a step ("10 percig pihentetjük", "1 óra"); at most three. */
export function findStepTimers(step: string): StepTimer[] {
  const out: StepTimer[] = [];
  for (const m of step.matchAll(MINUTES)) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (a > 0 && a <= 600) out.push({ minMinutes: Math.min(a, b), maxMinutes: Math.max(a, b), text: m[0] });
  }
  for (const m of step.matchAll(HOURS)) {
    const h = Number(m[1]!.replace(',', '.'));
    if (h > 0 && h <= 24) out.push({ minMinutes: Math.round(h * 60), maxMinutes: Math.round(h * 60), text: m[0] });
  }
  return out.slice(0, 3);
}

/** mm:ss (or h:mm:ss) for a countdown. */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}
