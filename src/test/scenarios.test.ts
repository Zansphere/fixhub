import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, toISODate } from '../domain/format';
import { billFor } from '../domain/pricing';
import { urgencyFor } from '../domain/urgency';
import { createDemoStore } from '../store/store';

// Seed "now" fixed to 8 AM so every slot from tomorrow onward is bookable.
const NOW = new Date(2026, 11, 8, 8, 0).getTime();
const TOMORROW = addDays(toISODate(NOW), 1);

let store: ReturnType<typeof createDemoStore>;
const s = () => store.getState();
const booking = (id: string) => s().data.bookings.find((b) => b.id === id)!;
const unwrap = <T,>(r: { ok: true; value: T } | { ok: false; error: string }): T => {
  if (!r.ok) throw new Error(r.error);
  return r.value;
};

function onboardCustomer() {
  unwrap(s().customerStartLogin('98410 23456'));
  s().customerLoggedIn();
  s().setNotificationPermission('granted');
  return unwrap(s().setPincode('600099'));
}

function draft(slotId = 's11', date = TOMORROW) {
  return { serviceId: 'svc-fan-repair', addressId: 'A-1', date, slotId, contactPhone: '9841023456' };
}

function paidBooking(slotId = 's11') {
  onboardCustomer();
  const id = unwrap(s().createBooking(draft(slotId)));
  unwrap(s().payBooking(id, 'success'));
  return id;
}

function startWork(id: string) {
  const b = booking(id);
  const tech = b.technicianId!;
  unwrap(s().acceptJob(id, tech));
  unwrap(s().markEnRoute(id, tech));
  unwrap(s().markArrived(id, tech));
  unwrap(s().verifyStartOtp(id, tech, booking(id).otps.start!.code));
  return tech;
}

beforeEach(() => {
  store = createDemoStore({ persist: false, seedNow: NOW });
  // The store clock follows Date.now(); pin it to the seed time.
  store.setState((st) => ({ data: { ...st.data, clockOffsetMs: NOW - Date.now() } }));
});

describe('onboarding & serviceability', () => {
  it('600099 reaches Home', () => {
    expect(onboardCustomer().serviceable).toBe(true);
    expect(s().data.customerSession.stage).toBe('ready');
  });

  it('unsupported pincode records Notify me demand visible to Admin', () => {
    unwrap(s().customerStartLogin('9841023456'));
    s().customerLoggedIn();
    s().setNotificationPermission('denied');
    expect(unwrap(s().setPincode('600040')).serviceable).toBe(false);
    const before = s().data.notifyMe.filter((n) => n.pincode === '600040').length;
    expect(unwrap(s().notifyMe('600040'))).toBe('saved');
    expect(s().data.notifyMe.filter((n) => n.pincode === '600040').length).toBe(before + 1);
    expect(unwrap(s().notifyMe('600040'))).toBe('already');
  });

  it('rejects invalid phone and pincode', () => {
    expect(s().customerStartLogin('12345').ok).toBe(false);
    expect(s().setPincode('06009').ok).toBe(false);
  });
});

describe('availability & payment', () => {
  it('no suitable technician blocks checkout (5–7 PM has none in 600099)', () => {
    onboardCustomer();
    expect(s().checkAvailability({ serviceId: 'svc-fan-repair', pincode: '600099', date: TOMORROW, slotId: 's17' }).available).toBe(false);
    const r = s().createBooking(draft('s17'));
    expect(r.ok).toBe(false);
  });

  it('payment failure creates neither assignment nor start OTP', () => {
    onboardCustomer();
    const id = unwrap(s().createBooking(draft()));
    unwrap(s().payBooking(id, 'failed'));
    const b = booking(id);
    expect(b.status).toBe('created');
    expect(b.code).toBeNull();
    expect(b.technicianId).toBeNull();
    expect(b.otps.start).toBeUndefined();
    unwrap(s().payBooking(id, 'incomplete'));
    expect(booking(id).status).toBe('created');
    // Retry succeeds
    unwrap(s().payBooking(id, 'success'));
    expect(booking(id).status).toBe('assigned');
  });

  it('paid booking that loses availability lands in the Admin queue', () => {
    onboardCustomer();
    const id = unwrap(s().createBooking(draft('s13')));
    unwrap(s().payBooking(id, 'success', { simulateLostAvailability: true }));
    const b = booking(id);
    expect(b.status).toBe('payment_completed');
    expect(b.code).toMatch(/^HT-\d+/);
    expect(b.needsManualAssignment).toBe(true);
    expect(b.technicianId).toBeNull();
    expect(s().data.notifications.some((n) => n.audience === 'admin' && n.bookingId === id)).toBe(true);
    // Admin override assigns despite the slot now being unavailable (warning only).
    const warnings = unwrap(s().adminAssign(id, 'T-101'));
    expect(warnings).toContain('Not available in this slot');
    expect(booking(id).status).toBe('assigned');
    expect(booking(id).assignmentMethod).toBe('admin');
    expect(booking(id).needsManualAssignment).toBe(false);
  });

  it('admin cannot assign pending or suspended technicians, or overlapping jobs', () => {
    onboardCustomer();
    const id = unwrap(s().createBooking(draft('s13')));
    unwrap(s().payBooking(id, 'success', { simulateLostAvailability: true }));
    expect(s().adminAssign(id, 'T-103').ok).toBe(false); // pending
    expect(s().adminAssign(id, 'T-104').ok).toBe(false); // suspended
  });
});

describe('assignment & technician journey', () => {
  it('successful payment confirms, assigns deterministically, tech accepts', () => {
    const id = paidBooking();
    const b = booking(id);
    expect(b.status).toBe('assigned');
    expect(b.otps.start?.code).toMatch(/^\d{4}$/);
    // least_busy: Murugan & Karthik both free tomorrow 11–1? Karthik already has HT-24050 at s11 → overlap → Murugan.
    expect(b.technicianId).toBe('T-101');
    expect(s().data.notifications.some((n) => n.audience === 'technician' && n.recipientId === 'T-101' && n.title === 'New job')).toBe(true);
    unwrap(s().acceptJob(id, 'T-101'));
    expect(booking(id).status).toBe('accepted');
  });

  it('prevents overlapping jobs: second booking in the same slot goes to the other tech', () => {
    const first = paidBooking('s09');
    const second = unwrap(s().createBooking(draft('s09')));
    unwrap(s().payBooking(second, 'success'));
    expect(booking(first).technicianId).not.toBe(booking(second).technicianId);
  });

  it('pending technician is never auto-assigned', () => {
    s().setTechApproval('T-101', 'suspended');
    s().setTechApproval('T-102', 'suspended');
    onboardCustomer();
    expect(s().checkAvailability({ serviceId: 'svc-fan-repair', pincode: '600099', date: TOMORROW, slotId: 's09' }).available).toBe(false);
  });

  it('issue details after payment reach the technician view', () => {
    const id = paidBooking();
    unwrap(s().saveIssueDetails(id, { description: 'Fan hums but does not spin', tags: ['Fan not spinning'], photos: [], video: { name: 'fan.mp4', sizeMB: 4.2, durationSec: 12 } }));
    expect(booking(id).issue?.description).toBe('Fan hums but does not spin');
    expect(s().data.notifications.some((n) => n.recipientId === 'T-101' && n.title.startsWith('Issue details'))).toBe(true);
  });

  it('issue details are refused before payment', () => {
    onboardCustomer();
    const id = unwrap(s().createBooking(draft()));
    expect(s().saveIssueDetails(id, { description: 'x', tags: [], photos: [], video: null }).ok).toBe(false);
  });
});

describe('OTP verification', () => {
  it('wrong start OTP leaves state unchanged', () => {
    const id = paidBooking();
    const tech = booking(id).technicianId!;
    unwrap(s().acceptJob(id, tech));
    unwrap(s().markEnRoute(id, tech));
    unwrap(s().markArrived(id, tech));
    const r = s().verifyStartOtp(id, tech, '0000');
    expect(r.ok).toBe(false);
    expect(booking(id).status).toBe('arrived');
    expect(booking(id).otps.start?.failedAttempts).toBe(1);
  });

  it('wrong completion OTP leaves state unchanged; start/completion codes differ', () => {
    const id = paidBooking();
    const tech = startWork(id);
    unwrap(s().completeWork(id, tech));
    const b = booking(id);
    expect(b.status).toBe('awaiting_completion');
    expect(b.otps.completion!.code).not.toBe(b.otps.start!.code);
    expect(s().verifyCompletionOtp(id, tech, b.otps.start!.code).ok).toBe(false);
    expect(booking(id).status).toBe('awaiting_completion');
  });
});

describe('additional charges & collection', () => {
  it('charge needs positive amount and reason', () => {
    const id = paidBooking();
    const tech = startWork(id);
    expect(s().sendCharge(id, tech, 0, 'Bearing').ok).toBe(false);
    expect(s().sendCharge(id, tech, 150, ' ').ok).toBe(false);
  });

  it('rejecting a charge keeps the base-price bill and still needs completion OTP', () => {
    const id = paidBooking();
    const tech = startWork(id);
    unwrap(s().sendCharge(id, tech, 150, 'Replace capacitor'));
    expect(booking(id).status).toBe('charge_pending');
    expect(s().completeWork(id, tech).ok).toBe(false);
    unwrap(s().respondCharge(id, false));
    expect(billFor(booking(id)).total).toBe(249);
    unwrap(s().completeWork(id, tech));
    expect(booking(id).status).toBe('awaiting_completion');
    unwrap(s().verifyCompletionOtp(id, tech, booking(id).otps.completion!.code));
    expect(booking(id).status).toBe('completed');
  });

  it('approving updates the bill; unpaid at completion → Pending Collection → online path', () => {
    const id = paidBooking();
    const tech = startWork(id);
    unwrap(s().sendCharge(id, tech, 150, 'Replace capacitor'));
    unwrap(s().respondCharge(id, true));
    const bill = billFor(booking(id));
    expect(bill.total).toBe(399);
    expect(bill.due).toBe(150);
    unwrap(s().completeWork(id, tech));
    expect(unwrap(s().verifyCompletionOtp(id, tech, booking(id).otps.completion!.code))).toBe('pending_collection');
    expect(booking(id).pendingSince).not.toBeNull();
    expect(urgencyFor(booking(id).pendingSince!, s().now()).key).toBe('same_day');

    // Collection OTP can't be verified before payment / cash confirmation.
    expect(s().verifyCollectionOtp(id, tech, '1234').ok).toBe(false);
    unwrap(s().requestCollection(id, tech));
    unwrap(s().payCharge(id, 'success'));
    // Online payment alone does not close the job.
    expect(booking(id).status).toBe('pending_collection');
    expect(s().verifyCollectionOtp(id, tech, '0000').ok).toBe(false);
    expect(booking(id).status).toBe('pending_collection');
    unwrap(s().verifyCollectionOtp(id, tech, booking(id).otps.collection!.code));
    expect(booking(id).status).toBe('completed');
    expect(booking(id).charge?.paymentStatus).toBe('settled');
    unwrap(s().rateBooking(id, 5, 'Great'));
    expect(booking(id).rating?.stars).toBe(5);
  });

  it('cash path closes only after collection OTP', () => {
    const id = 'b-seed-2'; // Priya's pending ₹180
    unwrap(s().confirmCashReceived(id, 'T-101'));
    expect(booking(id).status).toBe('pending_collection');
    expect(booking(id).charge?.paymentStatus).toBe('cash_awaiting_otp');
    expect(s().verifyCollectionOtp(id, 'T-101', '0000').ok).toBe(false);
    expect(booking(id).status).toBe('pending_collection');
    unwrap(s().verifyCollectionOtp(id, 'T-101', booking(id).otps.collection!.code));
    expect(booking(id).status).toBe('completed');
    expect(booking(id).payments.some((p) => p.method === 'cash' && p.amount === 180)).toBe(true);
  });

  it('paying an approved charge before completion closes the job directly', () => {
    const id = paidBooking();
    const tech = startWork(id);
    unwrap(s().sendCharge(id, tech, 100, 'New regulator'));
    unwrap(s().respondCharge(id, true));
    unwrap(s().payCharge(id, 'success'));
    unwrap(s().completeWork(id, tech));
    expect(unwrap(s().verifyCompletionOtp(id, tech, booking(id).otps.completion!.code))).toBe('completed');
  });
});

describe('pending-collection urgency colours', () => {
  const day = 86_400_000;
  it('follows the SRS key with neutral gaps', () => {
    const now = NOW;
    expect(urgencyFor(now, now).colour).toBe('white');
    expect(urgencyFor(now - 1 * day, now).colour).toBe('neutral');
    expect(urgencyFor(now - 2 * day, now).colour).toBe('yellow');
    expect(urgencyFor(now - 5 * day, now).colour).toBe('yellow');
    expect(urgencyFor(now - 6 * day, now).colour).toBe('neutral');
    expect(urgencyFor(now - 7 * day, now).colour).toBe('neutral');
    expect(urgencyFor(now - 8 * day, now).colour).toBe('red');
  });
});
