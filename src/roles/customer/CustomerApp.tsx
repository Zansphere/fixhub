import { Bell, ClipboardList, Home as HomeIcon, LogOut, Pencil, Plus, Trash2, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AppHeader, BottomNav, GuideCard, MobileShell } from '../../components/MobileShell';
import { useUnread } from '../../components/shared';
import { Badge, Button, Card, Field, IconButton, SectionTitle, Select } from '../../components/ui';
import { DEMO_LOGIN_OTP } from '../../domain/config';
import { formatPhone } from '../../domain/format';
import type { Address } from '../../domain/types';
import { actions, useDemo } from '../../store/store';
import { toast, useUi, type CustomerScreen } from '../../store/ui';
import { AddressDialog, ConfirmedScreen, NoTechScreen, PaymentFailedScreen, ReviewScreen, ScheduleScreen } from './BookingFlow';
import { BookingDetail, BookingsList, IssueScreen, NotificationsScreen } from './Bookings';
import { CategoryScreen, Home, LocationChip, NotHere, SubCategoryScreen, useArea, useCustomer } from './Browse';
import { LocationStep, NotificationStep, OtpStep, PhoneStep } from './Onboarding';

function CustomerGuide() {
  return (
    <>
      <GuideCard title="Customer demo inputs">
        <p>
          Login OTP: <code>{DEMO_LOGIN_OTP}</code>
        </p>
        <p>
          Serviceable pincode: <code>600099</code>. Try <code>600040</code> to see “We're not here yet”.
        </p>
        <p>
          Slot <strong>5–7 PM</strong> has no eligible technician in Kolathur, so it shows the no-technician screen.
        </p>
        <p>The checkout lets you pick success, failure, an incomplete payment, or a technician getting booked mid-payment.</p>
      </GuideCard>
      <GuideCard title="Simulated in this demo">
        <p>OTP SMS, push notifications, payments, GPS location and media uploads are simulated behind service interfaces. No real card, UPI or bank details are requested.</p>
      </GuideCard>
      <GuideCard title="Tip">
        <p>Switch to Technician (log in as Murugan) to accept the job you just booked. The same booking updates in all three views.</p>
      </GuideCard>
    </>
  );
}

function AccountScreen() {
  const customer = useCustomer();
  const customers = useDemo((s) => s.data.customers);
  const session = useDemo((s) => s.data.customerSession);
  const [addrOpen, setAddrOpen] = useState(false);
  const [editing, setEditing] = useState<Address | null>(null);
  return (
    <>
      <AppHeader title="Account" />
      <div className="flex flex-col gap-5 px-4 pt-4 pb-6">
        <Card className="p-4">
          <p className="text-lg font-extrabold">{customer.name}</p>
          <p className="text-sm text-ink-2 tabular">{formatPhone(customer.phone)}</p>
          <p className="mt-2 text-xs text-ink-3">Notifications: {session.notificationPermission === 'granted' ? 'Allowed' : session.notificationPermission === 'denied' ? 'Not allowed (in-app only)' : 'Not asked'}</p>
        </Card>

        <section aria-labelledby="ad-h">
          <SectionTitle id="ad-h" action={<Button size="sm" variant="ghost" icon={Plus} onClick={() => (setEditing(null), setAddrOpen(true))}>Add new</Button>}>
            Saved addresses
          </SectionTitle>
          <ul className="flex flex-col gap-2">
            {customer.addresses.map((a) => (
              <li key={a.id} className="rounded-2xl border border-line bg-surface p-3.5">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-bold">
                      {a.label} {a.isDefault && <Badge tone="teal" dot={false}>Default</Badge>}
                    </p>
                    <p className="text-[13px] text-ink-2">
                      {a.line1}, {a.line2} – {a.pincode}
                    </p>
                  </div>
                  <IconButton label={`Edit ${a.label} address`} icon={Pencil} onClick={() => (setEditing(a), setAddrOpen(true))} />
                  <IconButton
                    label={`Delete ${a.label} address`}
                    icon={Trash2}
                    onClick={() => {
                      const r = actions().deleteAddress(a.id);
                      toast(r.ok ? 'Address deleted' : r.error, r.ok ? 'info' : 'danger');
                    }}
                  />
                </div>
                {!a.isDefault && (
                  <Button size="sm" variant="ghost" className="mt-1 -ml-2" onClick={() => actions().setDefaultAddress(a.id)}>
                    Set as default
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="demo-acc-h" className="rounded-2xl border border-dashed border-line-strong p-4">
          <h2 id="demo-acc-h" className="text-sm font-bold">
            Demo: switch customer account
          </h2>
          <p className="mb-3 text-[13px] text-ink-2">Seeded Pending collection jobs belong to other customers. Switch here to see their codes.</p>
          <Field label="Customer" htmlFor="demo-cust">
            <Select
              id="demo-cust"
              value={customer.id}
              onChange={(e) => {
                actions().switchCustomer(e.target.value);
                useUi.getState().customerGo({ name: 'home' }, { reset: true });
                useUi.getState().resetDraft();
              }}
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {formatPhone(c.phone)}
                </option>
              ))}
            </Select>
          </Field>
        </section>

        <Button variant="secondary" icon={LogOut} onClick={() => actions().customerLogout()}>
          Log out
        </Button>
      </div>
      <AddressDialog open={addrOpen} onClose={() => setAddrOpen(false)} editing={editing} />
    </>
  );
}

type Tab = 'home' | 'bookings' | 'notifications' | 'account';
const TAB_SCREENS: CustomerScreen['name'][] = ['home', 'bookings', 'notifications', 'account'];

function renderScreen(s: CustomerScreen) {
  switch (s.name) {
    case 'home':
      return <Home />;
    case 'category':
      return <CategoryScreen categoryId={s.categoryId} />;
    case 'subcategory':
      return <SubCategoryScreen subCategoryId={s.subCategoryId} />;
    case 'schedule':
      return <ScheduleScreen />;
    case 'no-tech':
      return <NoTechScreen />;
    case 'review':
      return <ReviewScreen />;
    case 'payment-failed':
      return <PaymentFailedScreen bookingId={s.bookingId} outcome={s.outcome} />;
    case 'confirmed':
      return <ConfirmedScreen bookingId={s.bookingId} />;
    case 'bookings':
      return <BookingsList />;
    case 'booking':
      return <BookingDetail bookingId={s.bookingId} />;
    case 'issue':
      return <IssueScreen bookingId={s.bookingId} />;
    case 'notifications':
      return <NotificationsScreen />;
    case 'account':
      return <AccountScreen />;
  }
}

export function CustomerApp() {
  const session = useDemo((s) => s.data.customerSession);
  const stack = useUi((s) => s.customerStack);
  const go = useUi((s) => s.customerGo);
  const unread = useUnread('customer', session.customerId);
  const { serviceable } = useArea();
  const screen = stack[stack.length - 1] ?? { name: 'home' };

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screen]);

  let body: React.ReactNode;
  let showNav = false;
  if (session.stage === 'phone') body = <PhoneStep />;
  else if (session.stage === 'otp') body = <OtpStep />;
  else if (session.stage === 'notifications') body = <NotificationStep />;
  else if (session.stage === 'location' || !session.pincode) body = <LocationStep />;
  else if (!serviceable && !['booking', 'bookings', 'notifications', 'account', 'issue'].includes(screen.name)) {
    body = (
      <>
        <AppHeader left={<LocationChip />} />
        <NotHere />
      </>
    );
    showNav = true;
  } else {
    showNav = TAB_SCREENS.includes(screen.name);
    body =
      screen.name === 'home' ? (
        <>
          <AppHeader
            left={<LocationChip />}
            right={<IconButton label={`Notifications${unread ? `, ${unread} unread` : ''}`} icon={Bell} onClick={() => go({ name: 'notifications' }, { reset: true })} />}
          />
          <Home />
        </>
      ) : (
        renderScreen(screen)
      );
  }

  const active: Tab = (TAB_SCREENS.includes(screen.name) ? screen.name : 'home') as Tab;

  return (
    <MobileShell label="Customer app" guide={<CustomerGuide />}>
      <div key={session.stage + screen.name} className="flex flex-1 flex-col">
        {body}
      </div>
      {showNav && (
        <BottomNav<Tab>
          active={active}
          onSelect={(k) => go({ name: k } as CustomerScreen, { reset: true })}
          items={[
            { key: 'home', label: 'Home', icon: HomeIcon },
            { key: 'bookings', label: 'Bookings', icon: ClipboardList },
            { key: 'notifications', label: 'Alerts', icon: Bell, badge: unread },
            { key: 'account', label: 'Account', icon: User },
          ]}
        />
      )}
    </MobileShell>
  );
}
