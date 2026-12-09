import { Check, FileCheck2, FileUp, LocateFixed } from 'lucide-react';
import { useState } from 'react';
import { AppHeader } from '../../components/MobileShell';
import { Alert, Button, cx, Field, OtpInput, SimTag, TextInput } from '../../components/ui';
import { DEMO_LOGIN_OTP } from '../../domain/config';
import { formatPhone } from '../../domain/format';
import { otpService, wait } from '../../services';
import { actions, useDemo } from '../../store/store';
import { toast } from '../../store/ui';

export function TechPhoneStep() {
  const techs = useDemo((s) => s.data.technicians);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submit = async (value = phone) => {
    setLoading(true);
    const r = actions().techStartLogin(value);
    if (!r.ok) {
      setLoading(false);
      return setError(r.error);
    }
    await otpService.sendLoginOtp(value);
    setLoading(false);
  };
  return (
    <form
      className="flex flex-1 flex-col px-5 pt-10 pb-6"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <p className="text-sm font-bold text-brand-700">HelpTab Partner</p>
      <h1 className="mt-2 text-2xl font-extrabold tracking-tight">Log in to your partner account</h1>
      <p className="mt-1.5 text-ink-2">New technicians can sign up with the same number.</p>
      <div className="mt-6">
        <Field label="Mobile number" htmlFor="t-phone" error={error}>
          <TextInput id="t-phone" prefix="+91" inputMode="tel" value={phone} invalid={!!error} placeholder="98400 11223" onChange={(e) => (setPhone(e.target.value.replace(/[^\d ]/g, '').slice(0, 11)), setError(null))} />
        </Field>
      </div>
      <div className="mt-5 rounded-2xl border border-dashed border-line-strong p-3">
        <p className="mb-2 text-xs font-bold tracking-wide text-ink-3 uppercase">Demo technicians</p>
        <ul className="flex flex-col gap-1">
          {techs.slice(0, 5).map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => (setPhone(t.phone), setError(null))} className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-canvas-2">
                <span className="font-semibold">{t.name}</span>
                <span className="text-xs text-ink-3">
                  {t.approval} · <span className="tabular">{formatPhone(t.phone)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-1 px-2 text-xs text-ink-3">Any other valid number starts partner onboarding.</p>
      </div>
      <div className="mt-auto pt-8">
        <Button type="submit" size="lg" block loading={loading}>
          Send OTP
        </Button>
      </div>
    </form>
  );
}

export function TechOtpStep() {
  const phone = useDemo((s) => s.data.techSession.phone);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const verify = async (c = code) => {
    if (c.length !== 6) return setError('Enter the 6-digit code.');
    setLoading(true);
    const good = await otpService.verifyLoginOtp(phone, c);
    setLoading(false);
    if (!good) return setError("That code isn't right. Try again.");
    actions().techLoggedIn();
  };
  return (
    <>
      <AppHeader title="Verify number" onBack={() => actions().techLogout()} />
      <form
        className="flex flex-1 flex-col px-5 pt-6 pb-6"
        onSubmit={(e) => {
          e.preventDefault();
          verify();
        }}
      >
        <p className="text-ink-2">
          Code sent to <strong className="text-ink">{formatPhone(phone)}</strong>
        </p>
        <div className="mt-5">
          <Field label="6-digit code" htmlFor="t-otp" error={error} hint={<>Demo code: <strong className="tabular">{DEMO_LOGIN_OTP}</strong></>}>
            <OtpInput id="t-otp" length={6} value={code} invalid={!!error} autoFocus onChange={(v) => (setCode(v), setError(null))} onComplete={(v) => verify(v)} />
          </Field>
        </div>
        <div className="mt-auto pt-8">
          <Button type="submit" size="lg" block loading={loading}>
            Verify
          </Button>
        </div>
      </form>
    </>
  );
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className={cx('inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold', selected ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-line-strong bg-surface')}>
      {selected && <Check className="size-4" aria-hidden />}
      {children}
    </button>
  );
}

export function TechOnboardingStep() {
  const config = useDemo((s) => s.data.config);
  const phone = useDemo((s) => s.data.techSession.phone);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [services, setServices] = useState<string[]>(['svc-fan-repair']);
  const [areas, setAreas] = useState<string[]>(['600099']);
  const [loc, setLoc] = useState<'off' | 'busy' | 'on'>('off');
  const [docs, setDocs] = useState({ idProof: false, addressProof: false });
  const [error, setError] = useState<string | null>(null);
  const subs = config.subCategories.filter((s) => s.categoryId === 'cat-electrical');
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const submit = () => {
    const subCategories = Array.from(new Set(services.map((id) => config.services.find((s) => s.id === id)!.subCategoryId)));
    const r = actions().registerTechnician({ name, email, phone, services, subCategories, areas, locationEnabled: loc === 'on', documents: docs });
    if (!r.ok) {
      setError(r.error);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    toast('Submitted for approval.');
  };

  return (
    <>
      <AppHeader title="Partner sign-up" onBack={() => actions().techLogout()} />
      <div className="flex flex-col gap-6 px-4 pt-4 pb-6">
        {error && <Alert tone="danger">{error}</Alert>}
        <section className="flex flex-col gap-4" aria-labelledby="ob-1">
          <h2 id="ob-1" className="font-bold">
            1. About you
          </h2>
          <Field label="Full name" htmlFor="ob-name">
            <TextInput id="ob-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="e.g. Ravi Shankar" />
          </Field>
          <Field label="Email" htmlFor="ob-email" optional>
            <TextInput id="ob-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </Field>
        </section>

        <section aria-labelledby="ob-2">
          <h2 id="ob-2" className="font-bold">
            2. Your specialties
          </h2>
          <p className="mb-3 text-sm text-ink-2">Category: Electrical. Pick every service you can do.</p>
          <div className="flex flex-col gap-4">
            {subs.map((sc) => {
              const svcs = config.services.filter((s) => s.subCategoryId === sc.id);
              return (
                <fieldset key={sc.id}>
                  <legend className="mb-1.5 text-sm font-semibold text-ink-2">{sc.name}</legend>
                  <div className="flex flex-wrap gap-2">
                    {svcs.map((s) => (
                      <Chip key={s.id} selected={services.includes(s.id)} onClick={() => setServices(toggle(services, s.id))}>
                        {s.name}
                      </Chip>
                    ))}
                  </div>
                </fieldset>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="ob-3">
          <h2 id="ob-3" className="mb-2 font-bold">
            3. Preferred areas
          </h2>
          <div className="flex flex-wrap gap-2">
            {config.areas.map((a) => (
              <Chip key={a.pincode} selected={areas.includes(a.pincode)} onClick={() => setAreas(toggle(areas, a.pincode))}>
                {a.locality} <span className="font-normal tabular">{a.pincode}</span>
              </Chip>
            ))}
          </div>
        </section>

        <section aria-labelledby="ob-4" className="flex flex-col gap-2">
          <h2 id="ob-4" className="font-bold">
            4. Location
          </h2>
          <Button
            variant={loc === 'on' ? 'subtle' : 'secondary'}
            icon={loc === 'on' ? Check : LocateFixed}
            loading={loc === 'busy'}
            onClick={async () => {
              setLoc('busy');
              await wait(700);
              setLoc('on');
            }}
          >
            {loc === 'on' ? 'Location enabled' : 'Enable location'}
          </Button>
          <p className="text-xs text-ink-3">
            <SimTag className="mr-1">Simulated</SimTag> Used to show your approximate position to customers when en route.
          </p>
        </section>

        <section aria-labelledby="ob-5" className="flex flex-col gap-2">
          <h2 id="ob-5" className="font-bold">
            5. Documents
          </h2>
          <Alert tone="info">This demo does not accept real ID documents. Tap to attach a sample file.</Alert>
          {(
            [
              ['idProof', 'ID proof (Aadhaar / Voter ID)'],
              ['addressProof', 'Address proof'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={docs[k]} onClick={() => setDocs({ ...docs, [k]: !docs[k] })} className={cx('flex min-h-14 items-center gap-3 rounded-2xl border px-4 text-left', docs[k] ? 'border-brand-700 bg-brand-50' : 'border-dashed border-line-strong bg-surface')}>
              {docs[k] ? <FileCheck2 className="size-5 text-brand-700" aria-hidden /> : <FileUp className="size-5 text-ink-2" aria-hidden />}
              <span className="flex-1">
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-xs text-ink-3">{docs[k] ? `sample-${k}.pdf attached (simulated)` : 'Attach sample file'}</span>
              </span>
            </button>
          ))}
        </section>

        <Button size="lg" block onClick={submit}>
          Submit for approval
        </Button>
      </div>
    </>
  );
}
