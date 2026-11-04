import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { num } from '@/lib/domain';
import { cn } from '@/lib/utils';
import { Photo } from './bits';
import { LandmarkPhotoNote } from './landmark-photo-credit';

export function ReportPhotoGallery({ photos, title, onClose }: {
  photos: string[]; title: string; onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const [index, setIndex] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const thumbnails = useRef<HTMLDivElement>(null);
  const current = useRef(0);
  const multiple = photos.length > 1;
  const behavior = (): ScrollBehavior => window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const go = (next: number) => {
    const element = viewport.current;
    if (!element) return;
    const target = Math.max(0, Math.min(photos.length - 1, next));
    element.scrollTo({ left: target * element.clientWidth, behavior: behavior() });
  };

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const select = () => {
      if (!element.clientWidth) return;
      current.current = Math.max(0, Math.min(photos.length - 1, Math.round(element.scrollLeft / element.clientWidth)));
      setIndex(current.current);
    };
    const resize = () => {
      current.current = Math.max(0, Math.min(current.current, photos.length - 1));
      element.scrollTo({ left: current.current * element.clientWidth, behavior: 'auto' });
      setIndex(current.current);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    element.addEventListener('scroll', select, { passive: true });
    return () => { observer.disconnect(); element.removeEventListener('scroll', select); };
  }, [photos.length]);

  useEffect(() => {
    const strip = thumbnails.current;
    const thumb = strip?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (strip && thumb) strip.scrollTo({
      left: thumb.offsetLeft - (strip.clientWidth - thumb.clientWidth) / 2,
      behavior: behavior(),
    });
  }, [index, photos.length]);

  const previous = lang === 'ar' ? 'الصورة السابقة' : 'Previous image';
  const next = lang === 'ar' ? 'الصورة التالية' : 'Next image';
  const imageLabel = (i: number) => `${lang === 'ar' ? 'الصورة' : 'Image'} ${num(i + 1, lang)} ${t('of')} ${num(photos.length, lang)}`;
  const arrowClass = 'absolute top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-background/95 text-foreground shadow-md backdrop-blur transition hover:bg-background active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:invisible';

  return (
    <div
      role="region" aria-roledescription={multiple ? 'carousel' : undefined} aria-label={t('photos')}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (!multiple || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        go(event.key === 'Home' ? 0 : event.key === 'End' ? photos.length - 1 : index + (event.key === 'ArrowRight' ? 1 : -1));
      }}
    >
      <div className="relative bg-muted">
        <div ref={viewport} dir="ltr" tabIndex={multiple ? 0 : undefined} data-testid="report-photo-gallery"
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          {photos.length ? photos.map((src, i) => (
            <div key={`${src}-${i}`} role="group" aria-label={imageLabel(i)} className="min-w-0 shrink-0 basis-full snap-center">
              <Photo src={src} alt={`${title} — ${imageLabel(i)}`} className="aspect-[16/10] w-full" />
            </div>
          )) : <Photo alt={title} className="aspect-[16/10] w-full shrink-0" />}
        </div>
        <button data-testid="button-close-detail" onClick={onClose} aria-label={t('close')} className="absolute end-3 top-3 z-20 flex size-9 items-center justify-center rounded-full bg-background/90 backdrop-blur transition active:scale-90">
          <X className="size-4" />
        </button>
        {multiple && <>
          <button type="button" data-testid="button-photo-previous" aria-label={previous} title={previous} disabled={index === 0} onClick={() => go(index - 1)} className={`${arrowClass} left-3`}><ChevronLeft className="size-5" /></button>
          <button type="button" data-testid="button-photo-next" aria-label={next} title={next} disabled={index >= photos.length - 1} onClick={() => go(index + 1)} className={`${arrowClass} right-3`}><ChevronRight className="size-5" /></button>
          <span dir="ltr" aria-live="polite" aria-atomic="true" aria-label={imageLabel(index)} className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/65 px-2.5 py-1 font-mono text-xs text-white backdrop-blur">{num(index + 1, lang)} / {num(photos.length, lang)}</span>
        </>}
      </div>
      {multiple && (
        <div ref={thumbnails} dir="ltr" aria-label={lang === 'ar' ? 'اختيار صورة' : 'Choose image'} className="no-scrollbar relative flex gap-2 overflow-x-auto overscroll-x-contain px-4 py-3">
          {photos.map((src, i) => (
            <button key={`${src}-${i}`} type="button" aria-label={imageLabel(i)} aria-current={i === index} onClick={() => go(i)}
              className={cn('h-12 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', i === index ? 'border-foreground' : 'border-transparent opacity-60 hover:opacity-100')}>
              <Photo src={src} alt="" className="size-full" />
            </button>
          ))}
        </div>
      )}
      <div className="px-5 pt-3 empty:hidden"><LandmarkPhotoNote src={photos[index]} /></div>
    </div>
  );
}
