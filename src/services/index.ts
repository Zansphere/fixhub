/**
 * Integration seams. Every external dependency in the SRS (SMS/OTP provider,
 * payment gateway, push, cloud storage, geolocation) sits behind one of these
 * interfaces. The demo ships simulated implementations only; production swaps
 * them for real adapters without touching screens or the booking store.
 */
import { DEMO_LOGIN_OTP, MEDIA_LIMITS } from '../domain/config';
import type { IssuePhoto, IssueVideo } from '../domain/types';

export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ---------- OTP ----------
export interface OtpService {
  sendLoginOtp(phone: string): Promise<void>;
  verifyLoginOtp(phone: string, code: string): Promise<boolean>;
  /** Service codes (start / completion / collection) — distinct per booking (BR-4). */
  generateServiceCode(avoid: string[]): string;
}

export const otpService: OtpService = {
  async sendLoginOtp() {
    await wait(500);
  },
  async verifyLoginOtp(_phone, code) {
    await wait(400);
    return code === DEMO_LOGIN_OTP;
  },
  generateServiceCode(avoid) {
    let code = '';
    do {
      code = String(1000 + Math.floor(Math.random() * 9000));
    } while (avoid.includes(code) || code === DEMO_LOGIN_OTP.slice(0, 4));
    return code;
  },
};

// ---------- Payments ----------
export type SimulatedOutcome = 'success' | 'failed' | 'incomplete';
export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'wallet';

export interface PaymentService {
  checkout(req: { amount: number; method: PaymentMethod; outcome: SimulatedOutcome }): Promise<{ status: SimulatedOutcome; ref: string }>;
}

export const paymentService: PaymentService = {
  async checkout({ outcome }) {
    await wait(1100);
    return { status: outcome, ref: `SIMPAY${Date.now().toString(36).toUpperCase()}` };
  },
};

// ---------- Push ----------
export interface PushService {
  requestPermission(userChoice: 'allow' | 'deny'): Promise<'granted' | 'denied'>;
}

export const pushService: PushService = {
  async requestPermission(choice) {
    await wait(250);
    return choice === 'allow' ? 'granted' : 'denied';
  },
};

// ---------- Location ----------
export interface LocationService {
  detect(userChoice: 'allow' | 'deny'): Promise<{ status: 'granted'; pincode: string } | { status: 'denied' }>;
}

export const locationService: LocationService = {
  async detect(choice) {
    await wait(900);
    // Simulated: the demo device is in Kolathur.
    return choice === 'allow' ? { status: 'granted', pincode: '600099' } : { status: 'denied' };
  },
};

// ---------- Uploads ----------
export interface UploadService {
  preparePhoto(file: File): Promise<IssuePhoto>;
  inspectVideo(file: File): Promise<IssueVideo>;
}

function downscale(file: File, max = 360): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This file could not be read as an image.'));
    };
    img.src = url;
  });
}

export const uploadService: UploadService = {
  async preparePhoto(file) {
    if (!file.type.startsWith('image/')) throw new Error(`${file.name} is not an image.`);
    const dataUrl = await downscale(file);
    await wait(300);
    return { id: `ph-${Math.random().toString(36).slice(2, 9)}`, name: file.name, dataUrl };
  },
  async inspectVideo(file) {
    if (!file.type.startsWith('video/')) throw new Error(`${file.name} is not a video.`);
    const sizeMB = Math.round((file.size / 1_048_576) * 10) / 10;
    if (sizeMB > MEDIA_LIMITS.videoMaxMB) throw new Error(`Video is ${sizeMB} MB. The limit is ${MEDIA_LIMITS.videoMaxMB} MB.`);
    const durationSec = await new Promise<number | null>((resolve) => {
      const url = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => {
        URL.revokeObjectURL(url);
        resolve(Number.isFinite(v.duration) ? Math.round(v.duration) : null);
      };
      v.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      v.src = url;
    });
    if (durationSec !== null && durationSec > MEDIA_LIMITS.videoMaxSec)
      throw new Error(`Video is ${durationSec} s long. The limit is ${MEDIA_LIMITS.videoMaxSec} s.`);
    await wait(600);
    return { name: file.name, sizeMB, durationSec };
  },
};
