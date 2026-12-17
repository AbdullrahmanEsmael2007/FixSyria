import type { Report, ReportStatus } from '@workspace/api-client-react';
import { useState } from 'react';
import { useAuth } from '@/hooks/use-demo-auth';
import { ArrowBigUp, ImageOff, LockKeyhole, MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { STATUS_COLOR, ago, catIcon, fmtDistance, num, rLoc, rTitle } from '@/lib/domain';
import { landmarkPhoto } from './landmark-photo-credit';

export function StatusPill({ status, className }: { status: ReportStatus; className?: string }) {
  const { t } = useI18n();
  return (
    <span
      data-testid={`status-${status}`}
      className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide', className)}
      style={{ background: `color-mix(in srgb, ${STATUS_COLOR[status]} 14%, transparent)`, color: `color-mix(in srgb, ${STATUS_COLOR[status]} 80%, hsl(var(--foreground)))` }}
    >
      <span className="size-1.5 rounded-full" style={{ background: STATUS_COLOR[status] }} />
      {t(`st_${status}` as const)}
    </span>
  );
}

export function Photo({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  const { t, lang } = useI18n();
  const [failed, setFailed] = useState(false);
  if (!src || failed)
    return (
      <div className={cn('flex flex-col items-center justify-center gap-1 bg-muted text-muted-foreground', className)}>
        <ImageOff className="size-4" />
        <span className="text-[10px]">{t('noPhoto')}</span>
      </div>
    );
  const seed = src.startsWith('/images/');
  const landmark = landmarkPhoto(src);
  const url = seed ? `${import.meta.env.BASE_URL.replace(/\/$/, '')}${src}` : src;
  if (!seed) return (
    <div className={cn('relative overflow-hidden', className)}>
      <img src={url} alt={alt} loading="lazy" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover bg-muted" />
      {landmark && <span title={`${landmark.place} · AI-generated demo image, not incident evidence`} className="absolute bottom-1 end-1 rounded bg-black/70 px-1 font-mono text-[8px] uppercase tracking-wider text-white">{lang==='ar'?'تجريبي AI':'AI demo'}</span>}
    </div>
  );
  return (
    <div className={cn('relative overflow-hidden', className)}>
      <img src={url} alt={alt} loading="lazy" onError={() => setFailed(true)} className="size-full object-cover bg-muted" />
      <span title={landmark ? `${landmark.place} · AI-generated demo image, not incident evidence` : "Illustrative sample photo, not incident evidence"} className="absolute bottom-1 end-1 rounded bg-black/70 px-1 font-mono text-[8px] uppercase tracking-wider text-white">
        {landmark ? landmark.kind==='ai' ? lang==='ar'?'تجريبي AI':'AI demo' : lang==='ar'?'مرجع للمكان':'Place reference' : lang==='ar'?'نموذج':'Sample'}
      </span>
    </div>
  );
}

export function UpvoteButton({ r, onVote, pending, size = 'md' }: { r: Report; onVote: () => void; pending?: boolean; size?: 'md' | 'lg' }) {
  const { t, lang } = useI18n();
  return (
    <button
      data-testid={`button-upvote-${r.id}`}
      disabled={r.voted || pending}
      onClick={(e) => { e.stopPropagation(); onVote(); }}
      aria-label={r.voted ? t('upvoted') : t('upvote')}
      className={cn(
        'group flex shrink-0 items-center justify-center gap-1 rounded-full font-mono font-semibold transition active:scale-95',
        size === 'lg' ? 'h-12 px-5 text-base' : 'h-9 px-3 text-sm',
        r.voted ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-foreground hover:text-background',
        pending && 'opacity-60',
      )}
    >
      <ArrowBigUp className={cn('size-4 transition-transform', !r.voted && 'group-hover:-translate-y-0.5', r.voted && 'fill-current')} />
      {num(r.upvotes, lang)}
      {size === 'lg' && <span className="ms-1 font-sans text-sm font-medium">{r.voted ? t('upvoted') : t('upvote')}</span>}
    </button>
  );
}

export function ReportRow({ r, active, onClick, onVote, pending }: { r: Report; active?: boolean; onClick: () => void; onVote: () => void; pending?: boolean }) {
  const { t, lang } = useI18n();
  const Icon = catIcon(r.category);
  const d = fmtDistance(r.distance);
  return (
    <div
      role="button"
      tabIndex={0}
      data-testid={`card-report-${r.id}`}
      onClick={onClick}
      onKeyDown={(e) => e.key === 'Enter' && onClick()}
      className={cn(
        'group relative flex cursor-pointer gap-3 rounded-2xl p-2.5 transition-colors',
        active ? 'bg-secondary' : 'hover:bg-secondary/60',
      )}
    >
      <div className="relative size-[72px] shrink-0 overflow-hidden rounded-xl">
        <Photo src={r.photos[0]} alt={rTitle(r, lang)} className="size-full transition-transform duration-500 group-hover:scale-105" />
        <span className="absolute bottom-1 start-1 flex size-6 items-center justify-center rounded-lg bg-foreground/85 text-background backdrop-blur">
          <Icon className="size-3.5" />
        </span>
      </div>
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-center gap-1.5">
          <StatusPill status={r.status} className="px-2 py-0.5 text-[10px]" />
          {r.urgent && r.status !== 'resolved' && (
            <span className="rounded-full bg-[hsl(var(--st-open))] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">{t('urgent')}</span>
          )}
        </div>
        <h3 className="mt-1.5 line-clamp-2 text-[14px] font-semibold leading-snug">{rTitle(r, lang)}</h3>
        <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted-foreground">
          <MapPin className="size-3 shrink-0" />
          <span className="truncate">{rLoc(r, lang)}</span>
          <span className="opacity-50">·</span>
          <span className="shrink-0">{d ?? ago(r.createdAt, lang)}</span>
        </p>
      </div>
      <div className="self-center">
        <UpvoteButton r={r} onVote={onVote} pending={pending} />
      </div>
    </div>
  );
}

export function RowSkeleton() {
  return (
    <div className="flex gap-3 p-2.5">
      <div className="size-[72px] animate-pulse rounded-xl bg-muted" />
      <div className="flex-1 space-y-2 py-1">
        <div className="h-3 w-20 animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-full animate-pulse rounded bg-muted" />
        <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
      </div>
    </div>
  );
}

export function SignInCard({ onBeforeLogin, compact }: { onBeforeLogin?: () => void; compact?: boolean }) {
  const { t } = useI18n();
  const { login } = useAuth();
  return (
    <div data-testid="card-signin" className={cn('rounded-2xl bg-foreground text-background', compact ? 'p-4' : 'p-5')}>
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background/10">
          <LockKeyhole className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{t('signInTitle')}</p>
          <p className="mt-1 text-sm leading-relaxed text-background/70">{t('signInBody')}</p>
          <button
            data-testid="button-signin"
            onClick={() => { onBeforeLogin?.(); login(); }}
            className="mt-3 h-10 rounded-full bg-background px-5 text-sm font-semibold text-foreground transition active:scale-95"
          >
            {t('signIn')}
          </button>
        </div>
      </div>
    </div>
  );
}
