import { useStore } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { createStore, type StoreApi } from 'zustand/vanilla';
import {
  eligibleTechnicians,
  ineligibility,
  isSlotBookable,
  pickTechnician,
  REASON_LABELS,
  techSlotsOn,
  type SlotRequest,
} from '../domain/assignment';
import { formatINR, isValidIndianMobile, isValidPincode, normalisePhone, toISODate } from '../domain/format';
import {
  ADMIN_CANCELLABLE,
  canTransition,
  CUSTOMER_CANCELLABLE,
  REASSIGNABLE,
  STATUS_META,
} from '../domain/machine';
import { round2, taxFor } from '../domain/pricing';
import { createSeed, DATA_VERSION, type DemoData } from '../domain/seed';
import type {
  Actor,
  Address,
  ApprovalStatus,
  AreaStatus,
  AppNotification,
  Audience,
  Booking,
  BookingEvent,
  BookingStatus,
  Category,
  Config,
  IssueDetails,
  OtpType,
  Result,
  Service,
  ServiceArea,
  SlotId,
  Technician,
} from '../domain/types';
import { otpService } from '../services';

// ---------------------------------------------------------------------------
// Helpers operating on a mutable draft of DemoData
// ---------------------------------------------------------------------------

const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: string): Result<never> => ({ ok: false, error });

let idCounter = 0;
const uid = (p: string) => `${p}-${Date.now().toString(36)}${(++idCounter).toString(36)}`;

export const nowOf = (d: Pick<DemoData, 'clockOffsetMs'>) => Date.now() + d.clockOffsetMs;

const techName = (d: DemoData, id: string | null) => d.technicians.find((t) => t.id === id)?.name ?? 'Technician';
const firstName = (name: string) => name.split(' ')[0];
const ref = (b: Booking) => b.code ?? 'Unpaid booking';
const svcName = (d: DemoData, b: Booking) => d.config.services.find((s) => s.id === b.serviceId)?.name ?? 'Service';

function addEvent(d: DemoData, b: Booking, actor: Actor, label: string, tone?: BookingEvent['tone'], detail?: string) {
  b.events.push({ id: uid('ev'), at: nowOf(d), actor, label, tone, detail });
}

function notify(
  d: DemoData,
  audience: Audience,
  recipientId: string,
  bookingId: string | null,
  title: string,
  body: string,
  channel: AppNotification['channel'] = 'push',
) {
  d.notifications.unshift({ id: uid('n'), audience, recipientId, bookingId, title, body, at: nowOf(d), read: false, channel });
}

function log(d: DemoData, actor: string, text: string, bookingId: string | null = null) {
  d.activity.unshift({ id: uid('ac'), at: nowOf(d), actor, text, bookingId });
}

function move(b: Booking, to: BookingStatus) {
  if (!canTransition(b.status, to)) {
    throw new GuardError(`This booking is "${STATUS_META[b.status].label}" and can't move to "${STATUS_META[to].label}".`);
  }
  b.status = to;
}

class GuardError extends Error {}

function newOtp(d: DemoData, b: Booking, type: OtpType) {
  const avoid = Object.values(b.otps).map((o) => o!.code);
  b.otps[type] = { type, code: otpService.generateServiceCode(avoid), createdAt: nowOf(d), failedAttempts: 0, verifiedAt: null };
}

function checkOtp(d: DemoData, b: Booking, type: OtpType, code: string): Result<void> {
  const otp = b.otps[type];
  if (!otp) return fail('No code has been generated for this step yet.');
  if (otp.verifiedAt) return fail('This code has already been used.');
  if (code.trim() !== otp.code) {
    otp.failedAttempts += 1;
    addEvent(d, b, 'technician', `Wrong ${type} OTP entered`, 'danger', `Attempt ${otp.failedAttempts}. Status unchanged.`);
    return fail(`That code doesn't match. Ask the customer to read the ${type} code again. Status unchanged.`);
  }
  otp.verifiedAt = nowOf(d);
  return ok(undefined);
}

function findBooking(d: DemoData, id: string) {
  const b = d.bookings.find((x) => x.id === id);
  if (!b) throw new GuardError('Booking not found.');
  return b;
}

function findTech(d: DemoData, id: string) {
  const t = d.technicians.find((x) => x.id === id);
  if (!t) throw new GuardError('Technician not found.');
  return t;
}

function requireTech(b: Booking, techId: string) {
  if (b.technicianId !== techId) throw new GuardError('This job is assigned to another technician.');
}

function slotReq(b: Booking): SlotRequest {
  return { serviceId: b.serviceId, pincode: b.pincode, date: b.date, slotId: b.slotId, excludeBookingId: b.id };
}

function slotLabel(d: DemoData, id: SlotId) {
  return d.config.slots.find((s) => s.id === id)?.label ?? id;
}

/** FR-8.3: auto-assign immediately after payment; FR-8.10 when none qualify. */
function autoAssign(d: DemoData, b: Booking) {
  const req = slotReq(b);
  const eligible = eligibleTechnicians(d.technicians, req, d.bookings);
  const pick = pickTechnician(eligible, req, d.bookings, d.config.assignmentRule);
  if (!pick) {
    b.needsManualAssignment = true;
    addEvent(d, b, 'system', 'Auto-assignment failed · flagged for Admin', 'danger', 'No eligible technician for this slot and locality.');
    notify(d, 'customer', b.customerId, b.id, 'Booking confirmed · awaiting assignment', `${ref(b)} is paid. We're assigning a technician and will update you shortly.`);
    notify(d, 'admin', '', b.id, `${ref(b)} needs manual assignment`, `Paid booking for ${b.date} ${slotLabel(d, b.slotId)}. No eligible technician.`, 'in_app');
    log(d, 'System', `Auto-assignment failed for ${ref(b)} (${slotLabel(d, b.slotId)}, ${b.pincode}).`, b.id);
    return;
  }
  move(b, 'assigned');
  b.technicianId = pick.id;
  b.assignmentMethod = 'auto';
  b.needsManualAssignment = false;
  b.assignmentLog.push({ id: uid('al'), at: nowOf(d), technicianId: pick.id, method: 'auto', assignedBy: 'System', reassignedFrom: null, note: `${eligible.length} eligible · rule: ${d.config.assignmentRule}` });
  addEvent(d, b, 'system', `Auto-assigned to ${pick.name}`, undefined, `${eligible.length} eligible technician${eligible.length === 1 ? '' : 's'}.`);
  notify(d, 'technician', pick.id, b.id, 'New job', `${svcName(d, b)} · ${b.date} ${slotLabel(d, b.slotId)} · ${b.address.line2}. Tap to accept.`);
  log(d, 'System', `${ref(b)} auto-assigned to ${pick.name} (${pick.id}).`, b.id);
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export interface BookingDraftInput {
  serviceId: string;
  addressId: string;
  date: string;
  slotId: SlotId;
  contactPhone: string;
}

export interface TechRegistration {
  name: string;
  email: string;
  phone: string;
  subCategories: string[];
  services: string[];
  areas: string[];
  locationEnabled: boolean;
  documents: { idProof: boolean; addressProof: boolean };
}

export interface DemoActions {
  now(): number;
  // Customer session
  customerStartLogin(phone: string): Result<void>;
  customerLoggedIn(): void;
  setNotificationPermission(p: 'granted' | 'denied'): void;
  setLocationPermission(p: 'granted' | 'denied'): void;
  setPincode(pincode: string): Result<{ serviceable: boolean }>;
  notifyMe(pincode: string): Result<'saved' | 'already'>;
  switchCustomer(id: string): void;
  customerLogout(): void;
  addAddress(a: Omit<Address, 'id' | 'isDefault'>, makeDefault: boolean): Result<string>;
  updateAddress(id: string, patch: Partial<Omit<Address, 'id'>>): Result<void>;
  setDefaultAddress(id: string): void;
  deleteAddress(id: string): Result<void>;
  // Booking
  checkAvailability(req: Omit<SlotRequest, 'excludeBookingId'>): { available: boolean; eligibleCount: number };
  createBooking(input: BookingDraftInput, existingUnpaidId?: string | null): Result<string>;
  payBooking(bookingId: string, outcome: 'success' | 'failed' | 'incomplete', opts?: { simulateLostAvailability?: boolean }): Result<void>;
  saveIssueDetails(bookingId: string, issue: Omit<IssueDetails, 'updatedAt'>): Result<void>;
  respondCharge(bookingId: string, accept: boolean): Result<void>;
  payCharge(bookingId: string, outcome: 'success' | 'failed'): Result<void>;
  rateBooking(bookingId: string, stars: number, comment: string): Result<void>;
  cancelBooking(bookingId: string, by: 'customer' | 'admin', reason: string): Result<void>;
  // Technician session
  techStartLogin(phone: string): Result<void>;
  techLoggedIn(): { existing: boolean };
  registerTechnician(r: TechRegistration): Result<string>;
  switchTechnician(id: string): void;
  techLogout(): void;
  setTechOnline(id: string, online: boolean): void;
  setTechDaySlots(id: string, date: string, slots: SlotId[]): void;
  setTechWeeklySlots(id: string, slots: SlotId[]): void;
  updateTechProfile(id: string, patch: Partial<Pick<Technician, 'services' | 'subCategories' | 'areas' | 'name' | 'email'>>): void;
  // Technician job actions
  acceptJob(bookingId: string, techId: string): Result<void>;
  markEnRoute(bookingId: string, techId: string): Result<void>;
  markArrived(bookingId: string, techId: string): Result<void>;
  verifyStartOtp(bookingId: string, techId: string, code: string): Result<void>;
  sendCharge(bookingId: string, techId: string, amount: number, reason: string): Result<void>;
  completeWork(bookingId: string, techId: string): Result<void>;
  verifyCompletionOtp(bookingId: string, techId: string, code: string): Result<BookingStatus>;
  requestCollection(bookingId: string, techId: string): Result<void>;
  confirmCashReceived(bookingId: string, techId: string): Result<void>;
  verifyCollectionOtp(bookingId: string, techId: string, code: string): Result<void>;
  // Admin
  adminAssign(bookingId: string, techId: string): Result<string[]>;
  setTechApproval(id: string, status: ApprovalStatus): Result<void>;
  updateService(id: string, patch: Partial<Pick<Service, 'basePrice' | 'active' | 'name' | 'description'>>): Result<void>;
  updateCategory(id: string, patch: Partial<Pick<Category, 'active'>>): void;
  setAreaStatus(pincode: string, status: AreaStatus): void;
  addArea(area: ServiceArea): Result<void>;
  updateConfig(patch: Partial<Pick<Config, 'taxes' | 'assignmentRule' | 'minLeadMinutes' | 'bookingWindowDays'>>): void;
  toggleSlotTemplate(id: SlotId, enabled: boolean): void;
  // Notifications & demo
  markAllRead(audience: Audience, recipientId: string): void;
  markRead(id: string): void;
  advanceClock(days: number): void;
  resetClock(): void;
  resetDemo(): void;
}

export interface DemoStore extends DemoActions {
  data: DemoData;
}

function buildActions(set: StoreApi<DemoStore>['setState'], get: StoreApi<DemoStore>['getState']): DemoActions {
  /** Run a mutation on a cloned draft; commit only if it succeeds. */
  function tx<T>(fn: (d: DemoData) => Result<T>): Result<T> {
    const draft = structuredClone(get().data);
    try {
      const r = fn(draft);
      if (r.ok) set({ data: draft });
      return r;
    } catch (e) {
      if (e instanceof GuardError) return fail(e.message);
      throw e;
    }
  }
  const run = (fn: (d: DemoData) => void) => {
    tx((d) => {
      fn(d);
      return ok(undefined);
    });
  };
  const activeCustomer = (d: DemoData) => d.customers.find((c) => c.id === d.customerSession.customerId)!;

  return {
    now: () => nowOf(get().data),

    // ----- Customer session ------------------------------------------------
    customerStartLogin(phone) {
      const digits = normalisePhone(phone);
      if (!isValidIndianMobile(digits)) return fail('Enter a valid 10-digit Indian mobile number.');
      return tx((d) => {
        d.customerSession.phone = digits;
        d.customerSession.stage = 'otp';
        return ok(undefined);
      });
    },
    customerLoggedIn() {
      run((d) => {
        const c = activeCustomer(d);
        if (d.customerSession.phone) c.phone = d.customerSession.phone;
        d.customerSession.stage = d.customerSession.notificationPermission === 'unset' ? 'notifications' : 'location';
      });
    },
    setNotificationPermission(p) {
      run((d) => {
        d.customerSession.notificationPermission = p;
        d.customerSession.stage = 'location';
      });
    },
    setLocationPermission(p) {
      run((d) => {
        d.customerSession.locationPermission = p;
      });
    },
    setPincode(pincode) {
      if (!isValidPincode(pincode)) return fail('Enter a valid 6-digit pincode.');
      return tx((d) => {
        d.customerSession.pincode = pincode;
        d.customerSession.stage = 'ready';
        const area = d.config.areas.find((a) => a.pincode === pincode);
        return ok({ serviceable: area?.status === 'active' });
      });
    },
    notifyMe(pincode) {
      return tx((d) => {
        const cid = d.customerSession.customerId;
        if (d.notifyMe.some((n) => n.pincode === pincode && n.customerId === cid)) return ok('already' as const);
        d.notifyMe.unshift({ id: uid('nm'), pincode, customerId: cid, phone: activeCustomer(d).phone, at: nowOf(d) });
        log(d, activeCustomer(d).name, `Tapped Notify me for ${pincode}.`);
        return ok('saved' as const);
      });
    },
    switchCustomer(id) {
      run((d) => {
        d.customerSession.customerId = id;
        const c = d.customers.find((x) => x.id === id);
        if (c) d.customerSession.phone = c.phone;
      });
    },
    customerLogout() {
      run((d) => {
        d.customerSession.stage = 'phone';
      });
    },
    addAddress(a, makeDefault) {
      if (!a.line1.trim()) return fail('Add a house or flat number and building.');
      if (!isValidPincode(a.pincode)) return fail('Enter a valid 6-digit pincode.');
      return tx((d) => {
        const c = activeCustomer(d);
        const id = uid('A');
        const isDefault = makeDefault || c.addresses.length === 0;
        if (isDefault) c.addresses.forEach((x) => (x.isDefault = false));
        c.addresses.push({ ...a, id, isDefault });
        return ok(id);
      });
    },
    updateAddress(id, patch) {
      if (patch.pincode !== undefined && !isValidPincode(patch.pincode)) return fail('Enter a valid 6-digit pincode.');
      return tx((d) => {
        const a = activeCustomer(d).addresses.find((x) => x.id === id);
        if (!a) return fail('Address not found.');
        Object.assign(a, patch);
        return ok(undefined);
      });
    },
    setDefaultAddress(id) {
      run((d) => activeCustomer(d).addresses.forEach((a) => (a.isDefault = a.id === id)));
    },
    deleteAddress(id) {
      return tx((d) => {
        const c = activeCustomer(d);
        const a = c.addresses.find((x) => x.id === id);
        if (!a) return fail('Address not found.');
        c.addresses = c.addresses.filter((x) => x.id !== id);
        if (a.isDefault && c.addresses[0]) c.addresses[0].isDefault = true;
        return ok(undefined);
      });
    },

    // ----- Booking ----------------------------------------------------------
    checkAvailability(req) {
      const d = get().data;
      const eligible = eligibleTechnicians(d.technicians, req, d.bookings);
      return { available: eligible.length > 0, eligibleCount: eligible.length };
    },

    createBooking(input, existingUnpaidId) {
      return tx((d) => {
        const c = activeCustomer(d);
        const svc = d.config.services.find((s) => s.id === input.serviceId);
        if (!svc || !svc.active) return fail('This service is not bookable right now.');
        const addr = c.addresses.find((a) => a.id === input.addressId);
        if (!addr) return fail('Choose a service address.');
        const area = d.config.areas.find((a) => a.pincode === addr.pincode);
        if (area?.status !== 'active' || !svc.activeAreas.includes(addr.pincode))
          return fail(`We don't serve ${addr.pincode} yet. Choose an address in a serviceable pincode.`);
        if (!isSlotBookable(d.config, input.date, input.slotId, nowOf(d))) return fail('That slot is no longer available. Pick another slot.');
        const contact = normalisePhone(input.contactPhone);
        if (!isValidIndianMobile(contact)) return fail('Enter a valid 10-digit contact number for the visit.');
        const req = { serviceId: svc.id, pincode: addr.pincode, date: input.date, slotId: input.slotId };
        if (eligibleTechnicians(d.technicians, req, d.bookings).length === 0)
          return fail('No Technicians Available in Your Locality for this slot. Choose another slot.');

        const existing = existingUnpaidId ? d.bookings.find((b) => b.id === existingUnpaidId && b.status === 'created') : undefined;
        const tax = taxFor(svc.basePrice, d.config.taxes);
        if (existing) {
          Object.assign(existing, {
            serviceId: svc.id,
            pincode: addr.pincode,
            address: { ...addr },
            date: input.date,
            slotId: input.slotId,
            contactPhone: contact,
            basePrice: svc.basePrice,
            taxAmount: tax,
          });
          addEvent(d, existing, 'customer', 'Booking details updated before payment');
          return ok(existing.id);
        }
        const b: Booking = {
          id: uid('b'),
          code: null,
          customerId: c.id,
          serviceId: svc.id,
          pincode: addr.pincode,
          address: { ...addr },
          date: input.date,
          slotId: input.slotId,
          contactPhone: contact,
          status: 'created',
          basePrice: svc.basePrice,
          taxAmount: tax,
          technicianId: null,
          assignmentMethod: null,
          needsManualAssignment: false,
          otps: {},
          charge: null,
          payments: [],
          issue: null,
          events: [],
          assignmentLog: [],
          rating: null,
          refund: null,
          createdAt: nowOf(d),
          paidAt: null,
          completedAt: null,
          pendingSince: null,
          closedAt: null,
          cancelledAt: null,
        };
        addEvent(d, b, 'customer', 'Booking created', undefined, `${svc.name} · ${input.date} ${slotLabel(d, input.slotId)}`);
        d.bookings.unshift(b);
        return ok(b.id);
      });
    },

    payBooking(bookingId, outcome, opts) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        if (b.status !== 'created') return fail('This booking is already paid.');
        const amount = round2(b.basePrice + b.taxAmount);
        const payment = { id: uid('p'), type: 'initial' as const, amount, method: 'online' as const, status: outcome, ref: `SIMPAY${uid('').toUpperCase()}`, at: nowOf(d) };
        b.payments.push(payment);
        if (outcome !== 'success') {
          // FR-4.6: stays Booking Created; no technician, no OTP.
          addEvent(d, b, 'customer', outcome === 'failed' ? 'Payment failed' : 'Payment not completed', 'danger', 'Booking stays unconfirmed. No technician assigned, no OTP generated.');
          return ok(undefined);
        }
        move(b, 'payment_completed');
        b.code = `HT-${d.seq++}`;
        b.paidAt = nowOf(d);
        newOtp(d, b, 'start');
        addEvent(d, b, 'customer', `Payment successful · ${formatINR(amount)}`, 'success', `Booking ID ${b.code} generated. Start OTP generated.`);
        notify(d, 'customer', b.customerId, b.id, 'Booking confirmed', `${b.code} · ${svcName(d, b)} on ${b.date}, ${slotLabel(d, b.slotId)}.`);
        log(d, 'Customer', `${b.code} paid (${formatINR(amount)}).`, b.id);

        if (opts?.simulateLostAvailability) {
          // FR-8.10 demo: the last eligible technicians are taken between the slot check and payment.
          const req = slotReq(b);
          const taken = eligibleTechnicians(d.technicians, req, d.bookings);
          for (const t of taken) {
            t.dateOverrides[b.date] = techSlotsOn(t, b.date).filter((s) => s !== b.slotId);
          }
          addEvent(d, b, 'system', 'Availability changed during payment', 'warning', `${taken.map((t) => t.name).join(', ') || 'No technician'} became unavailable for this slot (simulated).`);
        }
        autoAssign(d, b);
        return ok(undefined);
      });
    },

    saveIssueDetails(bookingId, issue) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        if (!b.paidAt) return fail('You can add issue details after payment.');
        if (['completion_requested', 'awaiting_completion', 'pending_collection', 'completed', 'cancelled'].includes(b.status))
          return fail('Issue details can no longer be changed for this booking.');
        const first = !b.issue;
        b.issue = { ...issue, updatedAt: nowOf(d) };
        const parts = [issue.photos.length ? `${issue.photos.length} photo${issue.photos.length > 1 ? 's' : ''}` : '', issue.video ? '1 video' : '', issue.description ? 'description' : '']
          .filter(Boolean)
          .join(', ');
        addEvent(d, b, 'customer', first ? 'Issue details added' : 'Issue details updated', undefined, parts || 'No details');
        if (b.technicianId) notify(d, 'technician', b.technicianId, b.id, `Issue details from customer · ${b.code}`, parts || 'Customer updated issue details.');
        return ok(undefined);
      });
    },

    respondCharge(bookingId, accept) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        if (b.status !== 'charge_pending' || b.charge?.status !== 'pending') return fail('There is no charge awaiting your response.');
        move(b, 'in_progress');
        b.charge.status = accept ? 'approved' : 'rejected';
        b.charge.respondedAt = nowOf(d);
        if (accept) {
          addEvent(d, b, 'customer', `Additional charge approved · ${formatINR(b.charge.amount)}`, 'success', 'Added to the final bill.');
          notify(d, 'technician', b.technicianId!, b.id, 'Extra charge approved', `${b.code}: ${formatINR(b.charge.amount)} approved. You can proceed with the additional work.`);
        } else {
          addEvent(d, b, 'customer', 'Additional charge rejected', undefined, 'Bill stays at the base price. Additional work will not proceed.');
          notify(d, 'technician', b.technicianId!, b.id, 'Extra charge rejected', `${b.code}: don't proceed with the additional work. Complete the job at the base price.`);
        }
        log(d, 'Customer', `${b.code}: additional charge ${accept ? 'approved' : 'rejected'} (${formatINR(b.charge.amount)}).`, b.id);
        return ok(undefined);
      });
    },

    payCharge(bookingId, outcome) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        const ch = b.charge;
        if (!ch || ch.status !== 'approved' || ch.paymentStatus !== 'unpaid') return fail('There is no unpaid extra charge on this booking.');
        if (!['in_progress', 'charge_pending', 'completion_requested', 'awaiting_completion', 'pending_collection'].includes(b.status))
          return fail('This booking cannot take a payment right now.');
        b.payments.push({ id: uid('p'), type: 'additional', amount: ch.amount, method: 'online', status: outcome, ref: `SIMPAY${uid('').toUpperCase()}`, at: nowOf(d) });
        if (outcome === 'failed') {
          addEvent(d, b, 'customer', 'Extra charge payment failed', 'danger');
          return ok(undefined);
        }
        ch.paymentMode = 'online';
        if (b.status === 'pending_collection') {
          // FR-14.4: paying does not close the job — the collection OTP must be verified.
          ch.paymentStatus = 'paid_online_awaiting_otp';
          newOtp(d, b, 'collection');
          addEvent(d, b, 'customer', `Extra charge paid online · ${formatINR(ch.amount)}`, 'success', 'Collection OTP sent to customer. Job closes after the technician verifies it.');
          notify(d, 'customer', b.customerId, b.id, 'Payment received · share your code', `Share the collection code with ${techName(d, b.technicianId)} to close ${b.code}.`);
          notify(d, 'technician', b.technicianId!, b.id, 'Customer paid online', `${b.code}: ${formatINR(ch.amount)} paid. Ask for the collection OTP to close the job.`);
        } else {
          ch.paymentStatus = 'settled';
          ch.collectedAt = nowOf(d);
          addEvent(d, b, 'customer', `Extra charge paid online · ${formatINR(ch.amount)}`, 'success', 'Settled before completion.');
          notify(d, 'technician', b.technicianId!, b.id, 'Extra charge paid', `${b.code}: customer paid ${formatINR(ch.amount)} online.`);
        }
        return ok(undefined);
      });
    },

    rateBooking(bookingId, stars, comment) {
      if (stars < 1 || stars > 5) return fail('Choose 1 to 5 stars.');
      return tx((d) => {
        const b = findBooking(d, bookingId);
        if (b.status !== 'completed') return fail('You can rate once the job is closed.');
        if (b.rating) return fail('You have already rated this job.');
        b.rating = { stars, comment: comment.trim(), at: nowOf(d) };
        const t = findTech(d, b.technicianId!);
        t.rating = round2((t.rating * t.ratingCount + stars) / (t.ratingCount + 1));
        t.ratingCount += 1;
        addEvent(d, b, 'customer', `Rated ${stars}★`, 'success', comment.trim() || undefined);
        notify(d, 'technician', t.id, b.id, 'Rating received', `${b.code}: ${stars}★${comment.trim() ? ` — “${comment.trim()}”` : ''}`);
        return ok(undefined);
      });
    },

    cancelBooking(bookingId, by, reason) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        const allowed = by === 'customer' ? CUSTOMER_CANCELLABLE : ADMIN_CANCELLABLE;
        if (!allowed.includes(b.status))
          return fail(by === 'customer' ? 'This booking can no longer be cancelled from the app. Contact support.' : 'Work has started; this booking cannot be cancelled.');
        move(b, 'cancelled');
        b.cancelledAt = nowOf(d);
        b.needsManualAssignment = false;
        if (b.paidAt) b.refund = { status: 'policy_pending', note: 'Refund amount depends on the cancellation policy, which is not yet defined (SRS §11.2).' };
        addEvent(d, b, by, `Cancelled by ${by === 'customer' ? 'customer' : 'Admin'}`, 'danger', [reason, b.paidAt ? 'Refund outcome pending policy.' : ''].filter(Boolean).join(' '));
        if (b.technicianId) notify(d, 'technician', b.technicianId, b.id, 'Job cancelled', `${ref(b)} was cancelled.`);
        if (by === 'admin') notify(d, 'customer', b.customerId, b.id, 'Booking cancelled', `${ref(b)} was cancelled by HelpTab support.`);
        else notify(d, 'admin', '', b.id, `${ref(b)} cancelled by customer`, reason || 'No reason given.', 'in_app');
        log(d, by === 'admin' ? 'Admin' : 'Customer', `${ref(b)} cancelled.${b.paidAt ? ' Refund pending policy.' : ''}`, b.id);
        return ok(undefined);
      });
    },

    // ----- Technician session ---------------------------------------------
    techStartLogin(phone) {
      const digits = normalisePhone(phone);
      if (!isValidIndianMobile(digits)) return fail('Enter a valid 10-digit Indian mobile number.');
      return tx((d) => {
        d.techSession = { technicianId: null, stage: 'otp', phone: digits };
        return ok(undefined);
      });
    },
    techLoggedIn() {
      let existing = false;
      run((d) => {
        const t = d.technicians.find((x) => x.phone === d.techSession.phone);
        existing = !!t;
        d.techSession = t ? { technicianId: t.id, stage: 'ready', phone: t.phone } : { ...d.techSession, stage: 'onboarding' };
      });
      return { existing };
    },
    registerTechnician(r) {
      if (!r.name.trim()) return fail('Enter your full name.');
      if (r.services.length === 0) return fail('Choose at least one service you can do.');
      if (r.areas.length === 0) return fail('Choose at least one preferred area.');
      if (!r.documents.idProof || !r.documents.addressProof) return fail('Attach both ID proof and address proof (simulated).');
      return tx((d) => {
        const num = 101 + d.technicians.length;
        const id = `T-${num}`;
        d.technicians.push({
          id,
          name: r.name.trim(),
          phone: r.phone,
          email: r.email.trim(),
          categories: ['cat-electrical'],
          subCategories: r.subCategories,
          services: r.services,
          areas: r.areas,
          approval: 'pending',
          online: true,
          rating: 0,
          ratingCount: 0,
          weeklySlots: ['s09', 's11', 's13', 's15'],
          dateOverrides: {},
          documents: { idProof: 'submitted', addressProof: 'submitted' },
          locationEnabled: r.locationEnabled,
          joinedAt: nowOf(d),
        });
        d.techSession = { technicianId: id, stage: 'ready', phone: r.phone };
        notify(d, 'admin', '', null, 'New technician awaiting approval', `${r.name.trim()} (${id}) submitted onboarding.`, 'in_app');
        log(d, r.name.trim(), `Registered as technician ${id}; awaiting approval.`);
        return ok(id);
      });
    },
    switchTechnician(id) {
      run((d) => {
        const t = d.technicians.find((x) => x.id === id);
        if (t) d.techSession = { technicianId: t.id, stage: 'ready', phone: t.phone };
      });
    },
    techLogout() {
      run((d) => {
        d.techSession = { technicianId: null, stage: 'phone', phone: '' };
      });
    },
    setTechOnline(id, online) {
      run((d) => {
        findTech(d, id).online = online;
      });
    },
    setTechDaySlots(id, date, slots) {
      run((d) => {
        findTech(d, id).dateOverrides[date] = slots;
      });
    },
    setTechWeeklySlots(id, slots) {
      run((d) => {
        findTech(d, id).weeklySlots = slots;
      });
    },
    updateTechProfile(id, patch) {
      run((d) => {
        Object.assign(findTech(d, id), patch);
      });
    },

    // ----- Technician job actions -----------------------------------------
    acceptJob(bookingId, techId) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        requireTech(b, techId);
        move(b, 'accepted');
        const t = findTech(d, techId);
        addEvent(d, b, 'technician', 'Job accepted', 'success', `${t.name} accepted the job.`);
        notify(d, 'customer', b.customerId, b.id, 'Technician confirmed', `${t.name} (${t.rating.toFixed(1)}★) will visit on ${b.date}, ${slotLabel(d, b.slotId)}.`);
        return ok(undefined);
      });
    },
    markEnRoute(bookingId, techId) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        requireTech(b, techId);
        move(b, 'en_route');
        addEvent(d, b, 'technician', 'En route');
        notify(d, 'customer', b.customerId, b.id, 'Technician on the way', `${firstName(techName(d, techId))} is on the way. Keep your start code ready.`);
        return ok(undefined);
      });
    },
    markArrived(bookingId, techId) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        requireTech(b, techId);
        move(b, 'arrived');
        addEvent(d, b, 'technician', 'Arrived · waiting for start OTP');
        notify(d, 'customer', b.customerId, b.id, 'Technician arrived', `Share your start code with ${firstName(techName(d, techId))} to begin work.`);
        return ok(undefined);
      });
    },
    verifyStartOtp(bookingId, techId, code) {
      // Wrong codes still record the failed attempt, so commit either way.
      let res: Result<void> = ok(undefined);
      tx((d) => {
        const b = findBooking(d, bookingId);
        requireTech(b, techId);
        if (b.status !== 'arrived') {
          res = fail('Mark yourself as arrived before entering the start code.');
          return res;
        }
        res = checkOtp(d, b, 'start', code);
        if (!res.ok) return ok(undefined);
        move(b, 'in_progress');
        addEvent(d, b, 'technician', 'Start OTP verified · work started', 'success');
        notify(d, 'customer', b.customerId, b.id, 'Work started', `${firstName(techName(d, techId))} has started work on ${b.code}.`);
        notify(d, 'technician', techId, b.id, 'Work started', `${b.code}: start OTP verified.`, 'in_app');
        return ok(undefined);
      });
      return res;
    },
    sendCharge(bookingId, techId, amount, reason) {
      if (!Number.isFinite(amount) || amount <= 0) return fail('Enter an amount greater than ₹0.');
      if (reason.trim().length < 3) return fail('Add a short reason the customer will understand.');
      return tx((d) => {
        const b = findBooking(d, bookingId);
        requireTech(b, techId);
        if (b.status !== 'in_progress') return fail('You can send an extra charge only while work is in progress.');
        if (b.charge) return fail('One additional charge request per job in this demo. It has already been used.');
        const svc = d.config.services.find((s) => s.id === b.serviceId)!;
        move(b, 'charge_pending');
        b.charge = {
          id: uid('ch'),
          technicianId: techId,
          amount: round2(amount),
          reason: reason.trim(),
          approxPriceReference: svc.basePrice,
          status: 'pending',
          paymentStatus: 'unpaid',
          paymentMode: null,
          requestedAt: nowOf(d),
          respondedAt: null,
          collectedAt: null,
          collectionRequestedAt: null,
        };
        addEvent(d, b, 'technician', `Additional charge sent · ${formatINR(amount)}`, 'warning', reason.trim());
        notify(d, 'customer', b.customerId, b.id, 'Approve extra charge?', `${formatINR(amount)} — ${reason.trim()}`);
        log(d, techName(d, techId), `${b.code}: additional charge requested (${formatINR(amount)}).`, b.id);
        return ok(undefined);
      });
    },
    completeWork(bookingId, techId) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        requireTech(b, techId);
        if (b.status === 'charge_pending') return fail('Wait for the customer to approve or reject the extra charge.');
        move(b, 'completion_requested');
        addEvent(d, b, 'technician', 'Complete work tapped');
        move(b, 'awaiting_completion');
        newOtp(d, b, 'completion');
        addEvent(d, b, 'system', 'Final bill calculated · completion OTP generated');
        notify(d, 'customer', b.customerId, b.id, 'Confirm work is complete', `Check the work, then share your completion code for ${b.code}.`);
        return ok(undefined);
      });
    },
    verifyCompletionOtp(bookingId, techId, code) {
      let res: Result<BookingStatus> = ok('completed');
      tx((d) => {
        const b = findBooking(d, bookingId);
        requireTech(b, techId);
        if (b.status !== 'awaiting_completion') {
          res = fail('Tap Complete work first.');
          return res;
        }
        const r = checkOtp(d, b, 'completion', code);
        if (!r.ok) {
          res = r;
          return ok(undefined);
        }
        b.completedAt = nowOf(d);
        const unpaid = b.charge?.status === 'approved' && b.charge.paymentStatus !== 'settled';
        if (unpaid) {
          move(b, 'pending_collection');
          b.pendingSince = nowOf(d);
          addEvent(d, b, 'technician', 'Completion OTP verified · work completed', 'success');
          addEvent(d, b, 'system', 'Moved to Pending collection', 'warning', `${formatINR(b.charge!.amount)} extra charge unpaid.`);
          notify(d, 'customer', b.customerId, b.id, 'Work completed · extra charge unpaid', `${formatINR(b.charge!.amount)} is pending for ${b.code}. Pay online or in cash.`);
          notify(d, 'technician', techId, b.id, 'Added to Pending collection', `${b.code}: collect ${formatINR(b.charge!.amount)}.`, 'in_app');
          res = ok('pending_collection');
        } else {
          move(b, 'completed');
          b.closedAt = nowOf(d);
          addEvent(d, b, 'technician', 'Completion OTP verified · job closed', 'success');
          notify(d, 'customer', b.customerId, b.id, 'Job completed · rate your technician', `${b.code} is closed. Your invoice is ready.`);
          notify(d, 'technician', techId, b.id, 'Job closed', `${b.code} completed.`, 'in_app');
          res = ok('completed');
        }
        log(d, techName(d, techId), `${b.code} completion verified → ${STATUS_META[b.status].label}.`, b.id);
        return ok(undefined);
      });
      return res;
    },
    requestCollection(bookingId, techId) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        requireTech(b, techId);
        if (b.status !== 'pending_collection' || b.charge?.paymentStatus !== 'unpaid') return fail('Nothing to request on this job.');
        b.charge.collectionRequestedAt = nowOf(d);
        addEvent(d, b, 'technician', 'Payment requested again', undefined, `${formatINR(b.charge.amount)} requested online.`);
        notify(d, 'customer', b.customerId, b.id, 'Payment request', `${techName(d, techId)} asked you to pay ${formatINR(b.charge.amount)} for ${b.code}.`);
        return ok(undefined);
      });
    },
    confirmCashReceived(bookingId, techId) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        requireTech(b, techId);
        if (b.status !== 'pending_collection' || b.charge?.paymentStatus !== 'unpaid') return fail('Cash can be confirmed only on an unpaid pending charge.');
        b.charge.paymentStatus = 'cash_awaiting_otp';
        b.charge.paymentMode = 'cash';
        newOtp(d, b, 'collection');
        addEvent(d, b, 'technician', `Cash received confirmed · ${formatINR(b.charge.amount)}`, undefined, 'Waiting for customer collection OTP.');
        notify(d, 'customer', b.customerId, b.id, 'Confirm cash payment', `${techName(d, techId)} confirmed receiving ${formatINR(b.charge.amount)} in cash. Share your collection code to close ${b.code}.`);
        return ok(undefined);
      });
    },
    verifyCollectionOtp(bookingId, techId, code) {
      let res: Result<void> = ok(undefined);
      tx((d) => {
        const b = findBooking(d, bookingId);
        requireTech(b, techId);
        const ch = b.charge;
        if (b.status !== 'pending_collection' || !ch || !['paid_online_awaiting_otp', 'cash_awaiting_otp'].includes(ch.paymentStatus)) {
          res = fail('The customer has not paid online and cash has not been confirmed yet.');
          return res;
        }
        res = checkOtp(d, b, 'collection', code);
        if (!res.ok) return ok(undefined);
        if (ch.paymentStatus === 'cash_awaiting_otp') {
          b.payments.push({ id: uid('p'), type: 'additional', amount: ch.amount, method: 'cash', status: 'success', ref: 'CASH', at: nowOf(d) });
        }
        ch.paymentStatus = 'settled';
        ch.collectedAt = nowOf(d);
        move(b, 'completed');
        b.closedAt = nowOf(d);
        addEvent(d, b, 'technician', 'Collection OTP verified · charge settled', 'success', `${formatINR(ch.amount)} collected ${ch.paymentMode === 'cash' ? 'in cash' : 'online'}.`);
        addEvent(d, b, 'system', 'Job closed', 'success');
        notify(d, 'customer', b.customerId, b.id, 'Charge settled · rate your technician', `${b.code} is closed. Thanks for paying ${formatINR(ch.amount)}.`);
        notify(d, 'technician', techId, b.id, 'Collection complete', `${b.code}: ${formatINR(ch.amount)} settled.`, 'in_app');
        log(d, techName(d, techId), `${b.code}: ${formatINR(ch.amount)} collected (${ch.paymentMode}); job closed.`, b.id);
        return ok(undefined);
      });
      return res;
    },

    // ----- Admin -----------------------------------------------------------
    adminAssign(bookingId, techId) {
      return tx((d) => {
        const b = findBooking(d, bookingId);
        if (!REASSIGNABLE.includes(b.status)) return fail('This booking cannot be (re)assigned at its current stage.');
        if (b.technicianId === techId) return fail('This technician is already assigned.');
        const t = findTech(d, techId);
        const reasons = ineligibility(t, slotReq(b), d.bookings);
        const blocking = reasons.filter((r) => r === 'not_approved' || r === 'suspended' || r === 'overlapping_job' || r === 'no_specialty');
        if (blocking.length) return fail(`Can't assign ${t.name}: ${blocking.map((r) => REASON_LABELS[r].toLowerCase()).join(', ')}.`);
        const warnings = reasons.map((r) => REASON_LABELS[r]);
        const prev = b.technicianId;
        if (b.status !== 'assigned' || prev) move(b, 'assigned');
        b.technicianId = t.id;
        b.assignmentMethod = 'admin';
        b.needsManualAssignment = false;
        b.assignmentLog.push({ id: uid('al'), at: nowOf(d), technicianId: t.id, method: 'admin', assignedBy: 'Admin (Ops)', reassignedFrom: prev, note: warnings.length ? `Override: ${warnings.join(', ')}` : undefined });
        addEvent(d, b, 'admin', prev ? `Reassigned to ${t.name}` : `Manually assigned to ${t.name}`, undefined, warnings.length ? `Override: ${warnings.join(', ')}` : undefined);
        notify(d, 'technician', t.id, b.id, 'New job', `${svcName(d, b)} · ${b.date} ${slotLabel(d, b.slotId)} · ${b.address.line2}. Tap to accept.`);
        if (prev) {
          notify(d, 'technician', prev, b.id, 'Job reassigned', `${b.code} was moved to another technician by Ops.`);
          notify(d, 'customer', b.customerId, b.id, 'Technician changed', `${t.name} will now handle ${b.code}.`);
        } else {
          notify(d, 'customer', b.customerId, b.id, 'Technician assigned', `${t.name} has been assigned to ${b.code}.`);
        }
        log(d, 'Admin', `${b.code} ${prev ? `reassigned from ${techName(d, prev)} to` : 'assigned to'} ${t.name}.`, b.id);
        return ok(warnings);
      });
    },
    setTechApproval(id, status) {
      return tx((d) => {
        const t = findTech(d, id);
        const prev = t.approval;
        t.approval = status;
        if (status === 'approved') {
          t.documents = { idProof: 'verified', addressProof: 'verified' };
          notify(d, 'technician', id, null, prev === 'suspended' ? 'Account reinstated' : 'You are approved', 'You can now receive jobs that match your skills, areas and slots.');
        }
        if (status === 'suspended') notify(d, 'technician', id, null, 'Account suspended', 'You will not receive new jobs. Contact HelpTab Ops.');
        log(d, 'Admin', `${t.name} (${id}): ${prev} → ${status}.`);
        return ok(undefined);
      });
    },
    updateService(id, patch) {
      if (patch.basePrice !== undefined && (!Number.isFinite(patch.basePrice) || patch.basePrice <= 0)) return fail('Base price must be more than ₹0.');
      return tx((d) => {
        const s = d.config.services.find((x) => x.id === id);
        if (!s) return fail('Service not found.');
        Object.assign(s, patch);
        log(d, 'Admin', `Updated ${s.name}: ${Object.entries(patch).map(([k, v]) => `${k} = ${v}`).join(', ')}.`);
        return ok(undefined);
      });
    },
    updateCategory(id, patch) {
      run((d) => {
        const c = d.config.categories.find((x) => x.id === id);
        if (c) Object.assign(c, patch);
      });
    },
    setAreaStatus(pincode, status) {
      run((d) => {
        const a = d.config.areas.find((x) => x.pincode === pincode);
        if (a) a.status = status;
        log(d, 'Admin', `Service area ${pincode} set to ${status}.`);
      });
    },
    addArea(area) {
      if (!isValidPincode(area.pincode)) return fail('Enter a valid 6-digit pincode.');
      return tx((d) => {
        if (d.config.areas.some((a) => a.pincode === area.pincode)) return fail('That pincode is already listed.');
        d.config.areas.push(area);
        log(d, 'Admin', `Added service area ${area.pincode} (${area.locality || 'unnamed'}) as ${area.status}.`);
        return ok(undefined);
      });
    },
    updateConfig(patch) {
      run((d) => {
        Object.assign(d.config, patch);
      });
    },
    toggleSlotTemplate(id, enabled) {
      run((d) => {
        const s = d.config.slots.find((x) => x.id === id);
        if (s) s.enabled = enabled;
      });
    },

    // ----- Notifications & demo --------------------------------------------
    markAllRead(audience, recipientId) {
      run((d) => d.notifications.forEach((n) => n.audience === audience && n.recipientId === recipientId && (n.read = true)));
    },
    markRead(id) {
      run((d) => {
        const n = d.notifications.find((x) => x.id === id);
        if (n) n.read = true;
      });
    },
    advanceClock(days) {
      run((d) => {
        d.clockOffsetMs += days * 86_400_000;
      });
    },
    resetClock() {
      run((d) => {
        d.clockOffsetMs = 0;
      });
    },
    resetDemo() {
      set({ data: createSeed() });
    },
  };
}

export function createDemoStore(opts: { persist: boolean; seedNow?: number } = { persist: false }) {
  const init = (set: StoreApi<DemoStore>['setState'], get: StoreApi<DemoStore>['getState']): DemoStore => ({
    data: createSeed(opts.seedNow),
    ...buildActions(set, get),
  });
  if (!opts.persist) return createStore<DemoStore>()(init);
  return createStore<DemoStore>()(
    persist(init, {
      name: 'helptab-demo-state',
      version: DATA_VERSION,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ data: s.data }) as unknown as DemoStore,
      migrate: () => ({ data: createSeed() }) as unknown as DemoStore,
    }),
  );
}

const canPersist = (() => {
  try {
    const k = '__ht_probe';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
})();

export const demoStore = createDemoStore({ persist: typeof window !== 'undefined' && canPersist });
export const persistenceAvailable = typeof window !== 'undefined' && canPersist;

export function useDemo<T>(selector: (s: DemoStore) => T): T {
  return useStore(demoStore, selector);
}

export const actions = (): DemoActions => demoStore.getState();

/** Today's date (YYYY-MM-DD) on the demo clock. */
export const todayOf = (d: DemoData) => toISODate(nowOf(d));
