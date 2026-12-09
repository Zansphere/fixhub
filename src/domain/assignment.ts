import { OCCUPYING } from './machine';
import type { AssignmentRule, Booking, Config, SlotId, Technician } from './types';

export interface SlotRequest {
  serviceId: string;
  pincode: string;
  date: string;
  slotId: SlotId;
  /** Ignore this booking when checking overlaps (re-assignment). */
  excludeBookingId?: string;
}

export type IneligibleReason =
  | 'not_approved'
  | 'suspended'
  | 'offline'
  | 'no_specialty'
  | 'outside_area'
  | 'slot_unavailable'
  | 'overlapping_job';

export const REASON_LABELS: Record<IneligibleReason, string> = {
  not_approved: 'Awaiting Admin approval',
  suspended: 'Suspended',
  offline: 'Offline (not taking jobs)',
  no_specialty: 'Service not in specialties',
  outside_area: 'Outside preferred areas',
  slot_unavailable: 'Not available in this slot',
  overlapping_job: 'Already has a job in this slot',
};

export function techSlotsOn(t: Technician, date: string): SlotId[] {
  return t.dateOverrides[date] ?? t.weeklySlots;
}

export function hasOverlap(t: Technician, req: SlotRequest, bookings: Booking[]): boolean {
  return bookings.some(
    (b) =>
      b.id !== req.excludeBookingId &&
      b.technicianId === t.id &&
      b.date === req.date &&
      b.slotId === req.slotId &&
      OCCUPYING.includes(b.status),
  );
}

/** FR-8.2 / BR-1..BR-3: every reason a technician cannot take this slot. */
export function ineligibility(t: Technician, req: SlotRequest, bookings: Booking[]): IneligibleReason[] {
  const reasons: IneligibleReason[] = [];
  if (t.approval === 'pending') reasons.push('not_approved');
  if (t.approval === 'suspended') reasons.push('suspended');
  if (!t.online) reasons.push('offline');
  if (!t.services.includes(req.serviceId)) reasons.push('no_specialty');
  if (!t.areas.includes(req.pincode)) reasons.push('outside_area');
  if (!techSlotsOn(t, req.date).includes(req.slotId)) reasons.push('slot_unavailable');
  if (hasOverlap(t, req, bookings)) reasons.push('overlapping_job');
  return reasons;
}

export function eligibleTechnicians(techs: Technician[], req: SlotRequest, bookings: Booking[]): Technician[] {
  return techs.filter((t) => ineligibility(t, req, bookings).length === 0);
}

const jobsOn = (t: Technician, date: string, bookings: Booking[]) =>
  bookings.filter((b) => b.technicianId === t.id && b.date === date && OCCUPYING.includes(b.status)).length;

/**
 * Deterministic pick among eligible technicians (FR-8.9). The rule is
 * configurable in Admin → Settings so the business can choose its own.
 */
export function pickTechnician(
  eligible: Technician[],
  req: SlotRequest,
  bookings: Booking[],
  rule: AssignmentRule,
): Technician | null {
  if (eligible.length === 0) return null;
  const byId = (a: Technician, b: Technician) => a.id.localeCompare(b.id);
  const sorted = [...eligible].sort((a, b) => {
    if (rule === 'roster_order') return byId(a, b);
    const load = jobsOn(a, req.date, bookings) - jobsOn(b, req.date, bookings);
    const rating = b.rating - a.rating;
    if (rule === 'least_busy') return load || rating || byId(a, b);
    return rating || load || byId(a, b);
  });
  return sorted[0]!;
}

export function isSlotBookable(config: Config, date: string, slotId: SlotId, now: number): boolean {
  const slot = config.slots.find((s) => s.id === slotId);
  if (!slot || !slot.enabled) return false;
  const [h, m] = slot.start.split(':').map(Number);
  const [y, mo, d] = date.split('-').map(Number);
  const start = new Date(y, mo - 1, d, h, m).getTime();
  return start - now >= config.minLeadMinutes * 60_000;
}
