import { ArrowLeft, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cx, IconButton } from './ui';

/**
 * Mobile-first app column. Full width on phones; framed and centred on
 * tablets and desktops, with an optional demo-guide panel on wide screens.
 */
export function MobileShell({ children, guide, label }: { children: ReactNode; guide?: ReactNode; label: string }) {
  return (
    <div className="mx-auto flex max-w-[1120px] justify-center gap-8 md:px-6 md:py-6">
      <div
        aria-label={label}
        role="region"
        className="relative flex min-h-[calc(100dvh-100px)] w-full flex-col bg-canvas md:min-h-[calc(100dvh-100px)] md:max-w-[440px] md:overflow-clip md:rounded-[28px] md:border md:border-line md:shadow-[0_1px_0_rgba(0,0,0,0.02),0_12px_32px_-16px_rgba(31,35,40,0.18)]"
      >
        {children}
      </div>
      {guide && (
        <aside aria-label="Demo guide" className="sticky top-[76px] hidden w-[300px] shrink-0 self-start lg:block">
          {guide}
        </aside>
      )}
    </div>
  );
}

export function AppHeader({
  title,
  onBack,
  left,
  right,
  sub,
}: {
  title?: ReactNode;
  onBack?: () => void;
  left?: ReactNode;
  right?: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className="sticky top-0 z-30 border-b border-line bg-canvas/95 backdrop-blur md:top-[52px]">
      <div className="flex min-h-14 items-center gap-1 px-2">
        {onBack && <IconButton label="Back" icon={ArrowLeft} onClick={onBack} />}
        {left}
        {title && <h1 className={cx('min-w-0 flex-1 truncate text-[17px] font-bold tracking-tight', !onBack && !left && 'pl-2')}>{title}</h1>}
        {!title && <div className="flex-1" />}
        {right}
      </div>
      {sub}
    </div>
  );
}

export function StickyAction({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-20 mt-auto border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
      {note && <div className="mb-2">{note}</div>}
      {children}
    </div>
  );
}

export function BottomNav<T extends string>({ items, active, onSelect }: { items: { key: T; label: string; icon: LucideIcon; badge?: number }[]; active: T; onSelect: (k: T) => void }) {
  return (
    <nav aria-label="Main" className="sticky bottom-0 z-20 mt-auto border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((it) => (
          <li key={it.key}>
            <button
              type="button"
              aria-current={active === it.key ? 'page' : undefined}
              onClick={() => onSelect(it.key)}
              className={cx('relative flex h-16 w-full flex-col items-center justify-center gap-1 text-xs font-semibold', active === it.key ? 'text-brand-700' : 'text-ink-3 hover:text-ink')}
            >
              <it.icon className="size-[22px]" aria-hidden />
              {it.label}
              {!!it.badge && (
                <span className="absolute top-2 left-1/2 ml-2 min-w-5 rounded-full bg-red-700 px-1 text-[11px] leading-5 text-white tabular">
                  {it.badge}
                  <span className="sr-only"> unread</span>
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function GuideCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-2xl border border-line bg-surface p-4 text-sm">
      <h2 className="mb-2 text-xs font-bold tracking-wide text-ink-3 uppercase">{title}</h2>
      <div className="space-y-2 text-ink-2 [&_code]:rounded [&_code]:bg-canvas-2 [&_code]:px-1 [&_code]:py-px [&_code]:font-semibold [&_code]:text-ink [&_strong]:text-ink">{children}</div>
    </section>
  );
}
