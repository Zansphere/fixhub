import { CalendarDays, Camera, ChevronRight, ClipboardList, Download, FileVideo, ImagePlus, MapPin, Phone, Star, Trash2, Video, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { AppHeader, StickyAction } from '../../components/MobileShell';
import { BillTable, CustomerChargeTable, downloadInvoice, NotificationList, scheduleText, serviceOf, StatusBadge, Timeline } from '../../components/shared';
import { Alert, Avatar, Badge, Button, Card, ConfirmDialog, cx, EmptyState, Field, Segmented, SectionTitle, Select, SimTag, Stars, TextArea } from '../../components/ui';
import { MEDIA_LIMITS } from '../../domain/config';
import { formatINR, formatPhone } from '../../domain/format';
import { ACTIVE_FOR_CUSTOMER, CUSTOMER_CANCELLABLE, MILESTONES, statusRank } from '../../domain/machine';
import type { Booking, IssuePhoto, IssueVideo } from '../../domain/types';
import { uploadService, wait } from '../../services';
import { actions, useDemo } from '../../store/store';
import { toast, useUi } from '../../store/ui';
import { useCustomer } from './Browse';
import { CheckoutDialog } from './BookingFlow';
import { OtpCard } from './OtpCard';

export function BookingsList() {
  const customer = useCustomer();
  const config = useDemo((s) => s.data.config);
  const all = useDemo((s) => s.data.bookings.filter((b) => b.customerId === customer.id));
  const go = useUi((s) => s.customerGo);
  const [tab, setTab] = useState<'active' | 'unpaid' | 'past'>('active');
  const groups = {
    active: all.filter((b) => ACTIVE_FOR_CUSTOMER.includes(b.status)).sort((a, b) => a.date.localeCompare(b.date)),
    unpaid: all.filter((b) => b.status === 'created'),
    past: all.filter((b) => b.status === 'completed' || b.status === 'cancelled').sort((a, b) => b.date.localeCompare(a.date)),
  };
  const list = groups[tab];
  return (
    <>
      <AppHeader title="My Bookings" />
      <div className="flex flex-col gap-4 px-4 pt-4 pb-6">
        <Segmented
          label="Booking filter"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'active', label: 'Active', count: groups.active.length },
            { value: 'unpaid', label: 'Unpaid', count: groups.unpaid.length },
            { value: 'past', label: 'Past', count: groups.past.length },
          ]}
        />
        {list.length === 0 ? (
          <EmptyState icon={ClipboardList} title={tab === 'active' ? 'No active bookings' : tab === 'unpaid' ? 'Nothing awaiting payment' : 'No past bookings'} action={tab === 'active' ? <Button onClick={() => go({ name: 'home' }, { reset: true })}>Book a service</Button> : undefined}>
            {tab === 'active' ? 'Book Fan Repair from Home.' : null}
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => go({ name: 'booking', bookingId: b.id })} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 text-left hover:border-brand-200">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold">
                      {serviceOf(config, b.serviceId)?.name} <span className="font-medium text-ink-3">· {b.code ?? 'Not confirmed'}</span>
                    </p>
                    <p className="text-[13px] text-ink-2">{scheduleText(config, b)}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <StatusBadge booking={b} audience="customer" />
                      {b.status === 'completed' && !b.rating && <Badge tone="info">Rate your technician</Badge>}
                    </div>
                  </div>
                  <ChevronRight className="size-5 text-ink-3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function Progress({ b }: { b: Booking }) {
  if (b.status === 'created' || b.status === 'cancelled') return null;
  const rank = statusRank(b.status);
  const reached = MILESTONES.map((m) => (b.status === 'pending_collection' ? m.key !== 'closed' : m.reachedBy.some((s) => statusRank(s) <= rank)));
  const idx = reached.lastIndexOf(true);
  return (
    <div>
      <div className="flex gap-1" aria-hidden>
        {MILESTONES.map((m, i) => (
          <span key={m.key} className={cx('h-1.5 flex-1 rounded-full', reached[i] ? 'bg-brand-700' : 'bg-line')} />
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-3">
        Step {idx + 1} of {MILESTONES.length}: <span className="font-semibold text-ink-2">{MILESTONES[idx]?.label}</span>
      </p>
    </div>
  );
}

function ChargeApproval({ b }: { b: Booking }) {
  const [confirm, setConfirm] = useState<'accept' | 'reject' | null>(null);
  const ch = b.charge!;
  return (
    <Card as="section" aria-labelledby="ch-h" className="border-amber-300 p-4">
      <div className="flex items-center gap-2">
        <h2 id="ch-h" className="flex-1 font-bold">
          Extra charge requested
        </h2>
        <Badge tone="warning">Needs your approval</Badge>
      </div>
      <p className="mt-2 rounded-xl bg-canvas-2 p-3 text-sm">
        <span className="font-semibold">Reason: </span>
        {ch.reason}
      </p>
      <div className="mt-3">
        <CustomerChargeTable booking={b} />
      </div>
      <p className="mt-2 text-[13px] text-ink-2">If you reject, the technician won't do the extra work and you pay only the base price.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" size="lg" onClick={() => setConfirm('reject')}>
          Reject
        </Button>
        <Button size="lg" onClick={() => setConfirm('accept')}>
          Accept
        </Button>
      </div>
      <ConfirmDialog
        open={confirm === 'accept'}
        onClose={() => setConfirm(null)}
        title={`Accept ${formatINR(ch.amount)} extra?`}
        description={`Your total becomes ${formatINR(b.basePrice + b.taxAmount + ch.amount)}. You'll pay the extra ${formatINR(ch.amount)} online or in cash.`}
        confirmLabel={`Accept ${formatINR(ch.amount)}`}
        onConfirm={() => {
          const r = actions().respondCharge(b.id, true);
          setConfirm(null);
          toast(r.ok ? 'Extra charge accepted. The technician can proceed.' : r.error, r.ok ? 'success' : 'danger');
        }}
      />
      <ConfirmDialog
        open={confirm === 'reject'}
        onClose={() => setConfirm(null)}
        title="Reject the extra charge?"
        description={`The extra work won't be done. Your bill stays at ${formatINR(b.basePrice + b.taxAmount)}. The job still closes with your completion code.`}
        confirmLabel="Reject charge"
        tone="danger"
        onConfirm={() => {
          const r = actions().respondCharge(b.id, false);
          setConfirm(null);
          toast(r.ok ? 'Extra charge rejected. Bill stays at the base price.' : r.error, r.ok ? 'info' : 'danger');
        }}
      />
    </Card>
  );
}

function RateCard({ b, techName }: { b: Booking; techName: string }) {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <Card as="section" aria-labelledby="rate-h" className="p-4">
      <h2 id="rate-h" className="font-bold">
        How was {techName.split(' ')[0]}?
      </h2>
      <p className="text-sm text-ink-2">Your rating helps us keep service quality high.</p>
      <div className="mt-3">
        <Stars value={stars} onChange={(v) => (setStars(v), setErr(null))} size="lg" />
      </div>
      <div className="mt-3">
        <Field label="Comment" htmlFor="rate-c" optional error={err}>
          <TextArea id="rate-c" value={comment} maxLength={300} onChange={(e) => setComment(e.target.value)} placeholder="What went well?" className="min-h-20" />
        </Field>
      </div>
      <Button
        className="mt-3"
        block
        onClick={() => {
          if (!stars) return setErr('Choose a star rating.');
          const r = actions().rateBooking(b.id, stars, comment);
          if (!r.ok) setErr(r.error);
          else toast('Thanks for rating!');
        }}
      >
        Submit rating
      </Button>
    </Card>
  );
}

export function BookingDetail({ bookingId }: { bookingId: string }) {
  const b = useDemo((s) => s.data.bookings.find((x) => x.id === bookingId));
  const config = useDemo((s) => s.data.config);
  const tech = useDemo((s) => s.data.technicians.find((t) => t.id === b?.technicianId));
  const customer = useCustomer();
  const go = useUi((s) => s.customerGo);
  const back = useUi((s) => s.customerBack);
  const [payCharge, setPayCharge] = useState(false);
  const [payInitial, setPayInitial] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('Plans changed');
  const [checking, setChecking] = useState(false);

  if (!b || b.customerId !== customer.id) {
    return (
      <>
        <AppHeader title="Booking" onBack={back} />
        <div className="p-4">
          <EmptyState icon={ClipboardList} title="Booking not found">
            It may belong to another demo account.
          </EmptyState>
        </div>
      </>
    );
  }
  const svc = serviceOf(config, b.serviceId);
  const ch = b.charge;
  const canIssue = !!b.paidAt && !['completion_requested', 'awaiting_completion', 'pending_collection', 'completed', 'cancelled'].includes(b.status);
  const chargeUnpaid = ch?.status === 'approved' && ch.paymentStatus === 'unpaid';

  const completePayment = async () => {
    setChecking(true);
    await wait(500);
    const avail = actions().checkAvailability({ serviceId: b.serviceId, pincode: b.pincode, date: b.date, slotId: b.slotId });
    setChecking(false);
    if (!avail.available) {
      useUi.getState().setDraft({ serviceId: b.serviceId, addressId: b.address.id, date: b.date, slotId: b.slotId, contactPhone: b.contactPhone, unpaidBookingId: b.id });
      return go({ name: 'no-tech' });
    }
    setPayInitial(b.id);
  };

  return (
    <>
      <AppHeader title={b.code ?? 'Unconfirmed booking'} onBack={back} />
      <div className="flex flex-col gap-4 px-4 pt-4 pb-6">
        <Card className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight">{svc?.name}</h2>
              <p className="flex items-center gap-1.5 text-sm text-ink-2">
                <CalendarDays className="size-4" aria-hidden />
                {scheduleText(config, b)}
              </p>
            </div>
            <StatusBadge booking={b} audience="customer" />
          </div>
          <div className="mt-3">
            <Progress b={b} />
          </div>
        </Card>

        {b.status === 'created' && (
          <Alert tone="warning" title="Payment pending" action={<Button size="sm" onClick={completePayment} loading={checking}>Complete payment</Button>}>
            This booking isn't confirmed. No technician is assigned until payment succeeds.
          </Alert>
        )}
        {b.status === 'payment_completed' && b.needsManualAssignment && (
          <Alert tone="warning" title="Awaiting technician assignment">
            Your booking is paid and confirmed. Our team is assigning a technician and will notify you. Refund handling for this case is still being decided.
          </Alert>
        )}
        {b.status === 'cancelled' && (
          <Alert tone="neutral" title="Booking cancelled">
            {b.refund ? 'Refund: to be confirmed. The cancellation and refund policy for the pilot is still being finalised.' : 'No payment was taken.'}
          </Alert>
        )}

        {b.status === 'charge_pending' && ch?.status === 'pending' && <ChargeApproval b={b} />}

        {chargeUnpaid && b.status !== 'pending_collection' && (
          <Alert tone="info" title={`${formatINR(ch!.amount)} extra charge approved`} action={<Button size="sm" onClick={() => setPayCharge(true)}>Pay {formatINR(ch!.amount)} now</Button>}>
            Pay now online, or later — the technician can collect it online or in cash.
          </Alert>
        )}
        {b.status === 'pending_collection' && ch?.paymentStatus === 'unpaid' && (
          <Card as="section" aria-labelledby="pc-h" className="border-amber-300 p-4">
            <div className="flex items-center gap-2">
              <h2 id="pc-h" className="flex-1 font-bold">
                Extra charge unpaid
              </h2>
              <Badge tone="warning">Pending</Badge>
            </div>
            {ch.collectionRequestedAt && <p className="mt-1 text-sm font-semibold text-amber-800">{tech?.name.split(' ')[0]} requested this payment.</p>}
            <div className="mt-2">
              <CustomerChargeTable booking={b} />
            </div>
            <Button size="lg" block className="mt-3" onClick={() => setPayCharge(true)}>
              Pay {formatINR(ch.amount)} online
            </Button>
            <p className="mt-2 text-[13px] text-ink-2">Paying in cash? Hand it to the technician. They'll confirm it and you'll get a code to share.</p>
          </Card>
        )}

        <OtpCard booking={b} />

        {b.status === 'completed' && !b.rating && tech && <RateCard b={b} techName={tech.name} />}
        {b.rating && (
          <Card className="flex items-center gap-3 p-4">
            <Star className="size-5 text-amber-800" aria-hidden />
            <p className="flex-1 text-sm">You rated this job</p>
            <Stars value={b.rating.stars} size="sm" />
          </Card>
        )}

        {tech && b.status !== 'cancelled' && (
          <Card as="section" aria-label="Technician" className="flex items-center gap-3 p-4">
            <Avatar name={tech.name} />
            <div className="min-w-0 flex-1">
              <p className="font-bold">{tech.name}</p>
              <p className="flex items-center gap-1 text-[13px] text-ink-2">
                <Star className="size-3.5 fill-amber-300 text-amber-800" aria-hidden /> {tech.rating.toFixed(1)} · {tech.ratingCount} jobs rated
              </p>
              {b.status === 'assigned' && <p className="text-xs text-ink-3">Waiting for the technician to accept.</p>}
              {b.status === 'en_route' && (
                <p className="text-xs text-ink-3">
                  On the way · about 15 min away <SimTag className="ml-1">Simulated location</SimTag>
                </p>
              )}
            </div>
            <a href={`tel:+91${tech.phone}`} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line-strong px-3 text-sm font-semibold hover:bg-canvas-2">
              <Phone className="size-4" aria-hidden />
              Call
            </a>
          </Card>
        )}

        <Card as="section" aria-labelledby="iss-h" className="p-4">
          <SectionTitle
            id="iss-h"
            action={
              canIssue ? (
                <Button size="sm" variant="subtle" onClick={() => go({ name: 'issue', bookingId: b.id })}>
                  {b.issue ? 'Edit' : 'Add issue details'}
                </Button>
              ) : undefined
            }
          >
            Issue details
          </SectionTitle>
          {b.issue ? (
            <div className="text-sm">
              {b.issue.tags.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {b.issue.tags.map((t) => (
                    <Badge key={t} tone="neutral" dot={false}>
                      {t}
                    </Badge>
                  ))}
                </div>
              )}
              {b.issue.description && <p className="text-ink-2">{b.issue.description}</p>}
              <p className="mt-2 text-xs text-ink-3">
                {b.issue.photos.length} photo{b.issue.photos.length === 1 ? '' : 's'} · {b.issue.video ? '1 video' : 'no video'} · shared with your technician
              </p>
            </div>
          ) : (
            <p className="text-sm text-ink-2">{b.paidAt ? 'Optional. Add photos, a short video and a description so the technician comes prepared.' : 'You can add photos, a video and a description after payment.'}</p>
          )}
        </Card>

        {b.status !== 'created' && (
          <Card as="section" aria-labelledby="bill-h" className="p-4">
            <SectionTitle
              id="bill-h"
              action={
                b.paidAt ? (
                  <Button size="sm" variant="ghost" icon={Download} onClick={() => downloadInvoice(b, config, customer.name, tech?.name ?? null)}>
                    {b.status === 'completed' ? 'Invoice' : 'Receipt'}
                  </Button>
                ) : undefined
              }
            >
              Bill
            </SectionTitle>
            <BillTable booking={b} audience="customer" />
          </Card>
        )}

        <Card as="section" aria-label="Address and contact" className="space-y-2 p-4 text-sm">
          <p className="flex gap-2">
            <MapPin className="size-4 shrink-0 text-ink-3" aria-hidden />
            <span>
              {b.address.line1}, {b.address.line2} – {b.address.pincode}
            </span>
          </p>
          <p className="flex gap-2">
            <Phone className="size-4 shrink-0 text-ink-3" aria-hidden />
            <span className="tabular">{formatPhone(b.contactPhone)}</span>
          </p>
        </Card>

        <details className="rounded-2xl border border-line bg-surface p-4">
          <summary className="font-bold">Booking timeline</summary>
          <div className="mt-3">
            <Timeline events={b.events} compact />
          </div>
        </details>

        {CUSTOMER_CANCELLABLE.includes(b.status) && (
          <Button variant="ghost" className="self-center text-red-700 hover:bg-red-50" onClick={() => setCancelOpen(true)}>
            Cancel booking
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this booking?"
        description={b.paidAt ? 'Refund terms for the pilot are still being finalised. Ops will review any refund for this booking.' : 'No payment has been taken.'}
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        tone="danger"
        onConfirm={() => {
          const r = actions().cancelBooking(b.id, 'customer', reason);
          setCancelOpen(false);
          toast(r.ok ? 'Booking cancelled.' : r.error, r.ok ? 'info' : 'danger');
        }}
      >
        <Field label="Reason" htmlFor="cx-reason">
          <Select id="cx-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
            <option>Plans changed</option>
            <option>Booked by mistake</option>
            <option>Issue fixed already</option>
            <option>Other</option>
          </Select>
        </Field>
      </ConfirmDialog>

      <CheckoutDialog
        bookingId={payCharge ? b.id : null}
        amountOverride={ch?.amount}
        title={`Pay extra charge ${formatINR(ch?.amount ?? 0)}`}
        allowLostAvailability={false}
        onClose={() => setPayCharge(false)}
        payAction={(o) => actions().payCharge(b.id, o === 'success' ? 'success' : 'failed')}
        onResult={(_, o) => {
          setPayCharge(false);
          if (o === 'success')
            toast(b.status === 'pending_collection' ? 'Paid. Share your collection code with the technician to close the job.' : 'Extra charge paid.');
          else toast('Payment did not go through. Nothing was charged.', 'danger');
        }}
      />
      <CheckoutDialog
        bookingId={payInitial}
        onClose={() => setPayInitial(null)}
        onResult={(id, o) => {
          setPayInitial(null);
          if (o === 'success') go({ name: 'confirmed', bookingId: id }, { reset: true });
          else go({ name: 'payment-failed', bookingId: id, outcome: o });
        }}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// Add issue details (after payment)
// ---------------------------------------------------------------------------

export function IssueScreen({ bookingId }: { bookingId: string }) {
  const b = useDemo((s) => s.data.bookings.find((x) => x.id === bookingId));
  const config = useDemo((s) => s.data.config);
  const back = useUi((s) => s.customerBack);
  const go = useUi((s) => s.customerGo);
  const [desc, setDesc] = useState(b?.issue?.description ?? '');
  const [tags, setTags] = useState<string[]>(b?.issue?.tags ?? []);
  const [photos, setPhotos] = useState<IssuePhoto[]>(b?.issue?.photos ?? []);
  const [video, setVideo] = useState<IssueVideo | null>(b?.issue?.video ?? null);
  const [uploading, setUploading] = useState<'photo' | 'video' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  if (!b) return null;
  const svc = serviceOf(config, b.serviceId);

  if (!b.paidAt) {
    return (
      <>
        <AppHeader title="Add issue details" onBack={back} />
        <div className="p-4">
          <Alert tone="warning" title="Available after payment">
            Complete payment first. Then you can add photos, a video and a description.
          </Alert>
        </div>
      </>
    );
  }

  const toggleTag = (t: string) => {
    const on = tags.includes(t);
    setTags(on ? tags.filter((x) => x !== t) : [...tags, t]);
    if (!on && !desc.toLowerCase().includes(t.toLowerCase())) setDesc((d) => (d.trim() ? `${d.trim()}. ${t}` : t).slice(0, MEDIA_LIMITS.descriptionMax));
  };

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const room = MEDIA_LIMITS.maxPhotos - photos.length;
    if (room <= 0) return setError(`You can add up to ${MEDIA_LIMITS.maxPhotos} photos.`);
    setUploading('photo');
    try {
      const prepared: IssuePhoto[] = [];
      for (const f of Array.from(files).slice(0, room)) prepared.push(await uploadService.preparePhoto(f));
      setPhotos((p) => [...p, ...prepared]);
      if (files.length > room) setError(`Only ${room} more photo${room === 1 ? '' : 's'} could be added (limit ${MEDIA_LIMITS.maxPhotos}).`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(null);
      if (photoRef.current) photoRef.current.value = '';
    }
  };

  const addVideo = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setError(null);
    setUploading('video');
    try {
      setVideo(await uploadService.inspectVideo(f));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(null);
      if (videoRef.current) videoRef.current.value = '';
    }
  };

  const save = async () => {
    setSaving(true);
    await wait(500);
    const r = actions().saveIssueDetails(b.id, { description: desc.trim(), tags, photos, video });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    toast('Issue details saved and shared with your technician.');
    const stack = useUi.getState().customerStack;
    if (stack[stack.length - 2]?.name === 'booking') back();
    else go({ name: 'booking', bookingId: b.id }, { replace: true });
  };

  return (
    <>
      <AppHeader title="Add issue details" onBack={back} />
      <div className="flex flex-col gap-5 px-4 pt-4 pb-6">
        <p className="text-sm text-ink-2">
          {b.code} · {svc?.name}. All optional — your technician sees these before arriving.
        </p>

        {svc && svc.issueTags.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">What's happening?</legend>
            <div className="flex flex-wrap gap-2">
              {svc.issueTags.map((t) => (
                <button key={t} type="button" aria-pressed={tags.includes(t)} onClick={() => toggleTag(t)} className={cx('h-10 rounded-full border px-4 text-sm font-semibold', tags.includes(t) ? 'border-brand-700 bg-brand-700 text-white' : 'border-line-strong bg-surface hover:border-brand-200')}>
                  {t}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <Field label="Description" htmlFor="iss-desc" hint={`${desc.length}/${MEDIA_LIMITS.descriptionMax} characters`}>
          <TextArea id="iss-desc" value={desc} maxLength={MEDIA_LIMITS.descriptionMax} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. Bedroom fan hums but doesn't spin. Started yesterday." />
        </Field>

        <section aria-labelledby="ph-h">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="ph-h" className="text-sm font-semibold">
              Photos <span className="font-normal text-ink-3">({photos.length}/{MEDIA_LIMITS.maxPhotos})</span>
            </h2>
            <SimTag>Simulated upload</SimTag>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {photos.map((p) => (
              <div key={p.id} className="relative aspect-square overflow-hidden rounded-xl border border-line bg-canvas-2">
                <img src={p.dataUrl} alt={`Issue photo ${p.name}`} className="size-full object-cover" />
                <button type="button" aria-label={`Remove ${p.name}`} onClick={() => setPhotos(photos.filter((x) => x.id !== p.id))} className="absolute top-1 right-1 inline-flex size-8 items-center justify-center rounded-full bg-ink/70 text-white">
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            ))}
            {photos.length < MEDIA_LIMITS.maxPhotos && (
              <button type="button" onClick={() => photoRef.current?.click()} disabled={uploading === 'photo'} className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line-strong text-sm font-semibold text-ink-2 hover:border-brand-700 hover:text-brand-700">
                {uploading === 'photo' ? <span className="text-xs">Uploading…</span> : <><ImagePlus className="size-6" aria-hidden /> Add</>}
              </button>
            )}
          </div>
          <input ref={photoRef} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => addPhotos(e.target.files)} />
        </section>

        <section aria-labelledby="vid-h">
          <h2 id="vid-h" className="mb-2 text-sm font-semibold">
            Video <span className="font-normal text-ink-3">(1 max · up to {MEDIA_LIMITS.videoMaxSec} s / {MEDIA_LIMITS.videoMaxMB} MB)</span>
          </h2>
          {video ? (
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <FileVideo className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{video.name}</p>
                <p className="text-xs text-ink-3">
                  {video.sizeMB} MB{video.durationSec !== null ? ` · ${video.durationSec} s` : ''} · ready
                </p>
              </div>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setVideo(null)} aria-label="Remove video">
                Remove
              </Button>
            </div>
          ) : (
            <Button variant="secondary" block icon={uploading === 'video' ? undefined : Video} loading={uploading === 'video'} onClick={() => videoRef.current?.click()}>
              {uploading === 'video' ? 'Checking video…' : 'Add a video'}
            </Button>
          )}
          <input ref={videoRef} type="file" accept="video/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => addVideo(e.target.files)} />
          <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-3">
            <Camera className="size-3.5" aria-hidden /> Files stay on this device in the demo; video content isn't stored.
          </p>
        </section>

        {error && <Alert tone="danger">{error}</Alert>}
      </div>
      <StickyAction>
        <Button size="lg" block onClick={save} loading={saving} disabled={!!uploading}>
          Save issue details
        </Button>
      </StickyAction>
    </>
  );
}

export function NotificationsScreen() {
  const customerId = useDemo((s) => s.data.customerSession.customerId);
  const go = useUi((s) => s.customerGo);
  return (
    <>
      <AppHeader
        title="Notifications"
        right={
          <Button size="sm" variant="ghost" onClick={() => actions().markAllRead('customer', customerId)}>
            Mark all read
          </Button>
        }
      />
      <div className="px-4 pt-4 pb-6">
        <NotificationList
          audience="customer"
          recipientId={customerId}
          onOpen={(n) => {
            actions().markRead(n.id);
            if (n.bookingId) go({ name: 'booking', bookingId: n.bookingId });
          }}
        />
      </div>
    </>
  );
}
