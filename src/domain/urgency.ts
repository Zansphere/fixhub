import { calendarDaysBetween } from './format';

export type UrgencyKey = 'same_day' | 'undefined_day' | 'delay' | 'too_much_delay';

export interface Urgency {
  key: UrgencyKey;
  days: number;
  label: string;
  /** Short description of the colour rule, for screen readers and legends. */
  colour: 'white' | 'neutral' | 'yellow' | 'red';
  openDecision: boolean;
}

/**
 * Jobs tab colour key (SRS §6.10):
 *   White  — same day           — "Pending"
 *   Yellow — 2 to 5 days        — "Pending and delay"
 *   Red    — more than 1 week   — "Pending and too much delay"
 * Day 1 and days 6–7 are undefined in the SRS (§11.2); the demo shows a
 * neutral "Pending" treatment and lists it as an open product decision.
 */
export function urgencyFor(pendingSince: number, now: number): Urgency {
  const days = Math.max(0, calendarDaysBetween(pendingSince, now));
  if (days === 0) return { key: 'same_day', days, label: 'Pending', colour: 'white', openDecision: false };
  if (days >= 2 && days <= 5) return { key: 'delay', days, label: 'Pending and delay', colour: 'yellow', openDecision: false };
  if (days > 7) return { key: 'too_much_delay', days, label: 'Pending and too much delay', colour: 'red', openDecision: false };
  return { key: 'undefined_day', days, label: 'Pending', colour: 'neutral', openDecision: true };
}

export const daysLabel = (days: number) => (days === 0 ? 'Same day' : days === 1 ? '1 day unpaid' : `${days} days unpaid`);
