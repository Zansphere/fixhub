import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Star,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import type { Tone } from '../domain/machine';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle' | 'dangerOutline';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 active:bg-brand-900 disabled:bg-ink-3/40 disabled:text-white',
  secondary: 'bg-surface text-ink border border-line-strong hover:bg-canvas-2 disabled:text-ink-3',
  ghost: 'text-brand-700 hover:bg-brand-50 disabled:text-ink-3',
  subtle: 'bg-brand-50 text-brand-800 hover:bg-brand-100 disabled:text-ink-3',
  danger: 'bg-red-700 text-white hover:bg-red-800 disabled:bg-ink-3/40',
  dangerOutline: 'bg-surface text-red-700 border border-red-300 hover:bg-red-50',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-lg',
  md: 'h-11 px-4 text-[15px] gap-2 rounded-xl',
  lg: 'h-14 px-5 text-base gap-2 rounded-2xl',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: LucideIcon;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon: Icon, block, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center font-semibold transition-colors select-none disabled:cursor-not-allowed whitespace-nowrap',
        VARIANTS[variant],
        SIZES[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : Icon ? <Icon className="size-[18px] shrink-0" aria-hidden /> : null}
      {children}
    </button>
  );
});

export function IconButton({ label, icon: Icon, className, ...rest }: { label: string; icon: LucideIcon } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx('inline-flex size-10 items-center justify-center rounded-xl text-ink-2 hover:bg-canvas-2', className)}
      {...rest}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  );
}

// ---------------------------------------------------------------------------
// Surfaces & labels
// ---------------------------------------------------------------------------

export function Card({ className, children, as: As = 'div', ...rest }: { className?: string; children: ReactNode; as?: 'div' | 'section' | 'article' | 'li' } & Record<string, unknown>) {
  return (
    <As className={cx('rounded-2xl border border-line bg-surface', className)} {...rest}>
      {children}
    </As>
  );
}

const TONES: Record<Tone, string> = {
  neutral: 'bg-canvas-2 text-ink-2 border-line-strong',
  info: 'bg-info-50 text-info-700 border-info-100',
  teal: 'bg-brand-50 text-brand-800 border-brand-100',
  success: 'bg-green-50 text-green-700 border-green-100',
  warning: 'bg-amber-50 text-amber-800 border-amber-300',
  danger: 'bg-red-50 text-red-700 border-red-100',
};

const TONE_DOT: Record<Tone, string> = {
  neutral: 'bg-ink-3',
  info: 'bg-info-700',
  teal: 'bg-brand-700',
  success: 'bg-green-700',
  warning: 'bg-amber-800',
  danger: 'bg-red-700',
};

/** Status pill: colour is always paired with a text label. */
export function Badge({ tone = 'neutral', children, className, dot = true }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', TONES[tone], className)}>
      {dot && <span className={cx('size-1.5 rounded-full', TONE_DOT[tone])} aria-hidden />}
      {children}
    </span>
  );
}

export function SimTag({ children = 'Simulated', className }: { children?: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center rounded-md border border-dashed border-ink-3/60 px-1.5 py-px text-[11px] font-semibold uppercase tracking-wide text-ink-3', className)}>
      {children}
    </span>
  );
}

const ALERT_ICON: Record<Tone, LucideIcon> = {
  neutral: Info,
  info: Info,
  teal: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: XCircle,
};

export function Alert({ tone = 'info', title, children, action, className }: { tone?: Tone; title?: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  const Icon = ALERT_ICON[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cx('flex gap-3 rounded-xl border p-3.5 text-sm', TONES[tone], className)}>
      <Icon className="mt-0.5 size-[18px] shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cx(title && 'mt-0.5', 'text-ink-2 [&_strong]:text-ink')}>{children}</div>}
        {action && <div className="mt-2.5">{action}</div>}
      </div>
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-ink-2">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-6 py-10 text-center">
      <span className="mb-3 inline-flex size-12 items-center justify-center rounded-2xl bg-canvas-2 text-ink-2">
        <Icon className="size-6" aria-hidden />
      </span>
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-ink-2">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SectionTitle({ children, action, id }: { children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <h2 id={id} className="text-[15px] font-bold tracking-tight">
        {children}
      </h2>
      {action}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  optional,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  htmlFor: string;
  optional?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-ink">
        {label}
        {optional && <span className="font-normal text-ink-3"> (optional)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="flex items-center gap-1.5 text-sm font-medium text-red-700">
          <XCircle className="size-4 shrink-0" aria-hidden />
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="text-[13px] text-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const inputBase =
  'w-full rounded-xl border bg-surface px-3.5 text-[15px] text-ink placeholder:text-ink-3/80 transition-colors focus:outline-none focus-visible:outline-2 focus-visible:outline-brand-700 focus-visible:outline-offset-0 focus-visible:border-brand-700 disabled:bg-canvas-2';

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; prefix?: string }>(function TextInput(
  { className, invalid, prefix, ...rest },
  ref,
) {
  const describedBy = rest.id ? `${rest.id}-${invalid ? 'error' : 'hint'}` : undefined;
  const input = (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={cx(inputBase, 'h-12', invalid ? 'border-red-700' : 'border-line-strong', prefix && 'pl-14', className)}
      {...rest}
    />
  );
  if (!prefix) return input;
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center border-r border-line pr-2.5 pl-3.5 text-[15px] font-semibold text-ink-2">{prefix}</span>
      {input}
    </div>
  );
});

export function TextArea({ className, invalid, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea aria-invalid={invalid || undefined} className={cx(inputBase, 'min-h-24 py-3', invalid ? 'border-red-700' : 'border-line-strong', className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(inputBase, 'h-11 border-line-strong pr-8', className)} {...rest}>
      {children}
    </select>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <span id={`${id}-l`} className="text-sm font-semibold">
          {label}
        </span>
        {description && <p className="text-[13px] text-ink-3">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx('relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50', checked ? 'bg-brand-700' : 'bg-ink-3/40')}
      >
        <span className={cx('inline-block size-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-6' : 'translate-x-1')} />
        <span className="sr-only">{checked ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}

/** Large single-field OTP entry; numeric keypad on mobile. */
export const OtpInput = forwardRef<HTMLInputElement, { id: string; value: string; onChange: (v: string) => void; length: number; invalid?: boolean; autoFocus?: boolean; onComplete?: (v: string) => void }>(
  function OtpInput({ id, value, onChange, length, invalid, autoFocus, onComplete }, ref) {
    return (
      <input
        ref={ref}
        id={id}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={length}
        autoFocus={autoFocus}
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={`${id}-${invalid ? 'error' : 'hint'}`}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, length);
          onChange(v);
          if (v.length === length) onComplete?.(v);
        }}
        placeholder={'•'.repeat(length)}
        className={cx(
          inputBase,
          'h-14 text-center text-2xl font-bold tracking-[0.5em] tabular',
          invalid ? 'border-red-700' : 'border-line-strong',
        )}
      />
    );
  },
);

export function Segmented<T extends string>({ value, onChange, options, label, size = 'md' }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; count?: number }[]; label: string; size?: 'sm' | 'md' }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-xl border border-line bg-canvas-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          type="button"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'inline-flex items-center gap-1.5 rounded-lg font-semibold transition-colors',
            size === 'sm' ? 'h-8 px-2.5 text-[13px]' : 'h-9 px-3 text-sm',
            value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-ink-2 hover:text-ink',
          )}
        >
          {o.label}
          {o.count !== undefined && o.count > 0 && <span className="rounded-full bg-ink/10 px-1.5 text-[11px] tabular">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Stars({ value, onChange, size = 'md' }: { value: number; onChange?: (v: number) => void; size?: 'sm' | 'md' | 'lg' }) {
  const cls = size === 'lg' ? 'size-9' : size === 'md' ? 'size-5' : 'size-3.5';
  if (!onChange)
    return (
      <span className="inline-flex" aria-label={`${value} out of 5 stars`} role="img">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} className={cx(cls, i <= Math.round(value) ? 'fill-amber-300 text-amber-800' : 'text-line-strong')} aria-hidden />
        ))}
      </span>
    );
  return (
    <div role="radiogroup" aria-label="Rating" className="flex gap-1">
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} star${i > 1 ? 's' : ''}`} onClick={() => onChange(i)} className="rounded-lg p-1">
          <Star className={cx(cls, i <= value ? 'fill-amber-300 text-amber-800' : 'text-line-strong')} aria-hidden />
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialog: focus-trapped, Esc to close, returns focus. Bottom sheet on mobile.
// ---------------------------------------------------------------------------

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissible = true,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  dismissible?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const root = panel.current!;
    const focusables = () =>
      Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')).filter(
        (el) => el.offsetParent !== null,
      );
    const first = root.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0] ?? root;
    first.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        e.stopPropagation();
        onClose();
      }
      if (e.key === 'Tab') {
        const f = focusables();
        if (f.length === 0) return;
        const a = f[0]!;
        const z = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-ink/45" aria-hidden onClick={dismissible ? onClose : undefined} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cx(
          'anim-sheet relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-surface shadow-xl sm:rounded-3xl',
          size === 'sm' ? 'sm:max-w-sm' : size === 'md' ? 'sm:max-w-md' : 'sm:max-w-2xl',
        )}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-bold tracking-tight">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-sm text-ink-2">
                {description}
              </p>
            )}
          </div>
          {dismissible && <IconButton label="Close" icon={X} onClick={onClose} className="-mt-1 -mr-2" />}
        </div>
        {children && <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">{children}</div>}
        {footer && <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'primary',
  children,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  children?: ReactNode;
  loading?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Key-value & money rows
// ---------------------------------------------------------------------------

export function Row({ label, value, strong, muted, className }: { label: ReactNode; value: ReactNode; strong?: boolean; muted?: boolean; className?: string }) {
  return (
    <div className={cx('flex items-baseline justify-between gap-4 py-1.5', strong && 'font-bold', muted && 'text-ink-3', className)}>
      <dt className={cx('min-w-0', !strong && !muted && 'text-ink-2')}>{label}</dt>
      <dd className="shrink-0 text-right tabular">{value}</dd>
    </div>
  );
}

export function Avatar({ name, size = 'md', tone = 'brand' }: { name: string; size?: 'sm' | 'md' | 'lg'; tone?: 'brand' | 'neutral' }) {
  const s = size === 'lg' ? 'size-14 text-lg' : size === 'md' ? 'size-11 text-sm' : 'size-8 text-xs';
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
  return (
    <span aria-hidden className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-bold', s, tone === 'brand' ? 'bg-brand-100 text-brand-800' : 'bg-canvas-2 text-ink-2')}>
      {initials}
    </span>
  );
}
