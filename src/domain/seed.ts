import { DEFAULT_CONFIG } from './config';
import { addDays, toISODate } from './format';
import type {
  ActivityEntry,
  AppNotification,
  Booking,
  BookingEvent,
  Config,
  Customer,
  CustomerSession,
  NotifyMeRequest,
  Technician,
  TechnicianSession,
} from './types';

export const DATA_VERSION = 3;

export interface DemoData {
  version: number;
  config: Config;
  customers: Customer[];
  technicians: Technician[];
  bookings: Booking[];
  notifications: AppNotification[];
  notifyMe: NotifyMeRequest[];
  activity: ActivityEntry[];
  customerSession: CustomerSession;
  techSession: TechnicianSession;
  /** Demo clock offset, so Pending Collection ageing can be shown. */
  clockOffsetMs: number;
  /** Next booking number. */
  seq: number;
}

const H = 3_600_000;
const D = 24 * H;

export const DEMO_CUSTOMER_ID = 'C-1001';
export const DEMO_TECH_ID = 'T-101';

function customers(): Customer[] {
  return [
    {
      id: 'C-1001',
      name: 'Priya Raghavan',
      phone: '9841023456',
      email: 'priya.r@example.in',
      addresses: [
        {
          id: 'A-1',
          label: 'Home',
          line1: 'Flat 3B, Sri Lakshmi Apartments',
          line2: '14, Jawahar Nagar 2nd Main Road, Kolathur',
          landmark: 'Near Murugan Temple',
          pincode: '600099',
          isDefault: true,
        },
        {
          id: 'A-2',
          label: 'Work',
          line1: '2nd floor, 41 Red Hills Road',
          line2: 'Kolathur',
          landmark: 'Above Saravana Medicals',
          pincode: '600099',
          isDefault: false,
        },
        {
          id: 'A-3',
          label: 'Other',
          line1: 'No. 7, Paper Mills Road',
          line2: 'Peravallur',
          landmark: "Parents' house",
          pincode: '600082',
          isDefault: false,
        },
      ],
    },
    {
      id: 'C-1002',
      name: 'Lakshmi Narayanan',
      phone: '9444078812',
      email: '',
      addresses: [
        { id: 'A-21', label: 'Home', line1: '22, Thiruvalluvar Street', line2: 'Poompuhar Nagar, Kolathur', landmark: '', pincode: '600099', isDefault: true },
      ],
    },
    {
      id: 'C-1003',
      name: 'Fathima Begum',
      phone: '9962145530',
      email: '',
      addresses: [
        { id: 'A-31', label: 'Home', line1: '5/2, Senthil Nagar Main Road', line2: 'Kolathur', landmark: 'Opp. Ganga School', pincode: '600099', isDefault: true },
      ],
    },
    {
      id: 'C-1004',
      name: 'Rajesh Iyer',
      phone: '9003187264',
      email: '',
      addresses: [
        { id: 'A-41', label: 'Home', line1: '18, Lakshmipuram 3rd Street', line2: 'Kolathur', landmark: '', pincode: '600099', isDefault: true },
      ],
    },
    {
      id: 'C-1005',
      name: 'Arun Prakash',
      phone: '8939021145',
      email: '',
      addresses: [
        { id: 'A-51', label: 'Home', line1: '9, Kumaran Nagar', line2: 'Kolathur', landmark: '', pincode: '600099', isDefault: true },
      ],
    },
    {
      id: 'C-1006',
      name: 'Meena Sundaram',
      phone: '9840562219',
      email: '',
      addresses: [
        { id: 'A-61', label: 'Home', line1: '31, Venus Nagar', line2: 'Kolathur', landmark: '', pincode: '600099', isDefault: true },
      ],
    },
    {
      id: 'C-1007',
      name: 'Vignesh Kumar',
      phone: '7299043318',
      email: '',
      addresses: [
        { id: 'A-71', label: 'Home', line1: '12, Srinivasa Nagar', line2: 'Kolathur', landmark: '', pincode: '600099', isDefault: true },
      ],
    },
  ];
}

function technicians(now: number): Technician[] {
  const base = {
    email: '',
    categories: ['cat-electrical'],
    dateOverrides: {},
    locationEnabled: true,
    online: true,
  };
  return [
    {
      ...base,
      id: 'T-101',
      name: 'Murugan Selvam',
      phone: '9840011223',
      subCategories: ['sub-fan', 'sub-switch'],
      services: ['svc-fan-repair', 'svc-fan-install', 'svc-regulator', 'svc-switch-repair'],
      areas: ['600099', '600082'],
      approval: 'approved',
      rating: 4.8,
      ratingCount: 126,
      weeklySlots: ['s09', 's11', 's13', 's15'],
      documents: { idProof: 'verified', addressProof: 'verified' },
      joinedAt: now - 210 * D,
    },
    {
      ...base,
      id: 'T-102',
      name: 'Karthik Raja',
      phone: '9884055667',
      subCategories: ['sub-fan', 'sub-light'],
      services: ['svc-fan-repair', 'svc-tubelight'],
      areas: ['600099'],
      approval: 'approved',
      rating: 4.6,
      ratingCount: 88,
      weeklySlots: ['s09', 's11', 's13'],
      documents: { idProof: 'verified', addressProof: 'verified' },
      joinedAt: now - 160 * D,
    },
    {
      ...base,
      id: 'T-103',
      name: 'Senthil Kumar',
      phone: '9790033445',
      subCategories: ['sub-fan'],
      services: ['svc-fan-repair'],
      areas: ['600099'],
      approval: 'pending',
      rating: 0,
      ratingCount: 0,
      weeklySlots: ['s09', 's11', 's13', 's15', 's17'],
      documents: { idProof: 'submitted', addressProof: 'submitted' },
      joinedAt: now - 2 * D,
    },
    {
      ...base,
      id: 'T-104',
      name: 'Abdul Rahman',
      phone: '9551022334',
      subCategories: ['sub-fan', 'sub-mcb'],
      services: ['svc-fan-repair', 'svc-mcb'],
      areas: ['600099'],
      approval: 'suspended',
      rating: 4.1,
      ratingCount: 37,
      weeklySlots: ['s13', 's15', 's17'],
      documents: { idProof: 'verified', addressProof: 'verified' },
      joinedAt: now - 300 * D,
    },
    {
      ...base,
      id: 'T-105',
      name: 'Dinesh Babu',
      phone: '9677088990',
      subCategories: ['sub-fan'],
      services: ['svc-fan-repair'],
      areas: ['600011'],
      approval: 'approved',
      rating: 4.7,
      ratingCount: 54,
      weeklySlots: ['s09', 's11', 's13', 's15', 's17'],
      documents: { idProof: 'verified', addressProof: 'verified' },
      joinedAt: now - 90 * D,
    },
  ];
}

let evSeq = 0;
const ev = (at: number, actor: BookingEvent['actor'], label: string, tone?: BookingEvent['tone'], detail?: string): BookingEvent => ({
  id: `ev-seed-${++evSeq}`,
  at,
  actor,
  label,
  tone,
  detail,
});

function bookings(now: number, cs: Customer[]): Booking[] {
  const today = toISODate(now);
  const addr = (cid: string) => cs.find((c) => c.id === cid)!.addresses[0]!;
  const phone = (cid: string) => cs.find((c) => c.id === cid)!.phone;
  const b = (p: Partial<Booking> & Pick<Booking, 'id' | 'customerId' | 'date' | 'slotId' | 'status'>): Booking => ({
    code: null,
    serviceId: 'svc-fan-repair',
    pincode: '600099',
    address: addr(p.customerId),
    contactPhone: phone(p.customerId),
    basePrice: 249,
    taxAmount: 0,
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
    createdAt: now,
    paidAt: null,
    completedAt: null,
    pendingSince: null,
    closedAt: null,
    cancelledAt: null,
    ...p,
  });
  const otp = (type: 'start' | 'completion' | 'collection', code: string, at: number, verified: boolean) => ({
    type,
    code,
    createdAt: at,
    failedAttempts: 0,
    verifiedAt: verified ? at + H : null,
  });
  const pay = (id: string, amount: number, at: number, type: 'initial' | 'additional' = 'initial') => ({
    id,
    type,
    amount,
    method: 'online' as const,
    status: 'success' as const,
    ref: `SIMPAY${id.toUpperCase()}`,
    at,
  });
  const log = (id: string, tech: string, at: number) => ({ id, at, technicianId: tech, method: 'auto' as const, assignedBy: 'System', reassignedFrom: null });

  const pendingCharge = (id: string, tech: string, amount: number, reason: string, at: number) => ({
    id,
    technicianId: tech,
    amount,
    reason,
    approxPriceReference: 249,
    status: 'approved' as const,
    paymentStatus: 'unpaid' as const,
    paymentMode: null,
    requestedAt: at,
    respondedAt: at + 0.1 * H,
    collectedAt: null,
    collectionRequestedAt: null,
  });

  const closedTimeline = (t0: number, techName: string, extra: BookingEvent[] = [], pending = false) => [
    ev(t0, 'customer', 'Booking created'),
    ev(t0 + 0.05 * H, 'customer', 'Payment successful', 'success'),
    ev(t0 + 0.06 * H, 'system', `Auto-assigned to ${techName}`),
    ev(t0 + 0.3 * H, 'technician', 'Job accepted'),
    ev(t0 + 20 * H, 'technician', 'En route'),
    ev(t0 + 20.5 * H, 'technician', 'Arrived'),
    ev(t0 + 20.6 * H, 'technician', 'Start OTP verified · work started', 'success'),
    ...extra,
    ev(t0 + 21.6 * H, 'technician', 'Complete work tapped · completion OTP generated'),
    ev(t0 + 21.7 * H, 'technician', 'Completion OTP verified', 'success'),
    pending
      ? ev(t0 + 21.7 * H, 'system', 'Moved to Pending collection · extra charge unpaid', 'warning')
      : ev(t0 + 21.7 * H, 'system', 'Job closed', 'success'),
  ];

  const t1 = now - 13 * D;
  const t2 = now - 4 * D;
  const t3 = now - 2 * D;
  const t4 = now - 10 * D;
  const t8 = now - 6 * D;

  return [
    b({
      id: 'b-seed-1',
      code: 'HT-24038',
      customerId: 'C-1001',
      date: toISODate(t1 + D),
      slotId: 's11',
      status: 'completed',
      technicianId: 'T-101',
      assignmentMethod: 'auto',
      otps: { start: otp('start', '5821', t1, true), completion: otp('completion', '3907', t1 + 21 * H, true) },
      payments: [pay('p-s1', 249, t1)],
      events: closedTimeline(t1, 'Murugan Selvam'),
      assignmentLog: [log('al-s1', 'T-101', t1)],
      rating: { stars: 5, comment: 'Quick and neat work.', at: t1 + 22 * H },
      createdAt: t1,
      paidAt: t1,
      completedAt: t1 + 21.7 * H,
      closedAt: t1 + 21.7 * H,
    }),
    b({
      id: 'b-seed-2',
      code: 'HT-24044',
      customerId: 'C-1001',
      address: cs[0]!.addresses[1]!,
      date: toISODate(t2 + D),
      slotId: 's13',
      status: 'pending_collection',
      technicianId: 'T-101',
      assignmentMethod: 'auto',
      otps: { start: otp('start', '7316', t2, true), completion: otp('completion', '2648', t2 + 21 * H, true) },
      charge: pendingCharge('ch-s2', 'T-101', 180, 'Fan bearing worn out. Replaced bearing set.', t2 + 21 * H),
      payments: [pay('p-s2', 249, t2)],
      events: closedTimeline(
        t2,
        'Murugan Selvam',
        [
          ev(t2 + 21 * H, 'technician', 'Additional charge sent · ₹180', 'warning', 'Fan bearing worn out. Replaced bearing set.'),
          ev(t2 + 21.1 * H, 'customer', 'Additional charge approved', 'success'),
        ],
        true,
      ),
      assignmentLog: [log('al-s2', 'T-101', t2)],
      issue: { description: 'Office fan makes a grinding noise at high speed.', tags: ['Making noise'], photos: [], video: null, updatedAt: t2 + H },
      createdAt: t2,
      paidAt: t2,
      completedAt: t2 + 21.7 * H,
      pendingSince: now - 3 * D,
    }),
    b({
      id: 'b-seed-3',
      code: 'HT-24047',
      customerId: 'C-1002',
      date: toISODate(t3 + D),
      slotId: 's09',
      status: 'pending_collection',
      technicianId: 'T-101',
      assignmentMethod: 'auto',
      otps: { start: otp('start', '4472', t3, true), completion: otp('completion', '9135', t3 + 21 * H, true) },
      charge: pendingCharge('ch-s3', 'T-101', 120, 'Capacitor replaced (2.5 µF).', t3 + 21 * H),
      payments: [pay('p-s3', 249, t3)],
      events: closedTimeline(
        t3,
        'Murugan Selvam',
        [
          ev(t3 + 21 * H, 'technician', 'Additional charge sent · ₹120', 'warning', 'Capacitor replaced (2.5 µF).'),
          ev(t3 + 21.1 * H, 'customer', 'Additional charge approved', 'success'),
        ],
        true,
      ),
      assignmentLog: [log('al-s3', 'T-101', t3)],
      createdAt: t3,
      paidAt: t3,
      completedAt: t3 + 21.7 * H,
      pendingSince: now - 1 * D,
    }),
    b({
      id: 'b-seed-4',
      code: 'HT-24036',
      customerId: 'C-1003',
      date: toISODate(t4 + D),
      slotId: 's15',
      status: 'pending_collection',
      technicianId: 'T-101',
      assignmentMethod: 'auto',
      otps: { start: otp('start', '6604', t4, true), completion: otp('completion', '1759', t4 + 21 * H, true) },
      charge: pendingCharge('ch-s4', 'T-101', 350, 'Regulator point rewired; burnt wire replaced.', t4 + 21 * H),
      payments: [pay('p-s4', 249, t4)],
      events: closedTimeline(
        t4,
        'Murugan Selvam',
        [
          ev(t4 + 21 * H, 'technician', 'Additional charge sent · ₹350', 'warning', 'Regulator point rewired; burnt wire replaced.'),
          ev(t4 + 21.1 * H, 'customer', 'Additional charge approved', 'success'),
        ],
        true,
      ),
      assignmentLog: [log('al-s4', 'T-101', t4)],
      createdAt: t4,
      paidAt: t4,
      completedAt: t4 + 21.7 * H,
      pendingSince: now - 9 * D,
    }),
    b({
      id: 'b-seed-5',
      code: 'HT-24049',
      customerId: 'C-1004',
      date: addDays(today, 1),
      slotId: 's17',
      status: 'payment_completed',
      needsManualAssignment: true,
      otps: { start: otp('start', '8240', now - 5 * H, false) },
      payments: [pay('p-s5', 249, now - 5 * H)],
      events: [
        ev(now - 5.1 * H, 'customer', 'Booking created'),
        ev(now - 5 * H, 'customer', 'Payment successful', 'success'),
        ev(now - 5 * H, 'system', 'Availability changed during payment', 'warning', 'The last eligible technician was booked before payment completed.'),
        ev(now - 5 * H, 'system', 'Auto-assignment failed · flagged for Admin', 'danger'),
      ],
      createdAt: now - 5.1 * H,
      paidAt: now - 5 * H,
    }),
    b({
      id: 'b-seed-6',
      code: 'HT-24050',
      customerId: 'C-1005',
      date: addDays(today, 1),
      slotId: 's11',
      status: 'accepted',
      technicianId: 'T-102',
      assignmentMethod: 'auto',
      otps: { start: otp('start', '3185', now - 3 * H, false) },
      payments: [pay('p-s6', 249, now - 3 * H)],
      events: [
        ev(now - 3.1 * H, 'customer', 'Booking created'),
        ev(now - 3 * H, 'customer', 'Payment successful', 'success'),
        ev(now - 3 * H, 'system', 'Auto-assigned to Karthik Raja'),
        ev(now - 2.5 * H, 'technician', 'Job accepted'),
      ],
      assignmentLog: [log('al-s6', 'T-102', now - 3 * H)],
      createdAt: now - 3.1 * H,
      paidAt: now - 3 * H,
    }),
    b({
      id: 'b-seed-7',
      customerId: 'C-1006',
      date: addDays(today, 2),
      slotId: 's09',
      status: 'created',
      payments: [{ id: 'p-s7', type: 'initial', amount: 249, method: 'online', status: 'failed', ref: 'SIMPAYFAIL7', at: now - 1.5 * H }],
      events: [ev(now - 1.6 * H, 'customer', 'Booking created'), ev(now - 1.5 * H, 'customer', 'Payment failed', 'danger', 'Bank declined (simulated)')],
      createdAt: now - 1.6 * H,
    }),
    b({
      id: 'b-seed-8',
      code: 'HT-24041',
      customerId: 'C-1007',
      date: toISODate(t8 + D),
      slotId: 's09',
      status: 'completed',
      technicianId: 'T-102',
      assignmentMethod: 'auto',
      otps: { start: otp('start', '2093', t8, true), completion: otp('completion', '6718', t8 + 21 * H, true) },
      charge: {
        id: 'ch-s8',
        technicianId: 'T-102',
        amount: 450,
        reason: 'Motor winding needs replacement.',
        approxPriceReference: 249,
        status: 'rejected',
        paymentStatus: 'unpaid',
        paymentMode: null,
        requestedAt: t8 + 21 * H,
        respondedAt: t8 + 21.2 * H,
        collectedAt: null,
        collectionRequestedAt: null,
      },
      payments: [pay('p-s8', 249, t8)],
      events: closedTimeline(t8, 'Karthik Raja', [
        ev(t8 + 21 * H, 'technician', 'Additional charge sent · ₹450', 'warning', 'Motor winding needs replacement.'),
        ev(t8 + 21.2 * H, 'customer', 'Additional charge rejected · bill stays at base price'),
      ]),
      assignmentLog: [log('al-s8', 'T-102', t8)],
      rating: { stars: 4, comment: '', at: t8 + 22 * H },
      createdAt: t8,
      paidAt: t8,
      completedAt: t8 + 21.7 * H,
      closedAt: t8 + 21.7 * H,
    }),
  ];
}

export function createSeed(now = Date.now()): DemoData {
  evSeq = 0;
  const cs = customers();
  const notifyMe: NotifyMeRequest[] = [
    ['600011', 'C-2001', '9876501234', 6],
    ['600011', 'C-2002', '9123409876', 30],
    ['600011', null, '9500012345', 52],
    ['600082', 'C-2003', '9789012345', 12],
    ['600082', null, '9445566778', 70],
    ['600049', 'C-2004', '9600011122', 26],
    ['600040', null, '9840099887', 44],
  ].map(([pincode, customerId, phone, hoursAgo], i) => ({
    id: `nm-seed-${i}`,
    pincode: pincode as string,
    customerId: customerId as string | null,
    phone: phone as string,
    at: now - (hoursAgo as number) * H,
  }));

  return {
    version: DATA_VERSION,
    config: structuredClone(DEFAULT_CONFIG),
    customers: cs,
    technicians: technicians(now),
    bookings: bookings(now, cs),
    notifications: [
      {
        id: 'n-seed-1',
        audience: 'admin',
        recipientId: '',
        bookingId: 'b-seed-5',
        title: 'HT-24049 needs manual assignment',
        body: 'Paid booking for tomorrow 5–7 PM. No eligible technician.',
        at: now - 5 * H,
        read: false,
        channel: 'in_app',
      },
      {
        id: 'n-seed-2',
        audience: 'admin',
        recipientId: '',
        bookingId: null,
        title: 'New technician awaiting approval',
        body: 'Senthil Kumar submitted documents.',
        at: now - 2 * D,
        read: false,
        channel: 'in_app',
      },
      {
        id: 'n-seed-3',
        audience: 'technician',
        recipientId: 'T-101',
        bookingId: 'b-seed-4',
        title: 'Collection overdue · HT-24036',
        body: '₹350 from Fathima Begum is unpaid for more than a week.',
        at: now - 2 * H,
        read: false,
        channel: 'push',
      },
    ],
    notifyMe,
    activity: [
      { id: 'ac-seed-1', at: now - 5 * H, actor: 'System', text: 'Auto-assignment failed for HT-24049 (5–7 PM, 600099).', bookingId: 'b-seed-5' },
      { id: 'ac-seed-2', at: now - 3 * H, actor: 'System', text: 'HT-24050 auto-assigned to Karthik Raja (T-102).', bookingId: 'b-seed-6' },
      { id: 'ac-seed-3', at: now - 2 * D, actor: 'System', text: 'Senthil Kumar (T-103) registered and is awaiting approval.', bookingId: null },
    ],
    customerSession: {
      customerId: DEMO_CUSTOMER_ID,
      stage: 'phone',
      phone: '',
      pincode: null,
      notificationPermission: 'unset',
      locationPermission: 'unset',
    },
    techSession: { technicianId: null, stage: 'phone', phone: '' },
    clockOffsetMs: 0,
    seq: 24051,
  };
}
