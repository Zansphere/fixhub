import { Bell, Loader2, LocateFixed, MapPin, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { AppHeader } from '../../components/MobileShell';
import { Alert, Button, Field, OtpInput, SimTag, TextInput } from '../../components/ui';
import { DEMO_LOGIN_OTP } from '../../domain/config';
import { formatPhone, isValidPincode } from '../../domain/format';
import { locationService, otpService, pushService } from '../../services';
import { actions, useDemo } from '../../store/store';

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand-700 text-lg font-extrabold text-white" aria-hidden>
        H
      </span>
      <div>
        <p className="text-lg leading-tight font-extrabold tracking-tight">HelpTab</p>
        <p className="text-xs text-ink-3">Electrical repairs, Kolathur</p>
      </div>
    </div>
  );
}

export function PhoneStep() {
  const [phone, setPhone] = useState(useDemo((s) => s.data.customerSession.phone) || '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  return (
    <form
      className="flex flex-1 flex-col px-5 pt-10 pb-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setLoading(true);
        const r = actions().customerStartLogin(phone);
        if (!r.ok) {
          setError(r.error);
          setLoading(false);
          return;
        }
        await otpService.sendLoginOtp(phone);
        setLoading(false);
      }}
    >
      <Brand />
      <h1 className="mt-10 text-2xl font-extrabold tracking-tight">Log in with your mobile number</h1>
      <p className="mt-1.5 text-ink-2">We'll send a one-time code to verify it.</p>
      <div className="mt-6">
        <Field label="Mobile number" htmlFor="c-phone" error={error} hint="10-digit Indian mobile number">
          <TextInput
            id="c-phone"
            prefix="+91"
            inputMode="tel"
            autoComplete="tel-national"
            value={phone}
            invalid={!!error}
            placeholder="98410 23456"
            onChange={(e) => {
              setPhone(e.target.value.replace(/[^\d ]/g, '').slice(0, 11));
              setError(null);
            }}
          />
        </Field>
      </div>
      <div className="mt-auto pt-8">
        <Button type="submit" size="lg" block loading={loading}>
          Send OTP
        </Button>
        <p className="mt-3 text-center text-xs text-ink-3">
          <SimTag className="mr-1">Simulated SMS</SimTag> Any valid number works in this demo.
        </p>
      </div>
    </form>
  );
}

export function OtpStep() {
  const phone = useDemo((s) => s.data.customerSession.phone);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resent, setResent] = useState(false);
  const verify = async (c = code) => {
    if (c.length !== 6) {
      setError('Enter the 6-digit code.');
      return;
    }
    setLoading(true);
    const okCode = await otpService.verifyLoginOtp(phone, c);
    setLoading(false);
    if (!okCode) {
      setError("That code isn't right. Check the SMS and try again.");
      return;
    }
    actions().customerLoggedIn();
  };
  return (
    <>
      <AppHeader onBack={() => actions().customerLogout()} title="Verify number" />
      <form
        className="flex flex-1 flex-col px-5 pt-6 pb-6"
        onSubmit={(e) => {
          e.preventDefault();
          verify();
        }}
      >
        <p className="text-ink-2">
          Enter the code sent to <strong className="text-ink">{formatPhone(phone)}</strong>
        </p>
        <div className="mt-5">
          <Field label="6-digit code" htmlFor="c-otp" error={error} hint={<>Demo code: <strong className="tabular">{DEMO_LOGIN_OTP}</strong></>}>
            <OtpInput id="c-otp" length={6} value={code} invalid={!!error} autoFocus onChange={(v) => (setCode(v), setError(null))} onComplete={(v) => verify(v)} />
          </Field>
        </div>
        <button
          type="button"
          className="mt-4 self-start text-sm font-semibold text-brand-700 hover:underline"
          onClick={async () => {
            await otpService.sendLoginOtp(phone);
            setResent(true);
          }}
        >
          {resent ? 'Code sent again' : 'Resend code'}
        </button>
        <div className="mt-auto pt-8">
          <Button type="submit" size="lg" block loading={loading}>
            Verify and continue
          </Button>
        </div>
      </form>
    </>
  );
}

export function NotificationStep() {
  const [busy, setBusy] = useState<'allow' | 'deny' | null>(null);
  const choose = async (c: 'allow' | 'deny') => {
    setBusy(c);
    const r = await pushService.requestPermission(c);
    actions().setNotificationPermission(r);
  };
  return (
    <div className="flex flex-1 flex-col px-5 pt-10 pb-6">
      <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        <Bell className="size-7" aria-hidden />
      </span>
      <h1 className="mt-6 text-2xl font-extrabold tracking-tight">Stay updated on your repair</h1>
      <p className="mt-2 text-ink-2">We'll notify you when a technician accepts, is on the way, arrives, and when we need your approval for extra charges.</p>
      <ul className="mt-6 space-y-3 text-sm">
        {['Technician confirmed and on the way', 'Start and completion codes', 'Extra charge approvals'].map((t) => (
          <li key={t} className="flex items-center gap-2.5">
            <ShieldCheck className="size-5 text-brand-700" aria-hidden />
            {t}
          </li>
        ))}
      </ul>
      <div className="mt-auto flex flex-col gap-2 pt-8">
        <Button size="lg" block onClick={() => choose('allow')} loading={busy === 'allow'} disabled={!!busy}>
          Allow notifications
        </Button>
        <Button size="lg" variant="ghost" block onClick={() => choose('deny')} loading={busy === 'deny'} disabled={!!busy}>
          Not now
        </Button>
        <p className="text-center text-xs text-ink-3">
          <SimTag className="mr-1">Simulated</SimTag> No real browser permission is requested.
        </p>
      </div>
    </div>
  );
}

export function PincodeForm({ onDone, initial = '', submitLabel = 'Check availability' }: { onDone?: (serviceable: boolean) => void; initial?: string; submitLabel?: string }) {
  const [pin, setPin] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!isValidPincode(pin)) {
          setError('Enter a valid 6-digit pincode.');
          return;
        }
        const r = actions().setPincode(pin);
        if (!r.ok) setError(r.error);
        else onDone?.(r.value.serviceable);
      }}
      className="flex flex-col gap-3"
    >
      <Field label="Pincode" htmlFor="c-pin" error={error} hint="Pilot area: Kolathur, 600099">
        <TextInput
          id="c-pin"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          value={pin}
          invalid={!!error}
          placeholder="600099"
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
            setError(null);
          }}
        />
      </Field>
      <Button type="submit" variant="secondary" block>
        {submitLabel}
      </Button>
    </form>
  );
}

export function LocationStep() {
  const [state, setState] = useState<'ask' | 'detecting' | 'denied'>('ask');
  const detect = async (choice: 'allow' | 'deny') => {
    setState('detecting');
    const r = await locationService.detect(choice);
    if (r.status === 'denied') {
      actions().setLocationPermission('denied');
      setState('denied');
      return;
    }
    actions().setLocationPermission('granted');
    actions().setPincode(r.pincode);
  };
  return (
    <div className="flex flex-1 flex-col px-5 pt-10 pb-6">
      <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        <MapPin className="size-7" aria-hidden />
      </span>
      <h1 className="mt-6 text-2xl font-extrabold tracking-tight">Where do you need help?</h1>
      <p className="mt-2 text-ink-2">We're live in Kolathur, Chennai. Let's check your area.</p>

      {state === 'denied' && (
        <Alert tone="warning" title="Location permission denied" className="mt-5">
          Enter your pincode instead.
        </Alert>
      )}

      <div className="mt-6 flex flex-col gap-3">
        {state !== 'denied' && (
          <>
            <Button size="lg" block icon={state === 'detecting' ? Loader2 : LocateFixed} disabled={state === 'detecting'} onClick={() => detect('allow')} className={state === 'detecting' ? '[&_svg]:animate-spin' : ''}>
              {state === 'detecting' ? 'Detecting location…' : 'Use my current location'}
            </Button>
            <button type="button" onClick={() => detect('deny')} disabled={state === 'detecting'} className="self-center text-sm font-semibold text-ink-2 underline-offset-2 hover:underline">
              Simulate “Don't allow” location
            </button>
            <div className="my-2 flex items-center gap-3 text-xs font-semibold text-ink-3 uppercase">
              <span className="h-px flex-1 bg-line" /> or enter pincode <span className="h-px flex-1 bg-line" />
            </div>
          </>
        )}
        <PincodeForm />
      </div>
      <p className="mt-auto pt-6 text-center text-xs text-ink-3">
        <SimTag className="mr-1">Simulated GPS</SimTag> Detection returns Kolathur (600099).
      </p>
    </div>
  );
}
