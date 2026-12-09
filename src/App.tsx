import { CalendarClock, CheckCircle2, Info, LayoutDashboard, RotateCcw, Smartphone, Wrench, X, XCircle, AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog, cx } from './components/ui';
import { useNow } from './components/shared';
import { formatDateTime } from './domain/format';
import type { Role } from './domain/types';
import { AdminApp } from './roles/admin/AdminApp';
import { CustomerApp } from './roles/customer/CustomerApp';
import { TechnicianApp } from './roles/technician/TechnicianApp';
import { actions, persistenceAvailable, useDemo } from './store/store';
import { useUi } from './store/ui';

const ROLES: { value: Role; label: string; icon: typeof Smartphone }[] = [
  { value: 'customer', label: 'Customer', icon: Smartphone },
  { value: 'technician', label: 'Technician', icon: Wrench },
  { value: 'admin', label: 'Admin', icon: LayoutDashboard },
];

function DemoBar() {
  const role = useUi((s) => s.role);
  const setRole = useUi((s) => s.setRole);
  const offset = useDemo((s) => s.data.clockOffsetMs);
  const now = useNow();
  const [confirmReset, setConfirmReset] = useState(false);
  const days = Math.round(offset / 86_400_000);

  return (
    <header className="on-dark relative z-40 bg-ink text-canvas md:sticky md:top-0">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-brand-700 text-sm font-extrabold" aria-hidden>
            H
          </span>
          <span className="font-bold tracking-tight">HelpTab</span>
          <span className="rounded-md border border-dashed border-canvas/50 px-1.5 text-[11px] font-semibold tracking-wide text-canvas/80 uppercase">Demo</span>
        </div>

        <nav aria-label="Demo role" className="order-3 w-full md:order-none md:w-auto">
          <div role="tablist" aria-label="View the demo as" className="grid grid-cols-3 rounded-xl bg-white/10 p-1 md:inline-grid">
            {ROLES.map((r) => (
              <button
                key={r.value}
                role="tab"
                type="button"
                aria-selected={role === r.value}
                onClick={() => setRole(r.value)}
                className={cx(
                  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors',
                  role === r.value ? 'bg-canvas text-ink' : 'text-canvas/85 hover:bg-white/10',
                )}
              >
                <r.icon className="size-4" aria-hidden />
                {r.label}
              </button>
            ))}
          </div>
        </nav>

        <div className="ml-auto flex items-center gap-1.5 text-sm">
          <span className="hidden items-center gap-1.5 text-canvas/80 md:inline-flex" title="Demo clock">
            <CalendarClock className="size-4" aria-hidden />
            <span className="tabular">{formatDateTime(now)}</span>
            {days > 0 && <span className="rounded bg-amber-300 px-1.5 text-xs font-bold text-ink">+{days}d</span>}
          </span>
          <button type="button" onClick={() => actions().advanceClock(1)} className="h-9 rounded-lg px-2.5 font-semibold text-canvas/90 hover:bg-white/10" title="Move the demo clock forward one day">
            +1 day<span className="sr-only"> on the demo clock</span>
          </button>
          {days > 0 && (
            <button type="button" onClick={() => actions().resetClock()} className="h-9 rounded-lg px-2.5 font-semibold text-canvas/90 hover:bg-white/10">
              Now
            </button>
          )}
          <button type="button" onClick={() => setConfirmReset(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-canvas/30 px-2.5 font-semibold hover:bg-white/10">
            <RotateCcw className="size-4" aria-hidden />
            Reset<span className="hidden lg:inline"> demo</span>
          </button>
        </div>
      </div>
      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          actions().resetDemo();
          useUi.getState().resetUi();
          setConfirmReset(false);
          useUi.getState().toast('Demo reset to the starting data.', 'info');
        }}
        title="Reset the demo?"
        description="All bookings, payments, notifications and settings go back to the starting data. This can't be undone."
        confirmLabel="Reset demo"
        tone="danger"
      />
    </header>
  );
}

function Toaster() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismissToast);
  const Icon = { success: CheckCircle2, danger: XCircle, info: Info, warning: AlertTriangle };
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3 md:top-16">
      {toasts.map((t) => {
        const I = Icon[t.tone];
        return (
          <div
            key={t.id}
            role={t.tone === 'danger' ? 'alert' : 'status'}
            className={cx(
              'anim-toast pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium shadow-lg',
              t.tone === 'danger' ? 'bg-red-700 text-white' : t.tone === 'warning' ? 'bg-amber-100 text-ink' : 'bg-ink text-canvas',
            )}
          >
            <I className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span className="flex-1">{t.text}</span>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="-m-1 rounded p-1 opacity-80 hover:opacity-100">
              <X className="size-4" aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export default function App() {
  const role = useUi((s) => s.role);
  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <DemoBar />
      {!persistenceAvailable && (
        <p className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-800">This browser blocks local storage, so demo state resets on reload.</p>
      )}
      <Toaster />
      <main id="main">
        {role === 'customer' && <CustomerApp />}
        {role === 'technician' && <TechnicianApp />}
        {role === 'admin' && <AdminApp />}
      </main>
    </div>
  );
}
