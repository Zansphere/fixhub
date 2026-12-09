// Shared domain types for HelpTab (SRS v1.1, "FixHub").

export type Role = 'customer' | 'technician' | 'admin';

export type SlotId = string;

export interface SlotTemplate {
  id: SlotId;
  label: string;
  start: string; // HH:mm, 24h
  end: string;
  enabled: boolean;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  icon: string;
  active: boolean;
}

export interface SubCategory {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  icon: string;
}

export interface Service {
  id: string;
  subCategoryId: string;
  name: string;
  description: string;
  basePrice: number;
  active: boolean;
  issueTags: string[];
  /** Pincodes where this service is bookable. */
  activeAreas: string[];
}

export type AreaStatus = 'active' | 'coming_soon' | 'inactive';

export interface ServiceArea {
  pincode: string;
  locality: string;
  city: string;
  status: AreaStatus;
}

/**
 * How one technician is picked when several qualify (FR-8.9, open question).
 * The business chooses; the demo default is documented in README.
 */
export type AssignmentRule = 'least_busy' | 'highest_rating' | 'roster_order';

export interface TaxConfig {
  enabled: boolean;
  label: string;
  ratePct: number;
}

export interface Config {
  categories: Category[];
  subCategories: SubCategory[];
  services: Service[];
  areas: ServiceArea[];
  slots: SlotTemplate[];
  bookingWindowDays: number;
  /** Slots starting sooner than this are not offered. */
  minLeadMinutes: number;
  taxes: TaxConfig;
  assignmentRule: AssignmentRule;
}

export type AddressLabel = 'Home' | 'Work' | 'Other';

export interface Address {
  id: string;
  label: AddressLabel;
  line1: string;
  line2: string;
  landmark: string;
  pincode: string;
  isDefault: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string; // 10 digits, no country code
  email: string;
  addresses: Address[];
}

export type ApprovalStatus = 'pending' | 'approved' | 'suspended';
export type DocStatus = 'not_uploaded' | 'submitted' | 'verified';

export interface Technician {
  id: string;
  name: string;
  phone: string;
  email: string;
  categories: string[];
  subCategories: string[];
  services: string[];
  areas: string[]; // preferred pincodes
  approval: ApprovalStatus;
  /** Online / available for jobs toggle (FR-6.5). */
  online: boolean;
  rating: number;
  ratingCount: number;
  /** Recurring daily slot availability. */
  weeklySlots: SlotId[];
  /** Per-date overrides (date -> slots available that day). */
  dateOverrides: Record<string, SlotId[]>;
  documents: { idProof: DocStatus; addressProof: DocStatus };
  locationEnabled: boolean;
  joinedAt: number;
}

export type BookingStatus =
  | 'created'
  | 'payment_completed'
  | 'assigned'
  | 'accepted'
  | 'en_route'
  | 'arrived'
  | 'in_progress'
  | 'charge_pending'
  | 'completion_requested'
  | 'awaiting_completion'
  | 'pending_collection'
  | 'completed'
  | 'cancelled';

export type OtpType = 'start' | 'completion' | 'collection';

export interface BookingOtp {
  type: OtpType;
  code: string;
  createdAt: number;
  failedAttempts: number;
  verifiedAt: number | null;
}

export type ChargeStatus = 'pending' | 'approved' | 'rejected';
export type ChargePaymentStatus =
  | 'unpaid'
  | 'paid_online_awaiting_otp'
  | 'cash_awaiting_otp'
  | 'settled';

export interface AdditionalCharge {
  id: string;
  technicianId: string;
  amount: number;
  reason: string;
  approxPriceReference: number;
  status: ChargeStatus;
  paymentStatus: ChargePaymentStatus;
  paymentMode: 'online' | 'cash' | null;
  requestedAt: number;
  respondedAt: number | null;
  collectedAt: number | null;
  /** Technician asked the customer again to pay online (FR-14.4). */
  collectionRequestedAt: number | null;
}

export type PaymentStatus = 'success' | 'failed' | 'incomplete';

export interface Payment {
  id: string;
  type: 'initial' | 'additional';
  amount: number;
  method: 'online' | 'cash';
  status: PaymentStatus;
  ref: string;
  at: number;
}

export interface IssuePhoto {
  id: string;
  name: string;
  dataUrl: string;
}

export interface IssueVideo {
  name: string;
  sizeMB: number;
  durationSec: number | null;
}

export interface IssueDetails {
  description: string;
  tags: string[];
  photos: IssuePhoto[];
  video: IssueVideo | null;
  updatedAt: number;
}

export type Actor = 'customer' | 'technician' | 'admin' | 'system';

export interface BookingEvent {
  id: string;
  at: number;
  actor: Actor;
  label: string;
  detail?: string;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}

export interface AssignmentLogEntry {
  id: string;
  at: number;
  technicianId: string;
  method: 'auto' | 'admin';
  assignedBy: string;
  reassignedFrom: string | null;
  note?: string;
}

export interface Booking {
  id: string;
  /** Booking ID; generated only on successful payment. */
  code: string | null;
  customerId: string;
  serviceId: string;
  pincode: string;
  address: Address;
  date: string; // YYYY-MM-DD
  slotId: SlotId;
  contactPhone: string;
  status: BookingStatus;
  basePrice: number;
  taxAmount: number;
  technicianId: string | null;
  assignmentMethod: 'auto' | 'admin' | null;
  needsManualAssignment: boolean;
  otps: Partial<Record<OtpType, BookingOtp>>;
  charge: AdditionalCharge | null;
  payments: Payment[];
  issue: IssueDetails | null;
  events: BookingEvent[];
  assignmentLog: AssignmentLogEntry[];
  rating: { stars: number; comment: string; at: number } | null;
  refund: { status: 'policy_pending'; note: string } | null;
  createdAt: number;
  paidAt: number | null;
  completedAt: number | null;
  pendingSince: number | null;
  closedAt: number | null;
  cancelledAt: number | null;
}

export type Audience = 'customer' | 'technician' | 'admin';

export interface AppNotification {
  id: string;
  audience: Audience;
  /** customerId or technicianId; empty for admin. */
  recipientId: string;
  bookingId: string | null;
  title: string;
  body: string;
  at: number;
  read: boolean;
  /** Simulated delivery channel. */
  channel: 'push' | 'in_app';
}

export interface NotifyMeRequest {
  id: string;
  pincode: string;
  customerId: string | null;
  phone: string;
  at: number;
}

export interface ActivityEntry {
  id: string;
  at: number;
  actor: string;
  text: string;
  bookingId: string | null;
}

export type CustomerStage = 'phone' | 'otp' | 'notifications' | 'location' | 'ready';

export interface CustomerSession {
  customerId: string;
  stage: CustomerStage;
  phone: string;
  pincode: string | null;
  notificationPermission: 'granted' | 'denied' | 'unset';
  locationPermission: 'granted' | 'denied' | 'unset';
}

export interface TechnicianSession {
  technicianId: string | null;
  stage: 'phone' | 'otp' | 'onboarding' | 'ready';
  phone: string;
}

export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string };
