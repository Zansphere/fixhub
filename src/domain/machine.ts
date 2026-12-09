import type { BookingStatus } from './types';

/**
 * Booking lifecycle (SRS §6.6). A booking changes status only through these
 * edges, and only after the corresponding operation succeeds (BR-8).
 */
export const TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  created: ['payment_completed', 'cancelled'],
  payment_completed: ['assigned', 'cancelled'],
  assigned: ['accepted', 'assigned', 'cancelled'],
  accepted: ['en_route', 'assigned', 'cancelled'],
  en_route: ['arrived', 'assigned', 'cancelled'],
  arrived: ['in_progress', 'cancelled'],
  in_progress: ['charge_pending', 'completion_requested'],
  charge_pending: ['in_progress'],
  completion_requested: ['awaiting_completion'],
  awaiting_completion: ['completed', 'pending_collection'],
  pending_collection: ['completed'],
  completed: [],
  cancelled: [],
};

export const canTransition = (from: BookingStatus, to: BookingStatus) => TRANSITIONS[from].includes(to);

export type Tone = 'neutral' | 'info' | 'teal' | 'success' | 'warning' | 'danger';

export const STATUS_META: Record<BookingStatus, { label: string; customerLabel: string; tone: Tone }> = {
  created: { label: 'Booking created · unpaid', customerLabel: 'Payment pending', tone: 'warning' },
  payment_completed: { label: 'Payment completed', customerLabel: 'Confirmed · finding technician', tone: 'info' },
  assigned: { label: 'Technician assigned', customerLabel: 'Technician assigned', tone: 'info' },
  accepted: { label: 'Job accepted', customerLabel: 'Technician confirmed', tone: 'teal' },
  en_route: { label: 'En route', customerLabel: 'Technician on the way', tone: 'teal' },
  arrived: { label: 'Arrived · awaiting start OTP', customerLabel: 'Technician arrived', tone: 'teal' },
  in_progress: { label: 'In progress', customerLabel: 'Work in progress', tone: 'teal' },
  charge_pending: { label: 'Additional charge pending', customerLabel: 'Approval needed', tone: 'warning' },
  completion_requested: { label: 'Completion requested', customerLabel: 'Completion requested', tone: 'teal' },
  awaiting_completion: { label: 'Awaiting completion OTP', customerLabel: 'Share completion code', tone: 'warning' },
  pending_collection: { label: 'Pending collection', customerLabel: 'Extra charge unpaid', tone: 'warning' },
  completed: { label: 'Completed', customerLabel: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', customerLabel: 'Cancelled', tone: 'neutral' },
};

/** Statuses where the job occupies the technician's slot (BR-1). */
export const OCCUPYING: BookingStatus[] = [
  'assigned',
  'accepted',
  'en_route',
  'arrived',
  'in_progress',
  'charge_pending',
  'completion_requested',
  'awaiting_completion',
  'pending_collection',
  'completed',
];

export const ACTIVE_FOR_CUSTOMER: BookingStatus[] = [
  'payment_completed',
  'assigned',
  'accepted',
  'en_route',
  'arrived',
  'in_progress',
  'charge_pending',
  'completion_requested',
  'awaiting_completion',
  'pending_collection',
];

/** Technician has to act on site. */
export const TECH_ONGOING: BookingStatus[] = [
  'accepted',
  'en_route',
  'arrived',
  'in_progress',
  'charge_pending',
  'completion_requested',
  'awaiting_completion',
];

/** Customer may cancel before the technician arrives (FR-5.4). */
export const CUSTOMER_CANCELLABLE: BookingStatus[] = ['created', 'payment_completed', 'assigned', 'accepted', 'en_route'];
/** Admin may cancel any booking before work starts (FR-7.4). */
export const ADMIN_CANCELLABLE: BookingStatus[] = [...CUSTOMER_CANCELLABLE, 'arrived'];
/** Admin may (re)assign before the technician arrives (FR-7.8). */
export const REASSIGNABLE: BookingStatus[] = ['payment_completed', 'assigned', 'accepted', 'en_route'];

/** Ordered milestones for the customer-facing progress view. */
export const MILESTONES: { key: string; label: string; reachedBy: BookingStatus[] }[] = [
  { key: 'paid', label: 'Booking confirmed', reachedBy: ['payment_completed'] },
  { key: 'assigned', label: 'Technician assigned', reachedBy: ['assigned'] },
  { key: 'accepted', label: 'Job accepted', reachedBy: ['accepted'] },
  { key: 'en_route', label: 'On the way', reachedBy: ['en_route'] },
  { key: 'arrived', label: 'Arrived', reachedBy: ['arrived'] },
  { key: 'in_progress', label: 'Work started', reachedBy: ['in_progress', 'charge_pending'] },
  { key: 'awaiting_completion', label: 'Completion code', reachedBy: ['completion_requested', 'awaiting_completion'] },
  { key: 'closed', label: 'Job closed', reachedBy: ['completed'] },
];

const ORDER: BookingStatus[] = [
  'created',
  'payment_completed',
  'assigned',
  'accepted',
  'en_route',
  'arrived',
  'in_progress',
  'charge_pending',
  'completion_requested',
  'awaiting_completion',
  'pending_collection',
  'completed',
];

export const statusRank = (s: BookingStatus) => ORDER.indexOf(s);
