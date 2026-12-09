import { Building2, CalendarDays, CheckCircle2, Clock, CreditCard, Fan, Home as HomeIcon, Landmark, MapPin, Pencil, Phone, Plus, Smartphone, UserX, Wallet, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AppHeader, StickyAction } from '../../components/MobileShell';
import { scheduleText, serviceOf, slotLabel, useNow } from '../../components/shared';
import { Alert, Badge, Button, Card, cx, Dialog, Field, Row, SectionTitle, Select, SimTag, Spinner, TextInput, Toggle } from '../../components/ui';
import { isSlotBookable } from '../../domain/assignment';
import { addDays, formatDate, formatINR, formatPhone, isValidIndianMobile, isValidPincode, normalisePhone, relativeDay } from '../../domain/format';
import { taxFor } from '../../domain/pricing';
import type { Address, AddressLabel } from '../../domain/types';
import { paymentService, wait, type PaymentMethod, type SimulatedOutcome } from '../../services';
import { actions, todayOf, useDemo } from '../../store/store';
import { toast, useUi } from '../../store/ui';
import { useCustomer } from './Browse';
import { OtpCard } from './OtpCard';

// ---------------------------------------------------------------------------
// Address dialog
// ---------------------------------------------------------------------------

export function AddressDialog({ open, onClose, editing, onSaved }: { open: boolean; onClose: () => void; editing?: Address | null; onSaved?: (id: string) => void }) {
  const [form, setForm] = useState({ label: 'Home' as AddressLabel, line1: '', line2: '', landmark: '', pincode: '600099', makeDefault: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (open)
      setForm(
        editing
          ? { label: editing.label, line1: editing.line1, line2: editing.line2, landmark: editing.landmark, pincode: editing.pincode, makeDefault: editing.isDefault }
          : { label: 'Home', line1: '', line2: '', landmark: '', pincode: '600099', makeDefault: false },
      );
    setErrors({});
  }, [open, editing]);
  const save = () => {
    const e: Record<string, string> = {};
    if (!form.line1.trim()) e.line1 = 'Add a flat or house number and building.';
    if (!form.line2.trim()) e.line2 = 'Add the street and area.';
    if (!isValidPincode(form.pincode)) e.pincode = 'Enter a valid 6-digit pincode.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const { makeDefault, ...addr } = form;
    if (editing) {
      const r = actions().updateAddress(editing.id, addr);
      if (!r.ok) return setErrors({ line1: r.error });
      if (makeDefault) actions().setDefaultAddress(editing.id);
      onSaved?.(editing.id);
    } else {
      const r = actions().addAddress(addr, makeDefault);
      if (!r.ok) return setErrors({ line1: r.error });
      onSaved?.(r.value);
    }
    toast(editing ? 'Address updated' : 'Address added');
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? 'Edit address' : 'Add new address'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save address</Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Save as</legend>
          <div className="flex gap-2">
            {(['Home', 'Work', 'Other'] as AddressLabel[]).map((l) => (
              <label key={l} className={cx('flex h-10 items-center rounded-xl border px-4 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-700', form.label === l ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-line-strong')}>
                <input type="radio" name="addr-label" className="sr-only" checked={form.label === l} onChange={() => setForm({ ...form, label: l })} />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Flat / house no., building" htmlFor="ad-l1" error={errors.line1}>
          <TextInput id="ad-l1" value={form.line1} invalid={!!errors.line1} onChange={(e) => setForm({ ...form, line1: e.target.value })} placeholder="Flat 3B, Sri Lakshmi Apartments" />
        </Field>
        <Field label="Street and area" htmlFor="ad-l2" error={errors.line2}>
          <TextInput id="ad-l2" value={form.line2} invalid={!!errors.line2} onChange={(e) => setForm({ ...form, line2: e.target.value })} placeholder="Jawahar Nagar 2nd Main Road, Kolathur" />
        </Field>
        <Field label="Landmark" htmlFor="ad-lm" optional>
          <TextInput id="ad-lm" value={form.landmark} onChange={(e) => setForm({ ...form, landmark: e.target.value })} placeholder="Near Murugan Temple" />
        </Field>
        <Field label="Pincode" htmlFor="ad-pin" error={errors.pincode}>
          <TextInput id="ad-pin" inputMode="numeric" maxLength={6} value={form.pincode} invalid={!!errors.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })} />
        </Field>
        <Toggle checked={form.makeDefault} onChange={(v) => setForm({ ...form, makeDefault: v })} label="Set as default address" description="Used automatically for new bookings." />
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

const LABEL_ICON: Record<AddressLabel, LucideIcon> = { Home: HomeIcon, Work: Building2, Other: MapPin };

// ---------------------------------------------------------------------------
// Address + slot (one step)
// ---------------------------------------------------------------------------

export function ScheduleScreen() {
  const config = useDemo((s) => s.data.config);
  const now = useNow();
  const today = useDemo((s) => todayOf(s.data));
  const customer = useCustomer();
  const draft = useUi((s) => s.draft);
  const setDraft = useUi((s) => s.setDraft);
  const go = useUi((s) => s.customerGo);
  const back = useUi((s) => s.customerBack);
  const svc = serviceOf(config, draft.serviceId ?? '');
  const [addrOpen, setAddrOpen] = useState(false);
  const [editing, setEditing] = useState<Address | null>(null);
  const [editPhone, setEditPhone] = useState(false);
  const [phoneInput, setPhoneInput] = useState(draft.contactPhone);
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const dates = useMemo(() => Array.from({ length: config.bookingWindowDays }, (_, i) => addDays(today, i)), [today, config.bookingWindowDays]);
  const bookableDates = dates.filter((d) => config.slots.some((s) => isSlotBookable(config, d, s.id, now)));
  const date = draft.date && bookableDates.includes(draft.date) ? draft.date : bookableDates[0] ?? null;

  useEffect(() => {
    if (date !== draft.date) setDraft({ date });
    if (!draft.addressId) {
      const def = customer.addresses.find((a) => a.isDefault);
      if (def) setDraft({ addressId: def.id });
    }
    if (!draft.contactPhone) setDraft({ contactPhone: customer.phone });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  if (!svc) {
    return (
      <>
        <AppHeader title="Book a service" onBack={back} />
        <div className="p-4">
          <Alert tone="warning" title="Choose a service first" action={<Button size="sm" onClick={() => go({ name: 'home' }, { reset: true })}>Go to Home</Button>} />
        </div>
      </>
    );
  }

  const address = customer.addresses.find((a) => a.id === draft.addressId);
  const serviceableAddr = (a: Address) => config.areas.find((x) => x.pincode === a.pincode)?.status === 'active' && svc.activeAreas.includes(a.pincode);

  const onContinue = async () => {
    setErr(null);
    if (!address) return setErr('Choose a service address.');
    if (!serviceableAddr(address)) return setErr(`We don't serve ${address.pincode} yet. Choose an address in Kolathur (600099).`);
    if (!date || !draft.slotId) return setErr('Choose a date and time slot.');
    if (!isValidIndianMobile(normalisePhone(draft.contactPhone))) return setErr('Add a valid contact number for the visit.');
    setChecking(true);
    await wait(700);
    const avail = actions().checkAvailability({ serviceId: svc.id, pincode: address.pincode, date, slotId: draft.slotId });
    setChecking(false);
    go(avail.available ? { name: 'review' } : { name: 'no-tech' });
  };

  return (
    <>
      <AppHeader title="Address & time" onBack={back} />
      <div className="flex flex-col gap-6 px-4 pt-4 pb-6">
        <div className="flex items-center gap-3 rounded-2xl bg-brand-50 p-3">
          <Fan className="size-6 text-brand-700" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{svc.name}</p>
            <p className="text-xs text-ink-2">Base price {formatINR(svc.basePrice)}</p>
          </div>
        </div>

        <section aria-labelledby="addr-h">
          <SectionTitle id="addr-h" action={<Button size="sm" variant="ghost" icon={Plus} onClick={() => (setEditing(null), setAddrOpen(true))}>Add new</Button>}>
            Service address
          </SectionTitle>
          <div role="radiogroup" aria-labelledby="addr-h" className="flex flex-col gap-2">
            {customer.addresses.map((a) => {
              const ok = serviceableAddr(a);
              const Icon = LABEL_ICON[a.label];
              const selected = draft.addressId === a.id;
              return (
                <div key={a.id} className={cx('rounded-2xl border bg-surface', selected ? 'border-brand-700 ring-1 ring-brand-700' : 'border-line', !ok && 'bg-canvas-2/40')}>
                  <button type="button" role="radio" aria-checked={selected} aria-disabled={!ok} onClick={() => ok && setDraft({ addressId: a.id })} className="flex w-full gap-3 p-3.5 text-left">
                    <span className={cx('mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full border-2', selected ? 'border-brand-700' : 'border-line-strong')} aria-hidden>
                      {selected && <span className="size-2.5 rounded-full bg-brand-700" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <Icon className="size-4 text-ink-2" aria-hidden />
                        <span className="font-bold">{a.label}</span>
                        {a.isDefault && <Badge tone="teal" dot={false}>Default</Badge>}
                        {!ok && <Badge tone="warning">Not serviceable yet</Badge>}
                      </span>
                      <span className="mt-1 block text-[13px] text-ink-2">
                        {a.line1}, {a.line2}
                        {a.landmark && `, ${a.landmark}`} – <span className="tabular">{a.pincode}</span>
                      </span>
                    </span>
                  </button>
                  <div className="flex gap-1 border-t border-line px-2 py-1">
                    <Button size="sm" variant="ghost" icon={Pencil} onClick={() => (setEditing(a), setAddrOpen(true))} aria-label={`Edit ${a.label} address`}>
                      Edit
                    </Button>
                    {!a.isDefault && (
                      <Button size="sm" variant="ghost" onClick={() => (actions().setDefaultAddress(a.id), toast(`${a.label} is now your default address`))}>
                        Set as default
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
            {customer.addresses.length === 0 && <Alert tone="info" title="No saved addresses">Add an address to continue.</Alert>}
          </div>
        </section>

        <section aria-labelledby="contact-h">
          <SectionTitle id="contact-h">Contact for the visit</SectionTitle>
          {editPhone ? (
            <form
              className="flex items-start gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const d = normalisePhone(phoneInput);
                if (!isValidIndianMobile(d)) return setPhoneErr('Enter a valid 10-digit mobile number.');
                setDraft({ contactPhone: d });
                setEditPhone(false);
              }}
            >
              <div className="flex-1">
                <Field label={<span className="sr-only">Contact number</span>} htmlFor="visit-phone" error={phoneErr}>
                  <TextInput id="visit-phone" prefix="+91" inputMode="tel" autoFocus value={phoneInput} invalid={!!phoneErr} onChange={(e) => (setPhoneInput(e.target.value.replace(/[^\d ]/g, '').slice(0, 11)), setPhoneErr(null))} />
                </Field>
              </div>
              <Button type="submit" className="h-12">
                Save
              </Button>
            </form>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3.5">
              <Phone className="size-5 text-ink-2" aria-hidden />
              <span className="flex-1 font-semibold tabular">{formatPhone(draft.contactPhone || customer.phone)}</span>
              <Button size="sm" variant="ghost" icon={Pencil} onClick={() => (setPhoneInput(draft.contactPhone || customer.phone), setEditPhone(true))}>
                Edit<span className="sr-only"> contact number</span>
              </Button>
            </div>
          )}
        </section>

        <section aria-labelledby="date-h">
          <SectionTitle id="date-h">Date</SectionTitle>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-thin" role="radiogroup" aria-labelledby="date-h">
            {dates.map((d) => {
              const can = bookableDates.includes(d);
              const sel = d === date;
              return (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={sel}
                  disabled={!can}
                  onClick={() => setDraft({ date: d, slotId: null })}
                  className={cx('flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl border text-sm disabled:opacity-40', sel ? 'border-brand-700 bg-brand-700 text-white' : 'border-line-strong bg-surface hover:border-brand-200')}
                >
                  <span className="text-[11px] font-semibold uppercase">{relativeDay(d, today) === 'Today' ? 'Today' : formatDate(d, { weekday: 'short' })}</span>
                  <span className="text-lg font-extrabold tabular">{formatDate(d, { day: 'numeric' })}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="slot-h">
          <SectionTitle id="slot-h">Time slot</SectionTitle>
          <div role="radiogroup" aria-labelledby="slot-h" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {config.slots.map((s) => {
              const can = !!date && isSlotBookable(config, date, s.id, now);
              const sel = draft.slotId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={sel}
                  disabled={!can}
                  onClick={() => setDraft({ slotId: s.id })}
                  className={cx('flex h-12 items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold disabled:text-ink-3 disabled:line-through disabled:opacity-60', sel ? 'border-brand-700 bg-brand-700 text-white' : 'border-line-strong bg-surface hover:border-brand-200')}
                >
                  <Clock className="size-4" aria-hidden />
                  {s.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-ink-3">We check technician availability for your slot before payment.</p>
        </section>

        {err && <Alert tone="danger">{err}</Alert>}
      </div>
      <StickyAction>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-3">{date && draft.slotId ? `${relativeDay(date, today)}, ${slotLabel(config, draft.slotId)}` : 'Pick a slot'}</p>
            <p className="font-extrabold tabular">{formatINR(svc.basePrice)}</p>
          </div>
          <Button size="lg" onClick={onContinue} loading={checking} disabled={!draft.slotId}>
            {checking ? 'Checking…' : 'Continue'}
          </Button>
        </div>
      </StickyAction>
      <AddressDialog open={addrOpen} onClose={() => setAddrOpen(false)} editing={editing} onSaved={(id) => setDraft({ addressId: id })} />
    </>
  );
}

export function NoTechScreen() {
  const config = useDemo((s) => s.data.config);
  const draft = useUi((s) => s.draft);
  const go = useUi((s) => s.customerGo);
  const today = useDemo((s) => todayOf(s.data));
  return (
    <>
      <AppHeader title="Slot unavailable" onBack={() => useUi.getState().customerBack()} />
      <div className="flex flex-1 flex-col px-5 pt-10 pb-6">
        <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-800">
          <UserX className="size-7" aria-hidden />
        </span>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight">No Technicians Available in Your Locality</h1>
        <p className="mt-2 text-ink-2">
          No technicians are currently available for{' '}
          <strong className="text-ink">
            {draft.date ? relativeDay(draft.date, today) : ''}, {draft.slotId ? slotLabel(config, draft.slotId) : ''}
          </strong>
          . You haven't been charged.
        </p>
        <div className="mt-auto flex flex-col gap-2 pt-8">
          <Button
            size="lg"
            block
            onClick={() => {
              useUi.getState().setDraft({ slotId: null });
              const stack = useUi.getState().customerStack;
              const idx = stack.map((s) => s.name).lastIndexOf('schedule');
              if (idx >= 0) useUi.setState({ customerStack: stack.slice(0, idx + 1) });
              else go({ name: 'schedule' }, { replace: true });
            }}
          >
            Choose another slot
          </Button>
          <Button size="lg" variant="secondary" block onClick={() => go({ name: 'home' }, { reset: true })}>
            Back to Home
          </Button>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Review & checkout
// ---------------------------------------------------------------------------

function ReviewBlock({ icon: Icon, title, children, onEdit, editLabel }: { icon: LucideIcon; title: string; children: React.ReactNode; onEdit: () => void; editLabel: string }) {
  return (
    <div className="flex gap-3 p-4">
      <Icon className="mt-0.5 size-5 shrink-0 text-ink-2" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-ink-3 uppercase">{title}</p>
        <div className="mt-0.5 text-[15px]">{children}</div>
      </div>
      <Button size="sm" variant="ghost" onClick={onEdit} aria-label={editLabel}>
        Edit
      </Button>
    </div>
  );
}

export function ReviewScreen() {
  const config = useDemo((s) => s.data.config);
  const customer = useCustomer();
  const draft = useUi((s) => s.draft);
  const setDraft = useUi((s) => s.setDraft);
  const go = useUi((s) => s.customerGo);
  const back = useUi((s) => s.customerBack);
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phone, setPhone] = useState(draft.contactPhone);
  const [phoneErr, setPhoneErr] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const svc = serviceOf(config, draft.serviceId ?? '');
  const address = customer.addresses.find((a) => a.id === draft.addressId);
  if (!svc || !address || !draft.date || !draft.slotId) {
    return (
      <>
        <AppHeader title="Review booking" onBack={back} />
        <div className="p-4">
          <Alert tone="warning" title="Some booking details are missing" action={<Button size="sm" onClick={() => go({ name: 'schedule' }, { replace: true })}>Choose address & slot</Button>} />
        </div>
      </>
    );
  }
  const tax = taxFor(svc.basePrice, config.taxes);
  const total = svc.basePrice + tax;
  const toSchedule = () => {
    const stack = useUi.getState().customerStack;
    const idx = stack.map((s) => s.name).lastIndexOf('schedule');
    if (idx >= 0) useUi.setState({ customerStack: stack.slice(0, idx + 1) });
    else go({ name: 'schedule' }, { replace: true });
  };

  const pay = () => {
    setErr(null);
    const r = actions().createBooking({ serviceId: svc.id, addressId: address.id, date: draft.date!, slotId: draft.slotId!, contactPhone: draft.contactPhone }, draft.unpaidBookingId);
    if (!r.ok) {
      if (r.error.startsWith('No Technicians')) return go({ name: 'no-tech' });
      return setErr(r.error);
    }
    setDraft({ unpaidBookingId: r.value });
    setCheckoutId(r.value);
  };

  return (
    <>
      <AppHeader title="Review booking" onBack={back} />
      <div className="flex flex-col gap-4 px-4 pt-4 pb-6">
        <Card className="divide-y divide-line">
          <ReviewBlock
            icon={Fan}
            title="Service"
            editLabel="Edit service"
            onEdit={() => go({ name: 'subcategory', subCategoryId: svc.subCategoryId })}
          >
            <p className="font-bold">{svc.name}</p>
            <p className="text-[13px] text-ink-2">Electrical › {config.subCategories.find((s) => s.id === svc.subCategoryId)?.name}</p>
          </ReviewBlock>
          <ReviewBlock icon={CalendarDays} title="Schedule" editLabel="Edit schedule" onEdit={toSchedule}>
            <p className="font-bold">{scheduleText(config, { date: draft.date, slotId: draft.slotId })}</p>
          </ReviewBlock>
          <ReviewBlock icon={MapPin} title="Address" editLabel="Edit address" onEdit={toSchedule}>
            <p className="font-bold">{address.label}</p>
            <p className="text-[13px] text-ink-2">
              {address.line1}, {address.line2} – {address.pincode}
            </p>
          </ReviewBlock>
          <ReviewBlock icon={Phone} title="Contact for the visit" editLabel="Edit contact number" onEdit={() => (setPhone(draft.contactPhone), setPhoneOpen(true))}>
            <p className="font-bold tabular">{formatPhone(draft.contactPhone)}</p>
          </ReviewBlock>
        </Card>

        <Card className="p-4">
          <h2 className="mb-1 font-bold">Price details</h2>
          <dl className="text-sm">
            <Row label="Base price" value={formatINR(svc.basePrice)} />
            {config.taxes.enabled ? <Row label={`${config.taxes.label} (${config.taxes.ratePct}%)`} value={formatINR(tax)} /> : <Row label="Taxes" value="Not applicable" muted />}
            <Row label="Total payable now" value={formatINR(total)} strong className="border-t border-line pt-2 text-base" />
          </dl>
          <p className="mt-2 text-[13px] text-ink-2">If the technician finds extra work on site, they'll send a quote. It's added to your bill only if you approve it.</p>
        </Card>

        <p className="px-1 text-xs text-ink-3">Cancellation and refund terms are being finalised for the pilot. You can cancel from View booking until the technician arrives.</p>
        {err && <Alert tone="danger">{err}</Alert>}
      </div>
      <StickyAction>
        <Button size="lg" block onClick={pay}>
          Pay {formatINR(total)}
        </Button>
      </StickyAction>

      <Dialog
        open={phoneOpen}
        onClose={() => setPhoneOpen(false)}
        title="Contact number for the visit"
        description="The technician will call this number."
        footer={
          <>
            <Button variant="secondary" onClick={() => setPhoneOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                const d = normalisePhone(phone);
                if (!isValidIndianMobile(d)) return setPhoneErr('Enter a valid 10-digit mobile number.');
                setDraft({ contactPhone: d });
                setPhoneOpen(false);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Field label="Mobile number" htmlFor="rv-phone" error={phoneErr}>
          <TextInput id="rv-phone" prefix="+91" inputMode="tel" value={phone} invalid={!!phoneErr} onChange={(e) => (setPhone(e.target.value.replace(/[^\d ]/g, '').slice(0, 11)), setPhoneErr(null))} />
        </Field>
      </Dialog>

      <CheckoutDialog
        bookingId={checkoutId}
        onClose={() => setCheckoutId(null)}
        onResult={(id, outcome) => {
          setCheckoutId(null);
          if (outcome === 'success') {
            useUi.getState().resetDraft();
            go({ name: 'confirmed', bookingId: id }, { reset: true });
          } else {
            go({ name: 'payment-failed', bookingId: id, outcome });
          }
        }}
      />
    </>
  );
}

const METHODS: { id: PaymentMethod; label: string; icon: LucideIcon }[] = [
  { id: 'upi', label: 'UPI', icon: Smartphone },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'netbanking', label: 'Net banking', icon: Landmark },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
];

/** Simulated gateway. Never asks for real card or bank details. */
export function CheckoutDialog({
  bookingId,
  amountOverride,
  title,
  onClose,
  onResult,
  allowLostAvailability = true,
  payAction,
}: {
  bookingId: string | null;
  amountOverride?: number;
  title?: string;
  onClose: () => void;
  onResult: (bookingId: string, outcome: SimulatedOutcome) => void;
  allowLostAvailability?: boolean;
  payAction?: (outcome: SimulatedOutcome) => void;
}) {
  const booking = useDemo((s) => s.data.bookings.find((b) => b.id === bookingId));
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [busy, setBusy] = useState(false);
  const amount = amountOverride ?? (booking ? booking.basePrice + booking.taxAmount : 0);

  const run = async (outcome: SimulatedOutcome, lost = false) => {
    if (!bookingId) return;
    setBusy(true);
    const r = await paymentService.checkout({ amount, method, outcome });
    if (payAction) payAction(r.status);
    else actions().payBooking(bookingId, r.status, { simulateLostAvailability: lost });
    setBusy(false);
    onResult(bookingId, r.status);
  };

  return (
    <Dialog
      open={!!bookingId}
      onClose={() => {
        if (busy) return;
        onClose();
      }}
      dismissible={!busy}
      title={title ?? `Pay ${formatINR(amount)}`}
      description={
        <>
          HelpTab checkout <SimTag className="ml-1">Simulated</SimTag>
        </>
      }
    >
      {busy ? (
        <div className="flex flex-col items-center gap-3 py-10">
          <Spinner label="Processing payment…" />
          <p className="text-sm text-ink-3">Don't close this window.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Payment method</legend>
            <div className="grid grid-cols-2 gap-2">
              {METHODS.map((m) => (
                <label key={m.id} className={cx('flex h-12 items-center gap-2 rounded-xl border px-3 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-700', method === m.id ? 'border-brand-700 bg-brand-50' : 'border-line-strong')}>
                  <input type="radio" name="pay-method" className="sr-only" checked={method === m.id} onChange={() => setMethod(m.id)} />
                  <m.icon className="size-4" aria-hidden />
                  {m.label}
                </label>
              ))}
            </div>
          </fieldset>
          <Alert tone="info">Demo checkout — no card, UPI or bank details are collected. Choose an outcome below.</Alert>
          <div className="flex flex-col gap-2">
            <Button size="lg" block onClick={() => run('success')} icon={CheckCircle2} data-autofocus>
              Pay {formatINR(amount)} · success
            </Button>
            <Button variant="dangerOutline" block onClick={() => run('failed')}>
              Simulate payment failure
            </Button>
            <details className="rounded-xl border border-line px-3 py-2 text-sm">
              <summary className="font-semibold text-ink-2">More demo outcomes</summary>
              <div className="mt-2 flex flex-col gap-2 pb-1">
                <Button variant="secondary" size="sm" onClick={() => run('incomplete')}>
                  Close without paying (incomplete)
                </Button>
                {allowLostAvailability && (
                  <Button variant="secondary" size="sm" onClick={() => run('success', true)}>
                    Succeed, but technician gets booked meanwhile
                  </Button>
                )}
              </div>
            </details>
          </div>
        </div>
      )}
    </Dialog>
  );
}

export function PaymentFailedScreen({ bookingId, outcome }: { bookingId: string; outcome: 'failed' | 'incomplete' }) {
  const booking = useDemo((s) => s.data.bookings.find((b) => b.id === bookingId));
  const config = useDemo((s) => s.data.config);
  const go = useUi((s) => s.customerGo);
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  if (!booking) return null;
  const retry = async () => {
    setChecking(true);
    await wait(500);
    const avail = actions().checkAvailability({ serviceId: booking.serviceId, pincode: booking.pincode, date: booking.date, slotId: booking.slotId });
    setChecking(false);
    if (!avail.available) {
      useUi.getState().setDraft({ serviceId: booking.serviceId, addressId: booking.address.id, date: booking.date, slotId: booking.slotId, contactPhone: booking.contactPhone, unpaidBookingId: booking.id });
      return go({ name: 'no-tech' });
    }
    setCheckoutId(booking.id);
  };
  return (
    <>
      <AppHeader title="Payment" onBack={() => go({ name: 'home' }, { reset: true })} />
      <div className="flex flex-1 flex-col px-5 pt-10 pb-6">
        <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-700">
          <CreditCard className="size-7" aria-hidden />
        </span>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight">{outcome === 'failed' ? 'Payment failed' : 'Payment not completed'}</h1>
        <p className="mt-2 text-ink-2">Your booking isn't confirmed yet. No technician has been assigned and no money was taken.</p>
        <Card className="mt-6 p-4 text-sm">
          <dl>
            <Row label="Service" value={serviceOf(config, booking.serviceId)?.name} />
            <Row label="Slot" value={scheduleText(config, booking)} />
            <Row label="Amount" value={formatINR(booking.basePrice + booking.taxAmount)} strong />
          </dl>
        </Card>
        <div className="mt-auto flex flex-col gap-2 pt-8">
          <Button size="lg" block onClick={retry} loading={checking}>
            Retry payment
          </Button>
          <Button size="lg" variant="secondary" block onClick={() => go({ name: 'bookings' }, { reset: true })}>
            Go to My Bookings
          </Button>
        </div>
      </div>
      <CheckoutDialog
        bookingId={checkoutId}
        onClose={() => setCheckoutId(null)}
        onResult={(id, o) => {
          setCheckoutId(null);
          if (o === 'success') {
            useUi.getState().resetDraft();
            go({ name: 'confirmed', bookingId: id }, { reset: true });
          } else go({ name: 'payment-failed', bookingId: id, outcome: o }, { replace: true });
        }}
      />
    </>
  );
}

export function ConfirmedScreen({ bookingId }: { bookingId: string }) {
  const booking = useDemo((s) => s.data.bookings.find((b) => b.id === bookingId));
  const config = useDemo((s) => s.data.config);
  const tech = useDemo((s) => s.data.technicians.find((t) => t.id === booking?.technicianId));
  const go = useUi((s) => s.customerGo);
  if (!booking) return null;
  return (
    <>
      <AppHeader title="Booking confirmed" />
      <div className="flex flex-col gap-4 px-4 pt-6 pb-6">
        <div className="flex flex-col items-center text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-full bg-green-50 text-green-700">
            <CheckCircle2 className="size-8" aria-hidden />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">You're booked</h1>
          <p className="mt-1 text-ink-2">
            Booking ID <strong className="text-ink tabular">{booking.code}</strong>
          </p>
          <p className="text-sm text-ink-2">
            {serviceOf(config, booking.serviceId)?.name} · {scheduleText(config, booking)}
          </p>
        </div>
        {booking.needsManualAssignment ? (
          <Alert tone="warning" title="Awaiting technician assignment">
            The technician who was available for this slot got booked while you were paying. Our team has been alerted and will assign someone shortly. You'll get a notification. Your payment is safe; refund handling is still being finalised.
          </Alert>
        ) : tech ? (
          <Alert tone="success" title={`${tech.name} has been assigned`}>
            We'll notify you once they accept the job.
          </Alert>
        ) : null}
        <OtpCard booking={booking} />
        <div className="flex flex-col gap-2">
          <Button size="lg" block onClick={() => go({ name: 'issue', bookingId }, { reset: false })}>
            Add issue details (optional)
          </Button>
          <Button size="lg" variant="secondary" block onClick={() => go({ name: 'booking', bookingId })}>
            View booking
          </Button>
        </div>
        <p className="text-center text-xs text-ink-3">Photos, a video and a description help the technician come prepared. Assignment doesn't wait for them.</p>
      </div>
    </>
  );
}
