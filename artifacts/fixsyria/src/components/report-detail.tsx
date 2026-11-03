import { useState } from 'react';
import { motion } from 'framer-motion';
import { useGetReport, getGetReportQueryKey } from '@workspace/api-client-react';
import { Clock, GitMerge, Link2, MapPin, Navigation, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useI18n } from '@/lib/i18n';
import { ago, catIcon, fmtDistance, rDesc, rLoc, rTitle, STATUSES, STATUS_COLOR } from '@/lib/domain';
import { POLL, useVote } from '@/hooks/use-fixsyria';
import { Photo, StatusPill, UpvoteButton } from './bits';
import { cn } from '@/lib/utils';
import { MergedHistory, SupportBreakdown } from './report-merging';
import { LandmarkPhotoNote } from './landmark-photo-credit';

export function StatusTrack({ status }: { status: (typeof STATUSES)[number] }) {
  const { t } = useI18n();
  const idx = STATUSES.indexOf(status);
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {STATUSES.map((s, i) => (
        <div key={s}>
          <div className="h-1 rounded-full bg-muted">
            <motion.div
              className="h-full rounded-full"
              style={{ background: STATUS_COLOR[status], transformOrigin: 'left' }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: i <= idx ? 1 : 0 }}
              transition={{ delay: i * 0.08, duration: 0.4 }}
            />
          </div>
          <p className={cn('mt-1.5 text-[10px] font-medium leading-tight', i <= idx ? 'text-foreground' : 'text-muted-foreground')}>{t(`st_${s}` as const)}</p>
        </div>
      ))}
    </div>
  );
}

export function BeforeAfter({ before, after }: { before?: string; after?: string }) {
  const { t } = useI18n();
  return (
    <div className="space-y-2">
    <div className="grid grid-cols-2 gap-1.5 overflow-hidden rounded-2xl">
      {[{ src: before, l: t('before'), c: 'var(--st-open)' }, { src: after, l: t('after'), c: 'var(--st-done)' }].map((x) => (
        <div key={x.l} className="relative aspect-[4/3]">
          <Photo src={x.src} alt={x.l} className="size-full" />
          <span className="absolute start-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white" style={{ background: `hsl(${x.c})` }}>{x.l}</span>
        </div>
      ))}
    </div>
    <LandmarkPhotoNote src={before} />
    <LandmarkPhotoNote src={after} />
    </div>
  );
}

export function ReportDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const { t, lang } = useI18n();
  const { toast } = useToast();
  const { vote, pending } = useVote();
  const [photoIdx, setPhotoIdx] = useState(0);
  const { data: r, isLoading, isError, refetch } = useGetReport(id, { query: { queryKey: getGetReportQueryKey(id), refetchInterval: POLL } });

  if (isLoading)
    return (
      <div className="space-y-3 p-4">
        <div className="aspect-[16/10] animate-pulse rounded-2xl bg-muted" />
        <div className="h-4 w-24 animate-pulse rounded bg-muted" />
        <div className="h-6 w-4/5 animate-pulse rounded bg-muted" />
        <div className="h-3 w-full animate-pulse rounded bg-muted" />
      </div>
    );
  if (isError || !r)
    return (
      <div className="p-6 text-center">
        <p className="font-semibold">{t('reportNotFound')}</p>
        <div className="mt-3 flex justify-center gap-2">
          <button data-testid="button-retry-detail" onClick={() => refetch()} className="h-9 rounded-full bg-foreground px-4 text-sm font-semibold text-background">{t('retry')}</button>
          <button onClick={onClose} className="h-9 rounded-full bg-secondary px-4 text-sm font-semibold">{t('close')}</button>
        </div>
      </div>
    );

  const Icon = catIcon(r.category);
  const photos = r.photos;
  const doVote = async () => {
    const res = await vote(r.id);
    toast({ title: res.msg, variant: res.ok ? 'default' : 'destructive' });
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${location.origin}${import.meta.env.BASE_URL}?report=${r.id}`); toast({ title: t('linkCopied') }); } catch { /* clipboard unavailable */ }
  };

  return (
    <div data-testid={`detail-report-${r.id}`}>
      <div className="relative">
        <Photo src={photos[photoIdx]} alt={rTitle(r, lang)} className="aspect-[16/10] w-full" />
        <button data-testid="button-close-detail" onClick={onClose} aria-label={t('close')} className="absolute end-3 top-3 flex size-9 items-center justify-center rounded-full bg-background/90 backdrop-blur transition active:scale-90">
          <X className="size-4" />
        </button>
        {photos.length > 1 && (
          <div className="absolute bottom-3 start-3 flex gap-1.5">
            {photos.map((p, i) => (
              <button key={p + i} onClick={() => setPhotoIdx(i)} className={cn('size-11 overflow-hidden rounded-lg border-2 transition', i === photoIdx ? 'border-white' : 'border-transparent opacity-70')}>
                <img src={p} alt="" className="size-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="space-y-5 p-5">
        <LandmarkPhotoNote src={photos[photoIdx]} />
        {r.redirectedFromId != null && (
          <p data-testid="banner-merged-redirect" className="flex items-start gap-2 rounded-xl bg-[hsl(var(--st-prog)/0.2)] p-3 text-sm font-semibold">
            <GitMerge className="mt-0.5 size-4 shrink-0" />{lang === 'ar' ? `تم دمج البلاغ #${r.redirectedFromId} في هذا البلاغ. أدلته محفوظة أدناه.` : `Report #${r.redirectedFromId} was merged into this one. Its evidence is kept below.`}
          </p>
        )}
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={r.status} />
            <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground"><Icon className="size-3.5" />{t(`cat_${r.category}` as const)}</span>
            {r.urgent && r.status !== 'resolved' && <span className="rounded-full bg-[hsl(var(--st-open))] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">{t('urgent')}</span>}
          </div>
          <h2 data-testid="text-report-title" className="mt-3 text-[22px] font-bold leading-tight tracking-tight">{rTitle(r, lang)}</h2>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" />{rLoc(r, lang)}, {t(r.city as 'Damascus')}
            {r.distance != null && <span className="font-mono text-xs">· {fmtDistance(r.distance)}</span>}
          </p>
        </div>
        {rDesc(r, lang) && <p className="text-[15px] leading-relaxed text-foreground/80">{rDesc(r, lang)}</p>}
        <StatusTrack status={r.status} />
        {r.repairPhotos.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('repairProof')}</p>
            <BeforeAfter before={r.photos[0]} after={r.repairPhotos[0]} />
          </div>
        )}
        {r.repairPhotos.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {r.repairPhotos.map((p, i) => <a key={p + i} href={p} target="_blank" rel="noreferrer" className="size-14 overflow-hidden rounded-lg"><img src={p} alt="" className="size-full object-cover" /></a>)}
          </div>
        )}
        <MergedHistory reports={r.mergedReports} />
        <SupportBreakdown r={r} />
        <div className="flex items-center gap-2">
          <UpvoteButton r={r} onVote={doVote} pending={pending} size="lg" />
          <a data-testid="link-directions" href={`https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=18/${r.lat}/${r.lng}`} target="_blank" rel="noreferrer" aria-label={t('directions')} className="flex size-12 items-center justify-center rounded-full bg-secondary transition active:scale-95">
            <Navigation className="size-4" />
          </a>
          <button data-testid="button-share" onClick={copy} aria-label={t('share')} className="flex size-12 items-center justify-center rounded-full bg-secondary transition active:scale-95">
            <Link2 className="size-4" />
          </button>
        </div>
        <p className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
          <Clock className="size-3" />{t('reported')} {ago(r.createdAt, lang)} · {t('updated')} {ago(r.updatedAt, lang)} · #{r.id}
        </p>
      </div>
    </div>
  );
}
