import { BellRing, ChevronDown, ChevronRight, Fan, MapPin, MapPinOff, ShieldCheck, Clock, BadgeIndianRupee } from 'lucide-react';
import { useState } from 'react';
import { AppHeader } from '../../components/MobileShell';
import { iconFor, scheduleText, serviceOf, StatusBadge } from '../../components/shared';
import { Alert, Badge, Button, Card, Dialog, SectionTitle } from '../../components/ui';
import { formatINR } from '../../domain/format';
import { ACTIVE_FOR_CUSTOMER } from '../../domain/machine';
import type { Service } from '../../domain/types';
import { actions, todayOf, useDemo } from '../../store/store';
import { useUi } from '../../store/ui';
import { PincodeForm } from './Onboarding';

export function useCustomer() {
  const id = useDemo((s) => s.data.customerSession.customerId);
  return useDemo((s) => s.data.customers.find((c) => c.id === id)!);
}

export function useArea() {
  const pin = useDemo((s) => s.data.customerSession.pincode);
  const area = useDemo((s) => s.data.config.areas.find((a) => a.pincode === pin));
  return { pincode: pin, area, serviceable: area?.status === 'active' };
}

export function LocationChip() {
  const { pincode, area } = useArea();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-canvas-2" aria-label={`Service location: ${area?.locality ?? 'Unknown'} ${pincode}. Change pincode`}>
        <MapPin className="size-5 shrink-0 text-brand-700" aria-hidden />
        <span className="min-w-0">
          <span className="flex items-center gap-1 text-[15px] font-bold">
            <span className="truncate">{area?.locality ?? 'Your area'}</span>
            <ChevronDown className="size-4 shrink-0" aria-hidden />
          </span>
          <span className="block text-xs text-ink-3 tabular">{pincode}</span>
        </span>
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Change location" description="Bookings are available only in serviceable pincodes.">
        <PincodeForm
          initial={pincode ?? ''}
          submitLabel="Update location"
          onDone={() => {
            setOpen(false);
            useUi.getState().customerGo({ name: 'home' }, { reset: true });
          }}
        />
      </Dialog>
    </>
  );
}

export function NotHere() {
  const { pincode, area } = useArea();
  const already = useDemo((s) => s.data.notifyMe.some((n) => n.pincode === pincode && n.customerId === s.data.customerSession.customerId));
  const [saved, setSaved] = useState(false);
  const [open, setOpen] = useState(false);
  const done = saved || already;
  return (
    <div className="flex flex-1 flex-col px-5 pt-10 pb-6">
      <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-800">
        <MapPinOff className="size-7" aria-hidden />
      </span>
      <h1 className="mt-6 text-2xl font-extrabold tracking-tight">We're not here yet</h1>
      <p className="mt-2 text-ink-2">
        HelpTab isn't available in <strong className="text-ink">{area ? `${area.locality}, ` : ''}{pincode}</strong> yet. We're starting in Kolathur (600099).
      </p>
      {done ? (
        <Alert tone="success" title="Thanks, we've noted your interest" className="mt-6">
          In future we will add the service area. We'll let you know when {pincode} goes live.
        </Alert>
      ) : null}
      <div className="mt-auto flex flex-col gap-2 pt-8">
        <Button
          size="lg"
          block
          icon={BellRing}
          disabled={done}
          onClick={() => {
            const r = actions().notifyMe(pincode!);
            if (r.ok) setSaved(true);
          }}
        >
          {done ? 'You’ll be notified' : 'Notify me when live'}
        </Button>
        <Button size="lg" variant="secondary" block onClick={() => setOpen(true)}>
          Try another pincode
        </Button>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Enter another pincode">
        <PincodeForm submitLabel="Check availability" onDone={() => setOpen(false)} />
      </Dialog>
    </div>
  );
}

function useStartBooking() {
  const customer = useCustomer();
  return (svc: Service) => {
    const def = customer.addresses.find((a) => a.isDefault) ?? customer.addresses[0];
    useUi.getState().setDraft({ serviceId: svc.id, addressId: def?.id ?? null, date: null, slotId: null, contactPhone: customer.phone, unpaidBookingId: null });
    useUi.getState().customerGo({ name: 'schedule' });
  };
}

export function Home() {
  const config = useDemo((s) => s.data.config);
  const customer = useCustomer();
  const bookings = useDemo((s) => s.data.bookings.filter((b) => b.customerId === customer.id));
  const today = useDemo((s) => todayOf(s.data));
  const go = useUi((s) => s.customerGo);
  const start = useStartBooking();
  const fan = config.services.find((s) => s.id === 'svc-fan-repair');
  const featured = fan?.active ? fan : config.services.find((s) => s.active);
  const active = bookings.filter((b) => ACTIVE_FOR_CUSTOMER.includes(b.status)).sort((a, b) => a.date.localeCompare(b.date));
  const needsAction = active.filter((b) => b.status === 'charge_pending' || b.status === 'awaiting_completion' || b.status === 'arrived' || b.status === 'pending_collection');

  return (
    <div className="flex flex-col gap-6 px-4 pt-4 pb-6">
      <p className="text-ink-2">
        Hi <strong className="text-ink">{customer.name.split(' ')[0]}</strong>, what needs fixing today?
      </p>

      {needsAction.map((b) => (
        <Alert
          key={b.id}
          tone="warning"
          title={
            b.status === 'charge_pending'
              ? 'Approve or reject an extra charge'
              : b.status === 'arrived'
                ? 'Your technician has arrived'
                : b.status === 'awaiting_completion'
                  ? 'Share your completion code'
                  : b.charge?.paymentStatus === 'unpaid'
                    ? `${formatINR(b.charge.amount)} extra charge unpaid`
                    : 'Share your collection code'
          }
          action={
            <Button size="sm" variant="secondary" onClick={() => go({ name: 'booking', bookingId: b.id })}>
              Open {b.code}
            </Button>
          }
        >
          {serviceOf(config, b.serviceId)?.name} · {scheduleText(config, b)}
        </Alert>
      ))}

      {featured && (
        <Card as="section" className="overflow-hidden" aria-labelledby="featured-title">
          <div className="flex gap-4 p-4">
            <div className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
              <Fan className="size-11" strokeWidth={1.5} aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-brand-700">Electrical › Fan</p>
              <h2 id="featured-title" className="text-lg font-extrabold tracking-tight">
                {featured.name}
              </h2>
              <p className="mt-0.5 text-sm text-ink-2">Ceiling or wall fan not working, noisy or wobbling.</p>
            </div>
          </div>
          <ul className="grid grid-cols-3 border-t border-line text-center text-xs text-ink-2">
            <li className="flex flex-col items-center gap-1 px-2 py-2.5">
              <BadgeIndianRupee className="size-4 text-brand-700" aria-hidden />
              <span>
                <strong className="text-sm text-ink tabular">{formatINR(featured.basePrice)}</strong> base
              </span>
            </li>
            <li className="flex flex-col items-center gap-1 border-x border-line px-2 py-2.5">
              <Clock className="size-4 text-brand-700" aria-hidden />
              2-hour slots
            </li>
            <li className="flex flex-col items-center gap-1 px-2 py-2.5">
              <ShieldCheck className="size-4 text-brand-700" aria-hidden />
              Extras need your OK
            </li>
          </ul>
          <div className="border-t border-line p-3">
            <Button block size="lg" onClick={() => start(featured)}>
              Book {featured.name} · {formatINR(featured.basePrice)}
            </Button>
          </div>
        </Card>
      )}

      <section aria-labelledby="cat-title">
        <SectionTitle id="cat-title">All services</SectionTitle>
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {config.categories.map((c) => {
            const Icon = iconFor(c.icon);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  disabled={!c.active}
                  onClick={() => go({ name: 'category', categoryId: c.id })}
                  className="flex h-full w-full flex-col items-start gap-2 rounded-2xl border border-line bg-surface p-3.5 text-left hover:border-brand-200 disabled:cursor-not-allowed disabled:bg-canvas-2/50"
                >
                  <span className={c.active ? 'text-brand-700' : 'text-ink-3'}>
                    <Icon className="size-6" aria-hidden />
                  </span>
                  <span className="text-sm font-bold">{c.name}</span>
                  {c.active ? <span className="text-xs text-ink-3">{c.description}</span> : <Badge tone="neutral">Coming soon</Badge>}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {active.length > 0 && (
        <section aria-labelledby="up-title">
          <SectionTitle id="up-title" action={<Button size="sm" variant="ghost" onClick={() => go({ name: 'bookings' })}>All bookings</Button>}>
            Upcoming
          </SectionTitle>
          <ul className="flex flex-col gap-2">
            {active.slice(0, 3).map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => go({ name: 'booking', bookingId: b.id })} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 text-left hover:border-brand-200">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold">
                      {serviceOf(config, b.serviceId)?.name} <span className="font-medium text-ink-3">· {b.code}</span>
                    </p>
                    <p className="text-[13px] text-ink-2">{b.date === today ? 'Today' : scheduleText(config, b)}</p>
                    <div className="mt-1.5">
                      <StatusBadge booking={b} audience="customer" />
                    </div>
                  </div>
                  <ChevronRight className="size-5 text-ink-3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function CategoryScreen({ categoryId }: { categoryId: string }) {
  const config = useDemo((s) => s.data.config);
  const cat = config.categories.find((c) => c.id === categoryId);
  const go = useUi((s) => s.customerGo);
  const back = useUi((s) => s.customerBack);
  const subs = config.subCategories.filter((s) => s.categoryId === categoryId);
  return (
    <>
      <AppHeader title={cat?.name ?? 'Category'} onBack={back} />
      <div className="px-4 pt-4 pb-6">
        <p className="mb-3 text-sm text-ink-2">Choose what needs attention.</p>
        <ul className="flex flex-col gap-2">
          {subs.map((sc) => {
            const Icon = iconFor(sc.icon);
            const live = config.services.filter((s) => s.subCategoryId === sc.id && s.active);
            return (
              <li key={sc.id}>
                <button type="button" onClick={() => go({ name: 'subcategory', subCategoryId: sc.id })} className="flex w-full items-center gap-3.5 rounded-2xl border border-line bg-surface p-3.5 text-left hover:border-brand-200">
                  <span className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl ${live.length ? 'bg-brand-50 text-brand-700' : 'bg-canvas-2 text-ink-3'}`}>
                    <Icon className="size-6" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{sc.name}</span>
                    <span className="block text-[13px] text-ink-2">{sc.description}</span>
                  </span>
                  {live.length ? (
                    <span className="text-xs font-semibold text-brand-700">
                      {live.length} bookable
                    </span>
                  ) : (
                    <Badge tone="neutral">Coming soon</Badge>
                  )}
                  <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

export function SubCategoryScreen({ subCategoryId }: { subCategoryId: string }) {
  const config = useDemo((s) => s.data.config);
  const pincode = useDemo((s) => s.data.customerSession.pincode);
  const sub = config.subCategories.find((c) => c.id === subCategoryId);
  const back = useUi((s) => s.customerBack);
  const start = useStartBooking();
  const services = config.services.filter((s) => s.subCategoryId === subCategoryId);
  return (
    <>
      <AppHeader title={sub?.name ?? 'Services'} onBack={back} />
      <div className="px-4 pt-4 pb-6">
        <p className="mb-3 text-sm text-ink-2">Prices are fixed base prices. Any extra work is quoted on site and added only if you approve.</p>
        <ul className="flex flex-col gap-2.5">
          {services.map((svc) => {
            const bookable = svc.active && !!pincode && svc.activeAreas.includes(pincode);
            const Icon = iconFor(sub?.icon ?? '');
            return (
              <li key={svc.id}>
                <Card className="p-4">
                  <div className="flex gap-3.5">
                    <span className={`inline-flex size-12 shrink-0 items-center justify-center rounded-xl ${bookable ? 'bg-brand-50 text-brand-700' : 'bg-canvas-2 text-ink-3'}`}>
                      <Icon className="size-6" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-bold">{svc.name}</h2>
                        <span className="shrink-0 font-extrabold tabular">{formatINR(svc.basePrice)}</span>
                      </div>
                      <p className="mt-0.5 text-[13px] text-ink-2">{svc.description}</p>
                      {svc.issueTags.length > 0 && <p className="mt-1.5 text-xs text-ink-3">Common: {svc.issueTags.slice(0, 3).join(' · ')}</p>}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-end gap-2">
                    {bookable ? (
                      <Button onClick={() => start(svc)}>Book now</Button>
                    ) : (
                      <span className="text-sm text-ink-3">{svc.active ? 'Not available in your pincode' : 'Coming soon in the pilot'}</span>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
