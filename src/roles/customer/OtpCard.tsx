import { KeyRound } from 'lucide-react';
import { SimTag } from '../../components/ui';
import type { Booking, OtpType } from '../../domain/types';

const COPY: Record<OtpType, { title: string; hint: string }> = {
  start: { title: 'Start code', hint: 'Share only when the technician has arrived. They enter it to start work.' },
  completion: { title: 'Completion code', hint: 'Check the work first. Share this code only if you are satisfied.' },
  collection: { title: 'Collection code', hint: 'Share with the technician to confirm the extra charge payment and close the job.' },
};

/** Which service code the customer should see right now, if any. */
export function currentOtp(b: Booking): OtpType | null {
  if (['payment_completed', 'assigned', 'accepted', 'en_route', 'arrived'].includes(b.status) && b.otps.start && !b.otps.start.verifiedAt) return 'start';
  if (b.status === 'awaiting_completion' && b.otps.completion && !b.otps.completion.verifiedAt) return 'completion';
  if (b.status === 'pending_collection' && b.otps.collection && !b.otps.collection.verifiedAt) return 'collection';
  return null;
}

export function OtpCard({ booking }: { booking: Booking }) {
  const type = currentOtp(booking);
  if (!type) return null;
  const otp = booking.otps[type]!;
  const urgent = (type === 'start' && booking.status === 'arrived') || type !== 'start';
  return (
    <section aria-label={COPY[type].title} className={`rounded-2xl border p-4 ${urgent ? 'border-brand-700 bg-brand-50' : 'border-line bg-surface'}`}>
      <div className="flex items-center gap-2">
        <KeyRound className="size-5 text-brand-700" aria-hidden />
        <h2 className="flex-1 font-bold">{COPY[type].title}</h2>
        <SimTag>Demo code</SimTag>
      </div>
      <p className="mt-3 text-center text-4xl font-extrabold tracking-[0.35em] text-brand-800 tabular" aria-label={`${COPY[type].title}: ${otp.code.split('').join(' ')}`}>
        {otp.code}
      </p>
      <p className="mt-2 text-center text-[13px] text-ink-2">{COPY[type].hint}</p>
      {otp.failedAttempts > 0 && (
        <p className="mt-2 text-center text-xs font-semibold text-amber-800">
          {otp.failedAttempts} wrong attempt{otp.failedAttempts > 1 ? 's' : ''} by the technician so far.
        </p>
      )}
    </section>
  );
}
