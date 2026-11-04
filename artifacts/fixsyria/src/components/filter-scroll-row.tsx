import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

export function FilterScrollRow({ label, children }: { label: string; children: ReactNode }) {
  const { lang } = useI18n();
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState({ left: false, right: false });
  const rtl = lang === 'ar';

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const update = () => {
      const max = element.scrollWidth - element.clientWidth;
      setAvailable({
        left: rtl ? element.scrollLeft > -max + 1 : element.scrollLeft > 1,
        right: rtl ? element.scrollLeft < -1 : element.scrollLeft < max - 1,
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (content.current) observer.observe(content.current);
    element.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', update);
    };
  }, [rtl]);

  const scroll = (direction: number) => {
    const element = viewport.current;
    if (!element) return;
    element.scrollBy({
      left: direction * Math.max(120, element.clientWidth * 0.75),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  };
  const leftLabel = rtl ? `تمرير ${label} إلى اليسار` : `Scroll ${label} left`;
  const rightLabel = rtl ? `تمرير ${label} إلى اليمين` : `Scroll ${label} right`;
  const buttonClass = 'absolute top-0 z-10 flex size-8 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:invisible';

  return (
    <div dir="ltr" className="relative min-w-0">
      <button type="button" aria-label={leftLabel} title={leftLabel} disabled={!available.left} onClick={() => scroll(-1)} className={`${buttonClass} left-0`}>
        <ChevronLeft className="size-4" aria-hidden="true" />
      </button>
      <div ref={viewport} dir={rtl ? 'rtl' : 'ltr'} role="group" aria-label={label} className="no-scrollbar min-w-0 w-full overflow-x-auto">
        <div ref={content} className="flex w-max min-w-full gap-1.5">{children}</div>
      </div>
      <button type="button" aria-label={rightLabel} title={rightLabel} disabled={!available.right} onClick={() => scroll(1)} className={`${buttonClass} right-0`}>
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
