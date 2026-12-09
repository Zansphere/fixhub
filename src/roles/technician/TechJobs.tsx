import { AlertTriangle, Banknote, BellRing, CalendarDays, CheckCircle2, ChevronRight, FileVideo, IndianRupee, MapPin, Navigation, Phone, PlusCircle, RefreshCw, Wallet } from 'lucide-react';
import { useState } from 'react';
import { AppHeader, StickyAction } from '../../components/MobileShell';
import { BillTable, scheduleText, serviceOf, slotLabel, StatusBadge, Timeline, useNow } from '../../components/shared';
import { Alert, Badge, Button, Card, ConfirmDialog, cx, Dialog, EmptyState, Field, OtpInput, Row, SectionTitle, Stars, TextArea, TextInput } from '../../components/ui';
import { formatINR, formatPhone, relativeDay, timeAgo } from '../../domain/format';
import { TECH_ONGOING } from '../../domain/machine';
import { billFor } from '../../domain/pricing';
import type { Booking, Technician } from '../../domain/types';
import { daysLabel, urgencyFor, type Urgency } from '../../domain/urgency';
import { wait } from '../../services';
import { actions, todayOf, useDemo } from '../../store/store';
import { toast, useUi } from '../../store/ui';

export function useTech(): Technician | undefined {
  const id = useDemo((s) => s.data.techSession.technicianId);
  return useDemo((s) => s.data.technicians.find((t) => t.id === id));
}

function useCustomerName(id: string) {
  return useDemo((s) => s.data.customers.find((c) => c.id === id)?.name ?? 'Customer');
}

const NEXT_ACTION: Partial<Record<Booking['status'], string>> = {
  assigned: 'Accept job',
  accepted: 'Start travel · En route',
  en_route: "I've arrived",
  arrived: 'Enter start OTP',
  in_progress: 'Continue work',
  charge_pending: 'Waiting for approval',
  completion_requested: 'Enter completion OTP',
  awaiting_completion: 'Enter completion OTP',
};

export function ApprovalBanner({ tech }: { tech: Technician }) {
  if (tech.approval === 'pending')
    return (
      <Alert tone="warning" title="Awaiting Admin approval">
        Your documents are under review. You won't receive jobs until HelpTab Ops approves your account.
      </Alert>
    );
  if (tech.approval === 'suspended')
    return (
      <Alert tone="danger" title="Account suspended">
        You won't receive new jobs. Contact HelpTab Ops to resolve this.
      </Alert>
    );
  if (!tech.online)
    return (
      <Alert tone="info" title="You're offline" action={<Button size="sm" onClick={() => actions().setTechOnline(tech.id, true)}>Go online</Button>}>
        You won't be auto-assigned new jobs while offline.
      </Alert>
    );
  return null;
}

function JobRow({ b }: { b: Booking }) {
  const config = useDemo((s) => s.data.config);
  const name = useCustomerName(b.customerId);
  const go = useUi((s) => s.techGo);
  const today = useDemo((s) => todayOf(s.data));
  return (
    <button type="button" onClick={() => go({ name: 'job', bookingId: b.id })} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-4 text-left hover:border-brand-200">
      <div className="min-w-0 flex-1">
        <p className="font-bold">
          {relativeDay(b.date, today)}, {slotLabel(config, b.slotId)}
        </p>
        <p className="text-sm text-ink-2">
          {name} · {b.address.line2}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <StatusBadge booking={b} audience="technician" />
          {b.issue && <Badge tone="info">Issue details</Badge>}
        </div>
      </div>
      <ChevronRight className="size-5 text-ink-3" aria-hidden />
    </button>
  );
}

export function JobsTab() {
  const tech = useTech()!;
  const config = useDemo((s) => s.data.config);
  const mine = useDemo((s) => s.data.bookings.filter((b) => b.technicianId === tech.id));
  const go = useUi((s) => s.techGo);
  const now = useNow();
  const sortKey = (b: Booking) => `${b.date}${b.slotId}`;
  const newJobs = mine.filter((b) => b.status === 'assigned').sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const ongoing = mine.filter((b) => TECH_ONGOING.includes(b.status)).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  const pending = mine.filter((b) => b.status === 'pending_collection');
  const done = mine.filter((b) => b.status === 'completed').sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0));
  const next = ongoing[0];
  const pendingTotal = pending.reduce((s, b) => s + (b.charge?.amount ?? 0), 0);
  const oldest = pending.reduce<Urgency | null>((acc, b) => {
    const u = urgencyFor(b.pendingSince!, now);
    return !acc || u.days > acc.days ? u : acc;
  }, null);

  return (
    <div className="flex flex-col gap-5 px-4 pt-4 pb-6">
      <ApprovalBanner tech={tech} />

      {newJobs.map((b) => (
        <NewJobCard key={b.id} b={b} />
      ))}

      {next && (
        <section aria-labelledby="next-h">
          <SectionTitle id="next-h">Next job</SectionTitle>
          <Card className="border-brand-700 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-lg font-extrabold tracking-tight">{serviceOf(config, next.serviceId)?.name}</p>
                <p className="text-sm text-ink-2">{scheduleText(config, next)}</p>
              </div>
              <StatusBadge booking={next} audience="technician" />
            </div>
            <p className="mt-2 flex gap-1.5 text-sm">
              <MapPin className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
              {next.address.line1}, {next.address.line2}
            </p>
            <Button size="lg" block className="mt-3" onClick={() => go({ name: 'job', bookingId: next.id })}>
              {NEXT_ACTION[next.status] ?? 'Open job'}
            </Button>
          </Card>
        </section>
      )}

      {pending.length > 0 && (
        <button type="button" onClick={() => go({ name: 'collection' }, { reset: true })} className={cx('flex items-center gap-3 rounded-2xl border p-4 text-left', oldest?.colour === 'red' ? 'border-red-300 bg-red-50' : 'border-amber-300 bg-amber-50')}>
          <Wallet className="size-6 text-amber-800" aria-hidden />
          <span className="flex-1">
            <span className="block font-bold">
              {pending.length} pending collection{pending.length > 1 ? 's' : ''} · {formatINR(pendingTotal)}
            </span>
            <span className="block text-sm text-ink-2">Oldest: {oldest ? `${daysLabel(oldest.days)} · ${oldest.label}` : ''}</span>
          </span>
          <ChevronRight className="size-5" aria-hidden />
        </button>
      )}

      {ongoing.length > 1 && (
        <section aria-labelledby="up-h">
          <SectionTitle id="up-h">Upcoming</SectionTitle>
          <ul className="flex flex-col gap-2">
            {ongoing.slice(1).map((b) => (
              <li key={b.id}>
                <JobRow b={b} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {newJobs.length === 0 && ongoing.length === 0 && (
        <EmptyState icon={CalendarDays} title="No jobs right now">
          {tech.approval === 'approved' ? 'New jobs that match your skills, areas and open slots will appear here.' : 'Jobs start after approval.'}
        </EmptyState>
      )}

      {done.length > 0 && (
        <section aria-labelledby="done-h">
          <SectionTitle id="done-h">Completed</SectionTitle>
          <ul className="flex flex-col gap-2">
            {done.slice(0, 5).map((b) => (
              <li key={b.id}>
                <JobRow b={b} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function NewJobCard({ b }: { b: Booking }) {
  const config = useDemo((s) => s.data.config);
  const go = useUi((s) => s.techGo);
  const tech = useTech()!;
  const [busy, setBusy] = useState(false);
  return (
    <section aria-label="New job" className="rounded-2xl border-2 border-brand-700 bg-surface p-4">
      <div className="flex items-center gap-2">
        <BellRing className="size-5 text-brand-700" aria-hidden />
        <h2 className="flex-1 font-extrabold">New job</h2>
        <span className="text-sm font-bold tabular">{formatINR(b.basePrice)}</span>
      </div>
      <p className="mt-2 font-bold">{serviceOf(config, b.serviceId)?.name}</p>
      <p className="text-sm text-ink-2">{scheduleText(config, b)}</p>
      <p className="text-sm text-ink-2">{b.address.line2}, {b.pincode}</p>
      {b.issue && <p className="mt-1 text-xs font-semibold text-info-700">Customer added issue details</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" size="lg" onClick={() => go({ name: 'job', bookingId: b.id })}>
          Details
        </Button>
        <Button
          size="lg"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            await wait(300);
            const r = actions().acceptJob(b.id, tech.id);
            setBusy(false);
            toast(r.ok ? 'Job accepted. The customer has been notified.' : r.error, r.ok ? 'success' : 'danger');
          }}
        >
          Accept job
        </Button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Job detail
// ---------------------------------------------------------------------------

function OtpEntry({ id, label, hint, onVerify, cta }: { id: string; label: string; hint: string; onVerify: (code: string) => { ok: boolean; error?: string }; cta: string }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (code.length !== 4) return setError('Enter the 4-digit code.');
    setBusy(true);
    await wait(400);
    const r = onVerify(code);
    setBusy(false);
    if (!r.ok) {
      setError(r.error ?? 'Wrong code.');
      setCode('');
    }
  };
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Field label={label} htmlFor={id} error={error} hint={hint}>
        <OtpInput id={id} length={4} value={code} invalid={!!error} onChange={(v) => (setCode(v), setError(null))} />
      </Field>
      <Button type="submit" size="lg" block loading={busy}>
        {cta}
      </Button>
    </form>
  );
}

function ChargeDialog({ b, open, onClose }: { b: Booking; open: boolean; onClose: () => void }) {
  const config = useDemo((s) => s.data.config);
  const tech = useTech()!;
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<{ amount?: string; reason?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);
  const svc = serviceOf(config, b.serviceId);
  const amt = Number(amount);
  const send = async () => {
    const e: typeof errors = {};
    if (!amount || !Number.isFinite(amt) || amt <= 0) e.amount = 'Enter an amount greater than ₹0.';
    if (reason.trim().length < 3) e.reason = 'Explain the extra work in a few words.';
    setErrors(e);
    if (e.amount || e.reason) return;
    setBusy(true);
    await wait(500);
    const r = actions().sendCharge(b.id, tech.id, amt, reason);
    setBusy(false);
    if (!r.ok) return setErrors({ form: r.error });
    toast('Sent to the customer for approval.');
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Additional charges"
      description="The customer must approve before you do any extra work."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={send} loading={busy}>
            Send to approval
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-xl bg-canvas-2 p-3 text-sm">
          <p className="text-xs font-semibold text-ink-3 uppercase">Service price reference</p>
          <p className="font-bold">
            {svc?.name} · {formatINR(svc?.basePrice ?? b.basePrice)} base
          </p>
        </div>
        <Field label="Extra amount" htmlFor="ch-amt" error={errors.amount}>
          <TextInput id="ch-amt" prefix="₹" inputMode="decimal" value={amount} invalid={!!errors.amount} onChange={(e) => (setAmount(e.target.value.replace(/[^\d.]/g, '')), setErrors({}))} placeholder="150" />
        </Field>
        <Field label="Reason" htmlFor="ch-reason" error={errors.reason} hint="Shown to the customer as written.">
          <TextArea id="ch-reason" value={reason} invalid={!!errors.reason} maxLength={200} onChange={(e) => (setReason(e.target.value), setErrors({}))} placeholder="e.g. Capacitor is faulty and needs replacement" />
        </Field>
        {amt > 0 && (
          <dl className="rounded-xl border border-line p-3 text-sm">
            <Row label="Base price" value={formatINR(b.basePrice + b.taxAmount)} />
            <Row label="Additional charge" value={formatINR(amt)} />
            <Row label="Total amount if approved" value={formatINR(b.basePrice + b.taxAmount + amt)} strong className="border-t border-line pt-2" />
          </dl>
        )}
        {errors.form && <Alert tone="danger">{errors.form}</Alert>}
      </div>
    </Dialog>
  );
}

export function CollectionPanel({ b }: { b: Booking }) {
  const tech = useTech()!;
  const now = useNow();
  const ch = b.charge!;
  const [cashOpen, setCashOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const u = urgencyFor(b.pendingSince!, now);
  const awaitingOtp = ch.paymentStatus === 'paid_online_awaiting_otp' || ch.paymentStatus === 'cash_awaiting_otp';
  return (
    <Card as="section" aria-labelledby="col-h" className="p-4">
      <div className="flex items-center gap-2">
        <h2 id="col-h" className="flex-1 font-bold">
          Collect extra charge
        </h2>
        <UrgencyBadge u={u} />
      </div>
      <p className="mt-1 text-3xl font-extrabold tabular">{formatINR(ch.amount)}</p>
      <p className="text-sm text-ink-2">
        {daysLabel(u.days)} · {ch.reason}
      </p>

      {ch.paymentStatus === 'unpaid' && (
        <div className="mt-4 flex flex-col gap-3">
          <Button
            size="lg"
            variant="secondary"
            icon={RefreshCw}
            loading={busy}
            block
            onClick={async () => {
              setBusy(true);
              await wait(400);
              const r = actions().requestCollection(b.id, tech.id);
              setBusy(false);
              toast(r.ok ? 'Payment request sent to the customer.' : r.error, r.ok ? 'success' : 'danger');
            }}
          >
            {ch.collectionRequestedAt ? 'Request payment again' : 'Request online payment'}
          </Button>
          {ch.collectionRequestedAt && <p className="-mt-1 text-center text-xs text-ink-3">Last requested {timeAgo(ch.collectionRequestedAt, now)}</p>}
          <div className="rounded-xl border border-dashed border-line-strong p-3">
            <p className="text-sm font-semibold">Online payment OTP</p>
            <p className="text-[13px] text-ink-2">Available after the customer pays online. They'll receive a code to share with you.</p>
          </div>
          <button type="button" onClick={() => setCashOpen(true)} className="inline-flex min-h-11 items-center justify-center gap-2 self-center rounded-xl px-3 text-[15px] font-bold text-brand-700 underline underline-offset-4 hover:bg-brand-50">
            <Banknote className="size-5" aria-hidden />I received the real cash
          </button>
        </div>
      )}

      {awaitingOtp && (
        <div className="mt-4 flex flex-col gap-3">
          <Alert tone={ch.paymentStatus === 'cash_awaiting_otp' ? 'info' : 'success'} title={ch.paymentStatus === 'cash_awaiting_otp' ? 'Cash confirmed' : 'Customer paid online'}>
            Ask the customer for their collection code. The job closes only after it's verified.
          </Alert>
          <OtpEntry
            id={`col-otp-${b.id}`}
            label="Collection OTP"
            hint="4-digit code from the customer's app"
            cta="Verify and close job"
            onVerify={(code) => {
              const r = actions().verifyCollectionOtp(b.id, tech.id, code);
              if (r.ok) {
                toast(`${formatINR(ch.amount)} settled. Job closed.`);
                useUi.getState().techGo({ name: 'collection' }, { reset: true });
                return { ok: true };
              }
              return { ok: false, error: r.error };
            }}
          />
        </div>
      )}

      <ConfirmDialog
        open={cashOpen}
        onClose={() => setCashOpen(false)}
        title="Do you confirm you received the cash?"
        description={`${formatINR(ch.amount)} from the customer for ${b.code}. Next, the customer shares a code to confirm.`}
        confirmLabel="Yes"
        cancelLabel="No"
        onConfirm={() => {
          const r = actions().confirmCashReceived(b.id, tech.id);
          setCashOpen(false);
          toast(r.ok ? 'Ask the customer for their collection code.' : r.error, r.ok ? 'info' : 'danger');
        }}
      />
    </Card>
  );
}

export function JobDetail({ bookingId }: { bookingId: string }) {
  const b = useDemo((s) => s.data.bookings.find((x) => x.id === bookingId));
  const config = useDemo((s) => s.data.config);
  const tech = useTech()!;
  const customer = useDemo((s) => s.data.customers.find((c) => c.id === b?.customerId));
  const back = useUi((s) => s.techBack);
  const [chargeOpen, setChargeOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);

  if (!b || b.technicianId !== tech.id) {
    return (
      <>
        <AppHeader title="Job" onBack={back} />
        <div className="p-4">
          <EmptyState icon={AlertTriangle} title="This job isn't assigned to you">
            It may have been reassigned by Ops.
          </EmptyState>
        </div>
      </>
    );
  }
  const svc = serviceOf(config, b.serviceId);
  const ch = b.charge;
  const bill = billFor(b);

  const act = async (fn: () => { ok: boolean; error?: string }, msg: string) => {
    setBusy(true);
    await wait(350);
    const r = fn();
    setBusy(false);
    toast(r.ok ? msg : (r.error ?? 'Something went wrong.'), r.ok ? 'success' : 'danger');
  };

  let sticky: React.ReactNode = null;
  if (b.status === 'assigned')
    sticky = (
      <>
        <Button size="lg" block loading={busy} onClick={() => act(() => actions().acceptJob(b.id, tech.id), 'Job accepted. Customer notified.')}>
          Accept job
        </Button>
        <p className="mt-2 text-center text-xs text-ink-3">Declining a job isn't available yet (policy open).</p>
      </>
    );
  else if (b.status === 'accepted')
    sticky = (
      <Button size="lg" block icon={Navigation} loading={busy} onClick={() => act(() => actions().markEnRoute(b.id, tech.id), 'Customer notified you are on the way.')}>
        Start travel · En route
      </Button>
    );
  else if (b.status === 'en_route')
    sticky = (
      <Button size="lg" block icon={MapPin} loading={busy} onClick={() => act(() => actions().markArrived(b.id, tech.id), 'Customer notified you have arrived.')}>
        I've arrived
      </Button>
    );
  else if (b.status === 'in_progress' || b.status === 'charge_pending')
    sticky = (
      <div className="flex flex-col gap-2">
        <Button size="lg" variant="secondary" block icon={PlusCircle} disabled={!!ch} onClick={() => setChargeOpen(true)}>
          Additional charges
        </Button>
        <Button size="lg" block disabled={b.status === 'charge_pending'} loading={busy} onClick={() => act(() => actions().completeWork(b.id, tech.id), 'Completion code sent to the customer.')}>
          Complete work
        </Button>
        {b.status === 'charge_pending' && <p className="text-center text-xs text-ink-3">Complete work unlocks after the customer responds to the extra charge.</p>}
        {ch && b.status === 'in_progress' && <p className="text-center text-xs text-ink-3">One additional charge request per job in this demo.</p>}
      </div>
    );

  return (
    <>
      <AppHeader title={b.code ?? 'Job'} onBack={back} />
      <div className="flex flex-col gap-4 px-4 pt-4 pb-6">
        <Card className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-lg font-extrabold tracking-tight">{svc?.name}</p>
              <p className="flex items-center gap-1.5 text-sm text-ink-2">
                <CalendarDays className="size-4" aria-hidden />
                {scheduleText(config, b)}
              </p>
            </div>
            <StatusBadge booking={b} audience="technician" />
          </div>
        </Card>

        {/* Customer — large and scannable on site */}
        <Card as="section" aria-labelledby="cust-h" className="p-4">
          <h2 id="cust-h" className="text-xs font-bold tracking-wide text-ink-3 uppercase">
            Customer
          </h2>
          <p className="mt-1 text-xl font-extrabold">{customer?.name}</p>
          <p className="mt-1 text-[15px]">
            {b.address.line1}, {b.address.line2}
          </p>
          {b.address.landmark && <p className="text-sm text-ink-2">Landmark: {b.address.landmark}</p>}
          <p className="text-sm text-ink-2 tabular">Pincode {b.pincode}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href={`tel:+91${b.contactPhone}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-50 font-bold text-brand-800 hover:bg-brand-100">
              <Phone className="size-5" aria-hidden />
              Call
            </a>
            <span className="inline-flex h-12 items-center justify-center rounded-xl border border-line text-sm font-semibold tabular">{formatPhone(b.contactPhone)}</span>
          </div>
        </Card>

        {b.status === 'arrived' && (
          <Card as="section" className="border-brand-700 p-4">
            <OtpEntry
              id="start-otp"
              label="Start OTP"
              hint="Ask the customer for the 4-digit start code in their app."
              cta="Verify and start work"
              onVerify={(code) => {
                const r = actions().verifyStartOtp(b.id, tech.id, code);
                if (r.ok) toast('Code verified. Work started.');
                return r.ok ? { ok: true } : { ok: false, error: r.error };
              }}
            />
          </Card>
        )}

        {ch?.status === 'pending' && (
          <Alert tone="warning" title={`Waiting for customer approval · ${formatINR(ch.amount)}`}>
            Don't start the extra work yet. Reason sent: “{ch.reason}”
          </Alert>
        )}
        {ch?.status === 'approved' && b.status !== 'pending_collection' && b.status !== 'completed' && (
          <Alert tone="success" title={`Extra charge approved · ${formatINR(ch.amount)}`}>
            You can proceed with the additional work. {ch.paymentStatus === 'settled' ? 'Customer has already paid it online.' : 'Unpaid so far.'}
          </Alert>
        )}
        {ch?.status === 'rejected' && b.status !== 'completed' && (
          <Alert tone="danger" title="Extra charge rejected">
            Don't do the additional work. Complete the job at the base price.
          </Alert>
        )}

        {b.status === 'awaiting_completion' && (
          <Card as="section" aria-labelledby="fin-h" className="border-brand-700 p-4">
            <h2 id="fin-h" className="font-bold">
              Final bill
            </h2>
            <BillTable booking={b} audience="technician" />
            {bill.due > 0 && <p className="mt-2 text-[13px] text-amber-800">{formatINR(bill.due)} is unpaid. After verification the job moves to Pending collection.</p>}
            <div className="mt-4">
              <OtpEntry
                id="done-otp"
                label="Completion OTP"
                hint="The customer shares this after checking the work."
                cta="Verify and finish"
                onVerify={(code) => {
                  const r = actions().verifyCompletionOtp(b.id, tech.id, code);
                  if (r.ok) toast(r.value === 'pending_collection' ? 'Work completed. Added to Pending collection.' : 'Job closed. Great work!');
                  return r.ok ? { ok: true } : { ok: false, error: r.error };
                }}
              />
            </div>
          </Card>
        )}

        {b.status === 'pending_collection' && <CollectionPanel b={b} />}

        {b.status === 'completed' && (
          <Alert tone="success" title="Job closed">
            {b.rating ? (
              <span className="flex items-center gap-2">
                Customer rated <Stars value={b.rating.stars} size="sm" />
              </span>
            ) : (
              'Waiting for the customer to rate.'
            )}
          </Alert>
        )}

        <Card as="section" aria-labelledby="issue-h" className="p-4">
          <h2 id="issue-h" className="mb-2 font-bold">
            Issue from customer
          </h2>
          {b.issue ? (
            <div className="text-sm">
              {b.issue.tags.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {b.issue.tags.map((t) => (
                    <Badge key={t} tone="info" dot={false}>
                      {t}
                    </Badge>
                  ))}
                </div>
              )}
              {b.issue.description && <p className="text-[15px]">{b.issue.description}</p>}
              {b.issue.photos.length > 0 && (
                <ul className="mt-3 grid grid-cols-3 gap-2">
                  {b.issue.photos.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => setPhoto(p.dataUrl)} className="block aspect-square w-full overflow-hidden rounded-xl border border-line" aria-label={`View photo ${p.name}`}>
                        <img src={p.dataUrl} alt="" className="size-full object-cover" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {b.issue.video && (
                <p className="mt-3 flex items-center gap-2 rounded-xl bg-canvas-2 p-2.5 text-[13px]">
                  <FileVideo className="size-4" aria-hidden />
                  {b.issue.video.name} · {b.issue.video.sizeMB} MB{b.issue.video.durationSec !== null ? ` · ${b.issue.video.durationSec} s` : ''} <span className="text-ink-3">(preview simulated)</span>
                </p>
              )}
              <p className="mt-2 text-xs text-ink-3">Updated {new Date(b.issue.updatedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
            </div>
          ) : (
            <p className="text-sm text-ink-2">No photos or description yet. The customer can add them any time before you finish.</p>
          )}
        </Card>

        <Card as="section" aria-labelledby="bill-h" className="p-4">
          <h2 id="bill-h" className="mb-1 font-bold">
            Pricing
          </h2>
          <BillTable booking={b} audience="technician" />
        </Card>

        <details className="rounded-2xl border border-line bg-surface p-4">
          <summary className="font-bold">Job timeline</summary>
          <div className="mt-3">
            <Timeline events={b.events} compact />
          </div>
        </details>
      </div>
      {sticky && <StickyAction>{sticky}</StickyAction>}
      <ChargeDialog b={b} open={chargeOpen} onClose={() => setChargeOpen(false)} />
      <Dialog open={!!photo} onClose={() => setPhoto(null)} title="Issue photo">
        {photo && <img src={photo} alt="Customer issue photo, enlarged" className="w-full rounded-xl" />}
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------------------
// Pending collection tab
// ---------------------------------------------------------------------------

const URGENCY_STYLE: Record<Urgency['colour'], string> = {
  white: 'border-line bg-surface',
  neutral: 'border-line-strong bg-canvas-2',
  yellow: 'border-amber-300 bg-amber-50',
  red: 'border-red-300 bg-red-50',
};

export function UrgencyBadge({ u }: { u: Urgency }) {
  const tone = u.colour === 'red' ? 'danger' : u.colour === 'yellow' ? 'warning' : 'neutral';
  return (
    <Badge tone={tone}>
      {u.label}
      {u.openDecision && ' · colour TBD'}
    </Badge>
  );
}

export function CollectionTab() {
  const tech = useTech()!;
  const config = useDemo((s) => s.data.config);
  const customers = useDemo((s) => s.data.customers);
  const pending = useDemo((s) => s.data.bookings.filter((b) => b.technicianId === tech.id && b.status === 'pending_collection'));
  const go = useUi((s) => s.techGo);
  const now = useNow();
  const sorted = [...pending].sort((a, b) => (a.pendingSince ?? 0) - (b.pendingSince ?? 0));
  const total = pending.reduce((s, b) => s + (b.charge?.amount ?? 0), 0);
  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-sm text-ink-2">Unpaid extra charges</p>
          <p className="text-2xl font-extrabold tabular">{formatINR(total)}</p>
        </div>
        <p className="text-sm text-ink-3">
          {pending.length} job{pending.length === 1 ? '' : 's'}
        </p>
      </div>

      {sorted.length === 0 ? (
        <EmptyState icon={CheckCircle2} title="Nothing to collect">
          Jobs with an unpaid approved extra charge show up here after you finish.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {sorted.map((b) => {
            const u = urgencyFor(b.pendingSince!, now);
            const c = customers.find((x) => x.id === b.customerId);
            return (
              <li key={b.id}>
                <button type="button" onClick={() => go({ name: 'job', bookingId: b.id })} className={cx('flex w-full items-start gap-3 rounded-2xl border-2 p-4 text-left', URGENCY_STYLE[u.colour])}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xl font-extrabold tabular">{formatINR(b.charge!.amount)}</span>
                      <UrgencyBadge u={u} />
                    </div>
                    <p className="mt-1 font-bold">{c?.name}</p>
                    <p className="text-sm text-ink-2">
                      {b.code} · {serviceOf(config, b.serviceId)?.name} · {scheduleText(config, b)}
                    </p>
                    <p className="mt-1 text-sm font-semibold">{daysLabel(u.days)}</p>
                    {b.charge!.paymentStatus !== 'unpaid' && <p className="mt-1 text-xs font-bold text-brand-800">{b.charge!.paymentStatus === 'cash_awaiting_otp' ? 'Cash confirmed · enter collection OTP' : 'Paid online · enter collection OTP'}</p>}
                  </div>
                  <ChevronRight className="mt-1 size-5 text-ink-3" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <details className="rounded-2xl border border-line bg-surface p-4 text-sm">
        <summary className="font-bold">Card colour key</summary>
        <ul className="mt-3 space-y-2">
          <li className="flex items-center gap-2">
            <span className="size-4 rounded border-2 border-line bg-surface" aria-hidden /> White · same day · “Pending”
          </li>
          <li className="flex items-center gap-2">
            <span className="size-4 rounded border-2 border-amber-300 bg-amber-50" aria-hidden /> Yellow · 2–5 days · “Pending and delay”
          </li>
          <li className="flex items-center gap-2">
            <span className="size-4 rounded border-2 border-red-300 bg-red-50" aria-hidden /> Red · more than 1 week · “Pending and too much delay”
          </li>
          <li className="flex items-center gap-2">
            <span className="size-4 rounded border-2 border-line-strong bg-canvas-2" aria-hidden /> Neutral · day 1 and days 6–7 · not defined in the SRS (open decision)
          </li>
        </ul>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-3">
          <IndianRupee className="size-3.5" aria-hidden /> Use “+1 day” in the demo bar to see cards age.
        </p>
      </details>
    </div>
  );
}
