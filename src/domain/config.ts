import type { Config } from './types';

/**
 * Default, editable configuration for the Kolathur pilot.
 * Everything here can be changed from Admin → Catalogue / Areas / Settings
 * and is persisted with the rest of the demo state.
 */
export const DEFAULT_CONFIG: Config = {
  categories: [
    { id: 'cat-electrical', name: 'Electrical', description: 'Fans, switches, wiring and lights', icon: 'zap', active: true },
    { id: 'cat-ac', name: 'AC service', description: 'Servicing and gas top-up', icon: 'snowflake', active: false },
    { id: 'cat-washing', name: 'Washing machine', description: 'Repairs for top and front load', icon: 'washing-machine', active: false },
    { id: 'cat-fridge', name: 'Refrigerator', description: 'Cooling and compressor issues', icon: 'refrigerator', active: false },
    { id: 'cat-plumbing', name: 'Plumbing', description: 'Taps, leaks and fittings', icon: 'droplets', active: false },
  ],
  subCategories: [
    { id: 'sub-fan', categoryId: 'cat-electrical', name: 'Fan', description: 'Ceiling, wall and exhaust fans', icon: 'fan' },
    { id: 'sub-switch', categoryId: 'cat-electrical', name: 'Switchboard & wiring', description: 'Switches, sockets and wiring faults', icon: 'toggle-left' },
    { id: 'sub-light', categoryId: 'cat-electrical', name: 'Light fixture', description: 'Tube lights, LED panels and holders', icon: 'lightbulb' },
    { id: 'sub-mcb', categoryId: 'cat-electrical', name: 'MCB & fuse', description: 'Tripping, replacement and DB checks', icon: 'shield' },
    { id: 'sub-inverter', categoryId: 'cat-electrical', name: 'Inverter', description: 'Inverter and battery checks', icon: 'battery-charging' },
    { id: 'sub-doorbell', categoryId: 'cat-electrical', name: 'Doorbell', description: 'Install and repair', icon: 'bell-ring' },
  ],
  services: [
    {
      id: 'svc-fan-repair',
      subCategoryId: 'sub-fan',
      name: 'Fan Repair',
      description: 'Diagnosis and repair of a ceiling or wall fan. Spare parts, if needed, are quoted on site.',
      basePrice: 249,
      active: true,
      issueTags: ['Fan not spinning', 'Making noise', 'Regulator issue', 'Wobbling', 'Slow speed'],
      activeAreas: ['600099'],
    },
    {
      id: 'svc-fan-install',
      subCategoryId: 'sub-fan',
      name: 'Fan Installation',
      description: 'Install a new ceiling fan on an existing hook and point.',
      basePrice: 299,
      active: false,
      issueTags: [],
      activeAreas: ['600099'],
    },
    {
      id: 'svc-regulator',
      subCategoryId: 'sub-fan',
      name: 'Fan Regulator Replacement',
      description: 'Replace a faulty regulator. Regulator cost extra.',
      basePrice: 149,
      active: false,
      issueTags: [],
      activeAreas: ['600099'],
    },
    {
      id: 'svc-switch-repair',
      subCategoryId: 'sub-switch',
      name: 'Switch / Socket Repair',
      description: 'Repair or replace up to two switches or sockets.',
      basePrice: 129,
      active: false,
      issueTags: [],
      activeAreas: ['600099'],
    },
    {
      id: 'svc-tubelight',
      subCategoryId: 'sub-light',
      name: 'Tube Light Repair',
      description: 'Fix flickering or non-working tube lights.',
      basePrice: 149,
      active: false,
      issueTags: [],
      activeAreas: ['600099'],
    },
    {
      id: 'svc-mcb',
      subCategoryId: 'sub-mcb',
      name: 'MCB Replacement',
      description: 'Replace a single-pole MCB. MCB cost extra.',
      basePrice: 199,
      active: false,
      issueTags: [],
      activeAreas: ['600099'],
    },
    {
      id: 'svc-inverter',
      subCategoryId: 'sub-inverter',
      name: 'Inverter Check-up',
      description: 'Inspect inverter, wiring and battery health.',
      basePrice: 349,
      active: false,
      issueTags: [],
      activeAreas: ['600099'],
    },
    {
      id: 'svc-doorbell',
      subCategoryId: 'sub-doorbell',
      name: 'Doorbell Installation',
      description: 'Install a wired doorbell at an existing point.',
      basePrice: 149,
      active: false,
      issueTags: [],
      activeAreas: ['600099'],
    },
  ],
  areas: [
    { pincode: '600099', locality: 'Kolathur', city: 'Chennai', status: 'active' },
    { pincode: '600082', locality: 'Peravallur', city: 'Chennai', status: 'coming_soon' },
    { pincode: '600011', locality: 'Perambur', city: 'Chennai', status: 'coming_soon' },
    { pincode: '600049', locality: 'Villivakkam', city: 'Chennai', status: 'inactive' },
  ],
  slots: [
    { id: 's09', label: '9–11 AM', start: '09:00', end: '11:00', enabled: true },
    { id: 's11', label: '11 AM–1 PM', start: '11:00', end: '13:00', enabled: true },
    { id: 's13', label: '1–3 PM', start: '13:00', end: '15:00', enabled: true },
    { id: 's15', label: '3–5 PM', start: '15:00', end: '17:00', enabled: true },
    { id: 's17', label: '5–7 PM', start: '17:00', end: '19:00', enabled: true },
  ],
  bookingWindowDays: 7,
  minLeadMinutes: 60,
  taxes: { enabled: false, label: 'GST', ratePct: 18 },
  assignmentRule: 'least_busy',
};

export const ASSIGNMENT_RULE_LABELS: Record<Config['assignmentRule'], { label: string; description: string }> = {
  least_busy: {
    label: 'Least busy first (demo default)',
    description: 'Fewest jobs on the booking date, then higher rating, then lower technician ID.',
  },
  highest_rating: {
    label: 'Highest rating first',
    description: 'Higher rating, then fewer jobs that day, then lower technician ID.',
  },
  roster_order: {
    label: 'Roster order',
    description: 'Lowest technician ID among eligible technicians.',
  },
};

/** Demo login OTP for customers and technicians (simulated SMS). */
export const DEMO_LOGIN_OTP = '123456';

/** Upload caps from FR-3.2 (example values in the SRS). */
export const MEDIA_LIMITS = { videoMaxMB: 50, videoMaxSec: 60, maxPhotos: 5, descriptionMax: 500 };
