import { useId, useRef, useState, type ReactNode, type UIEvent } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Collapse on deliberate browsing, never on hover or background list updates. */
export function IssueBrowsePanel({
  search, controls, activeCount, children,
}: { search: ReactNode; controls: ReactNode; activeCount: number; children: ReactNode }) {
  const { lang } = useI18n();
  const id = useId();
  const [collapsed, setCollapsed] = useState(false);
  const controlsRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const browsing = useRef({ top: 0, travel: 0, intentAt: 0, lockedUntil: 0, touchY: 0 });
  const ar = lang === 'ar';
  const label = collapsed ? (ar ? 'إظهار عوامل التصفية' : 'Show filters') : (ar ? 'إخفاء عوامل التصفية' : 'Hide filters');

  const change = (next: boolean) => {
    // Ignore scroll events caused by the animated viewport resize.
    browsing.current.lockedUntil = Date.now() + 280;
    browsing.current.travel = 0;
    setCollapsed(next);
  };
  const intent = (direction = 0) => {
    browsing.current.intentAt = Date.now();
    if (collapsed && direction < 0 && (listRef.current?.scrollTop ?? 0) <= 8 && Date.now() > browsing.current.lockedUntil) change(false);
  };
  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const state = browsing.current;
    const top = event.currentTarget.scrollTop;
    const delta = top - state.top;
    state.top = top;
    const now = Date.now();
    if (now < state.lockedUntil || now - state.intentAt > 350 || !delta) return;
    // Never take a focused filter away from someone using the keyboard.
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused.matches(':focus-visible') && controlsRef.current?.contains(focused)) return;
    state.travel = Math.sign(delta) === Math.sign(state.travel) ? state.travel + delta : delta;
    if (!collapsed && top >= 64 && state.travel >= 64) change(true);
    else if (collapsed && (top <= 8 || state.travel <= -96)) change(false);
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 px-4 pt-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{search}</div>
          <button
            type="button" data-testid="button-toggle-filters" aria-label={label} title={label}
            aria-expanded={!collapsed} aria-controls={id} onClick={() => change(!collapsed)}
            className={cn('flex h-12 shrink-0 items-center gap-1.5 rounded-2xl px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', collapsed ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-accent')}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            <span>{ar ? 'التصفية' : 'Filters'}</span>
            {activeCount > 0 && <span className="flex size-4 items-center justify-center rounded-full bg-card text-[10px] text-card-foreground">{activeCount}</span>}
          </button>
        </div>
        <div
          id={id} ref={controlsRef} inert={collapsed} aria-hidden={collapsed}
          className="grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none"
          style={{ gridTemplateRows: collapsed ? '0fr' : '1fr', opacity: collapsed ? 0 : 1 }}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="space-y-3 pt-3">{controls}</div>
          </div>
        </div>
      </div>
      <div
        ref={listRef} data-testid="issue-list" tabIndex={0} role="region" aria-label={ar ? 'قائمة البلاغات' : 'Issues'}
        onScroll={onScroll} onWheelCapture={(event) => intent(event.deltaY)}
        onPointerDownCapture={() => intent()} onPointerMoveCapture={(event) => { if (event.buttons) intent(); }}
        onTouchStartCapture={(event) => { browsing.current.touchY = event.touches[0]?.clientY ?? 0; intent(); }}
        onTouchMoveCapture={(event) => {
          const y = event.touches[0]?.clientY ?? browsing.current.touchY;
          intent(browsing.current.touchY - y);
          browsing.current.touchY = y;
        }}
        onKeyDownCapture={(event) => {
          if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) {
            intent(['ArrowUp', 'PageUp', 'Home'].includes(event.key) ? -1 : 1);
          }
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {children}
      </div>
    </div>
  );
}
