import {
  BatteryCharging,
  Bell,
  BellRing,
  Droplets,
  Fan,
  Lightbulb,
  Refrigerator,
  Shield,
  Snowflake,
  ToggleLeft,
  WashingMachine,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatDate, formatDateTime, formatINR, formatPhone, timeAgo } from '../domain/format';
import { STATUS_META } from '../domain/machine';
import { billFor } from '../domain/pricing';
import type { AppNotification, Audience, Booking, BookingEvent, Config } from '../domain/types';
import { nowOf, useDemo } from '../store/store';
import { Badge, cx, EmptyState, Row } from './ui';

export const ICONS: Record<string, LucideIcon> = {
  zap: Zap,
  snowflake: Snowflake,
  'washing-machine': WashingMachine,
  refrigerator: Refrigerator,
  droplets: Droplets,
  fan: Fan,
  'toggle-left': ToggleLeft,
  lightbulb: Lightbulb,
  shield: Shield,
  'battery-charging': BatteryCharging,
  'bell-ring': BellRing,
};
export const iconFor = (name: string): LucideIcon => ICONS[name] ?? Wrench;

/** Demo-clock "now" that refreshes every 30 s and on any store change. */
export function useNow() {
  const offset = useDemo((s) => s.data.clockOffsetMs);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  return nowOf({ clockOffsetMs: offset });
}

export const slotLabel = (config: Config, slotId: string) => config.slots.find((s) => s.id === slotId)?.label ?? slotId;
export const serviceOf = (config: Config, id: string) => config.services.find((s) => s.id === id);

export function scheduleText(config: Config, b: Pick<Booking, 'date' | 'slotId'>) {
  return `${formatDate(b.date)}, ${slotLabel(config, b.slotId)}`;
}

export function StatusBadge({ booking, audience = 'admin' }: { booking: Booking; audience?: Audience }) {
  const meta = STATUS_META[booking.status];
  if (booking.status === 'payment_completed' && booking.needsManualAssignment)
    return <Badge tone="danger">{audience === 'customer' ? 'Confirmed · awaiting assignment' : 'Awaiting manual assignment'}</Badge>;
  if (booking.status === 'pending_collection' && booking.charge && booking.charge.paymentStatus !== 'unpaid')
    return <Badge tone="warning">{audience === 'customer' ? 'Share collection code' : 'Awaiting collection OTP'}</Badge>;
  return <Badge tone={meta.tone}>{audience === 'customer' ? meta.customerLabel : meta.label}</Badge>;
}

const ACTOR_LABEL: Record<BookingEvent['actor'], string> = { customer: 'Customer', technician: 'Technician', admin: 'Admin', system: 'System' };
const EVENT_DOT: Record<NonNullable<BookingEvent['tone']>, string> = {
  default: 'bg-ink-3',
  success: 'bg-green-700',
  warning: 'bg-amber-800',
  danger: 'bg-red-700',
};

export function Timeline({ events, newestFirst = false, compact }: { events: BookingEvent[]; newestFirst?: boolean; compact?: boolean }) {
  const list = newestFirst ? [...events].reverse() : events;
  if (list.length === 0) return <p className="text-sm text-ink-3">No events yet.</p>;
  return (
    <ol className="relative">
      {list.map((e, i) => (
        <li key={e.id} className="relative flex gap-3 pb-3.5 last:pb-0">
          {i < list.length - 1 && <span className="absolute top-3 left-[5px] h-full w-px bg-line" aria-hidden />}
          <span className={cx('relative mt-1.5 size-[11px] shrink-0 rounded-full ring-4 ring-surface', EVENT_DOT[e.tone ?? 'default'])} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-snug">{e.label}</p>
            {e.detail && <p className="text-[13px] text-ink-2">{e.detail}</p>}
            <p className="text-xs text-ink-3">
              {formatDateTime(e.at)}
              {!compact && ` · ${ACTOR_LABEL[e.actor]}`}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Customer-app layout for an additional charge (SRS §6.2 / FR-11.3). */
export function CustomerChargeTable({ booking }: { booking: Booking }) {
  const ch = booking.charge!;
  const base = booking.basePrice + booking.taxAmount;
  return (
    <dl className="text-sm">
      <Row label="Original base price" value={formatINR(base)} />
      <Row label="Additional charge" value={formatINR(ch.amount)} />
      <Row label={ch.status === 'pending' ? 'Total if accepted' : 'Final amount so far'} value={formatINR(base + ch.amount)} strong className="border-t border-line pt-2" />
      <Row label="Extra charge to pay (over base price)" value={formatINR(ch.amount)} className="rounded-lg bg-amber-50 px-2 text-amber-800 [&_dt]:text-amber-800" />
    </dl>
  );
}

export function BillTable({ booking, audience }: { booking: Booking; audience: Audience }) {
  const bill = billFor(booking);
  const ch = booking.charge;
  return (
    <dl className="text-sm">
      <Row label="Base price" value={formatINR(bill.base)} />
      {bill.tax > 0 && <Row label="Taxes" value={formatINR(bill.tax)} />}
      {ch?.status === 'approved' && <Row label="Additional charge (approved)" value={formatINR(ch.amount)} />}
      {ch?.status === 'pending' && <Row label="Additional charge (awaiting approval)" value={<span className="text-amber-800">{formatINR(ch.amount)} · not added</span>} muted />}
      {ch?.status === 'rejected' && <Row label="Additional charge (rejected)" value={<span className="line-through">{formatINR(ch.amount)}</span>} muted />}
      <Row label={audience === 'technician' ? 'Total amount' : 'Final amount'} value={formatINR(bill.total)} strong className="border-t border-line pt-2" />
      <Row label="Paid" value={formatINR(bill.paid)} />
      {bill.due > 0 && booking.status !== 'created' && <Row label="Balance due" value={<span className="font-bold text-amber-800">{formatINR(bill.due)}</span>} />}
    </dl>
  );
}

export function NotificationList({ audience, recipientId, onOpen }: { audience: Audience; recipientId: string; onOpen: (n: AppNotification) => void }) {
  const items = useDemo((s) => s.data.notifications.filter((n) => n.audience === audience && n.recipientId === recipientId));
  const now = useNow();
  if (items.length === 0)
    return (
      <EmptyState icon={Bell} title="No notifications yet">
        Booking updates will show up here.
      </EmptyState>
    );
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {items.map((n) => (
        <li key={n.id}>
          <button type="button" onClick={() => onOpen(n)} className="flex w-full gap-3 px-4 py-3.5 text-left hover:bg-canvas">
            <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-brand-700')} aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className={cx('text-sm', n.read ? 'font-medium' : 'font-bold')}>{n.title}</span>
                <span className="shrink-0 text-xs text-ink-3">{timeAgo(n.at, now)}</span>
              </span>
              <span className="mt-0.5 block text-[13px] text-ink-2">{n.body}</span>
              <span className="mt-1 flex items-center gap-2 text-xs text-ink-3">
                {!n.read && <span className="sr-only">Unread.</span>}
                {n.channel === 'push' ? 'Push (simulated)' : 'In-app'}
                {n.bookingId && <span className="font-semibold text-brand-700">Open booking →</span>}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function useUnread(audience: Audience, recipientId: string) {
  return useDemo((s) => s.data.notifications.filter((n) => n.audience === audience && n.recipientId === recipientId && !n.read).length);
}

/** Generates a demo invoice file (HTML) and downloads it. */
export function downloadInvoice(b: Booking, config: Config, customerName: string, techName: string | null) {
  const bill = billFor(b);
  const svc = serviceOf(config, b.serviceId);
  const row = (l: string, v: string, strong = false) => `<tr><td${strong ? ' style="font-weight:700"' : ''}>${l}</td><td style="text-align:right${strong ? ';font-weight:700' : ''}">${v}</td></tr>`;
  const closed = b.status === 'completed';
  const html = `<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><title>HelpTab ${closed ? 'invoice' : 'receipt'} ${b.code}</title>
<style>body{font-family:system-ui,sans-serif;color:#1f2328;max-width:640px;margin:40px auto;padding:0 20px}h1{color:#0f5e5a;margin:0}table{width:100%;border-collapse:collapse;margin-top:16px}td{padding:8px 0;border-bottom:1px solid #e6dfd3}.muted{color:#636970;font-size:14px}.demo{border:1px dashed #636970;padding:8px 12px;border-radius:8px;font-size:13px;color:#636970;margin-top:24px}</style></head><body>
<h1>HelpTab</h1><p class="muted">by Zansphere · Kolathur, Chennai</p>
<h2>${closed ? 'Final invoice' : 'Payment receipt'} · ${b.code}</h2>
<p class="muted">Issued ${formatDateTime(Date.now())}</p>
<table>
${row('Customer', customerName)}
${row('Visit contact', formatPhone(b.contactPhone))}
${row('Address', `${b.address.line1}, ${b.address.line2} ${b.address.pincode}`)}
${row('Service', svc?.name ?? '')}
${row('Scheduled', scheduleText(config, b))}
${techName ? row('Technician', techName) : ''}
</table>
<table>
${row('Base price', formatINR(bill.base))}
${bill.tax ? row(config.taxes.label, formatINR(bill.tax)) : ''}
${b.charge?.status === 'approved' ? row(`Additional charge — ${b.charge.reason}`, formatINR(b.charge.amount)) : ''}
${b.charge?.status === 'rejected' ? row('Additional charge (rejected, not billed)', formatINR(0)) : ''}
${row('Final amount', formatINR(bill.total), true)}
${b.payments
  .filter((p) => p.status === 'success')
  .map((p) => row(`Paid · ${p.type === 'initial' ? 'booking' : 'additional charge'} · ${p.method}`, formatINR(p.amount)))
  .join('')}
${row('Balance due', formatINR(bill.due), true)}
</table>
<p class="demo">Demo document generated by the HelpTab prototype. Fictional data; not a tax invoice.</p>
</body></html>`;
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `HelpTab-${closed ? 'Invoice' : 'Receipt'}-${b.code}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
