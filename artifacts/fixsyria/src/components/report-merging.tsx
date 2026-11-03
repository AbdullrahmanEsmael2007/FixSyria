import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useListReports, useMergeReport, getListReportsQueryKey, getGetReportQueryKey,
  type ListReportsParams, type MergedReport, type Report,
} from '@workspace/api-client-react';
import { AlertTriangle, Archive, ChevronDown, GitMerge, Loader2, MapPin, RotateCw, Search, X } from 'lucide-react';
import { useI18n, type TKey } from '@/lib/i18n';
import { STATUS_COLOR, num, rLoc, rTitle, type CityId } from '@/lib/domain';
import { useInvalidateReports } from '@/hooks/use-fixsyria';
import { Photo, StatusPill } from './bits';
import { cn } from '@/lib/utils';
import { LandmarkPhotoNote } from './landmark-photo-credit';

function useL() {
  const { lang } = useI18n();
  return (en: string, ar: string) => (lang === 'ar' ? ar : en);
}

const fmtDate = (iso: string, lang: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString(lang === 'ar' ? 'ar-SY' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
};

/** Support breakdown: recorded distinct browser supporters vs illustrative demo counts. */
export function SupportBreakdown({ r, className }: { r: Report; className?: string }) {
  const { lang } = useI18n();
  const L = useL();
  if (!r.demoUpvotes || r.demoUpvotes <= 0) return null;
  return (
    <div data-testid={`support-breakdown-${r.id}`} className={cn('grid grid-cols-2 gap-2 text-xs', className)}>
      <div className="rounded-xl bg-secondary p-2.5">
        <p className="font-mono text-lg font-bold" data-testid="text-recorded-upvotes">{num(r.recordedUpvotes ?? 0, lang)}</p>
        <p className="text-muted-foreground">{L('Recorded supporters (distinct browsers)', 'داعمون مسجّلون (متصفحات مميّزة)')}</p>
      </div>
      <div className="rounded-xl border border-dashed p-2.5">
        <p className="font-mono text-lg font-bold" data-testid="text-demo-upvotes">{num(r.demoUpvotes, lang)}</p>
        <p className="text-muted-foreground">{L('Illustrative demo support, not deduplicated', 'دعم توضيحي تجريبي، غير مُزال التكرار')}</p>
      </div>
    </div>
  );
}

function Thumbs({ photos, label, tone }: { photos: string[]; label: string; tone: string }) {
  if (!photos.length) return null;
  return (
    <div>
      <p className="mb-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: `hsl(${tone})` }}>{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {photos.map((p, i) => (
          <a key={p + i} href={p} target="_blank" rel="noreferrer" className="block size-16 overflow-hidden rounded-lg bg-muted">
            <Photo src={p} alt={label} className="size-full" />
          </a>
        ))}
      </div>
      {photos.map(p=><LandmarkPhotoNote key={p} src={p} />)}
    </div>
  );
}

/** Provenance for reports merged into this one. Keeps every original field reachable. */
export function MergedHistory({ reports }: { reports?: MergedReport[] }) {
  const { lang, t } = useI18n();
  const L = useL();
  const [open, setOpen] = useState<number | null>(null);
  if (!reports?.length) return null;
  return (
    <div data-testid="section-merged-history" className="rounded-2xl border p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <Archive className="size-3.5" />{L('Combined evidence', 'أدلة مدمجة')} · <span className="font-mono">{num(reports.length, lang)}</span>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{L('Original reports were archived, not deleted. Their photos and repair proof are kept here.', 'تمت أرشفة البلاغات الأصلية ولم تُحذف. صورها وإثباتات إصلاحها محفوظة هنا.')}</p>
      <div className="mt-2 space-y-1.5">
        {reports.map((m) => {
          const isOpen = open === m.id;
          const title = lang === 'ar' && m.titleAr ? m.titleAr : m.title;
          const desc = lang === 'ar' && m.descriptionAr ? m.descriptionAr : m.description;
          const loc = lang === 'ar' && m.locationAr ? m.locationAr : m.location;
          const color = (STATUS_COLOR as Record<string, string>)[m.status] ?? 'hsl(var(--muted-foreground))';
          return (
            <div key={m.id} data-testid={`merged-report-${m.id}`} className="rounded-xl bg-secondary/70">
              <button data-testid={`button-toggle-merged-${m.id}`} onClick={() => setOpen(isOpen ? null : m.id)} aria-expanded={isOpen} className="flex w-full min-w-0 items-center gap-2 p-2.5 text-start">
                <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</span>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">#{m.id}</span>
                <ChevronDown className={cn('size-4 shrink-0 transition', isOpen && 'rotate-180')} />
              </button>
              {isOpen && (
                <div className="space-y-2.5 px-2.5 pb-3 text-xs">
                  {desc && <p className="whitespace-pre-wrap break-words text-sm text-foreground/80">{desc}</p>}
                  {(m.city || m.category) && <p className="text-muted-foreground">{m.city ? t(m.city as CityId) : ''} · {m.category ? t(`cat_${m.category}` as TKey) : ''}</p>}
                  <p className="flex items-start gap-1 break-words text-muted-foreground"><MapPin className="mt-0.5 size-3 shrink-0" />{loc} · <span dir="ltr" className="font-mono">{m.lat.toFixed(5)}, {m.lng.toFixed(5)}</span></p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {L('Status when merged', 'الحالة عند الدمج')}: {m.status} · {L('Reported', 'أُبلغ')} {fmtDate(m.createdAt, lang)} · {L('Merged', 'دُمج')} {fmtDate(m.mergedAt, lang)}
                  </p>
                  <Thumbs photos={m.photos} label={L('Original photos', 'الصور الأصلية')} tone="var(--st-open)" />
                  <Thumbs photos={m.repairPhotos} label={L('Repair proof', 'إثبات الإصلاح')} tone="var(--st-done)" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MiniReport({ r, label }: { r: Report; label: string }) {
  const { t, lang } = useI18n();
  return (
    <div className="min-w-0 overflow-hidden rounded-xl bg-card">
      <div className="relative">
        <Photo src={r.photos[0]} alt="" className="aspect-[4/3] w-full" />
        <span className="absolute start-1.5 top-1.5 rounded-full bg-foreground/85 px-2 py-0.5 text-[10px] font-bold uppercase text-background">{label}</span>
      </div>
      <div className="p-2">
        <p className="line-clamp-2 break-words text-xs font-semibold">{rTitle(r, lang)}</p>
        <p className="truncate text-[11px] text-muted-foreground">{rLoc(r, lang)}, {t(r.city as CityId)}</p>
        <p className="mt-1 font-mono text-[10px] text-muted-foreground">#{r.id} · {num(r.photos.length, lang)} / {num(r.repairPhotos.length, lang)}</p>
      </div>
    </div>
  );
}

export function MergeControl({ source, blocked, onPendingChange, onMerged }: {
  source: Report; blocked: boolean; onPendingChange: (p: boolean) => void; onMerged: (target: Report) => void;
}) {
  const { t, lang } = useI18n();
  const L = useL();
  const qc = useQueryClient();
  const invalidate = useInvalidateReports();
  const merge = useMergeReport();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [allCities, setAllCities] = useState(false);
  const [targetId, setTargetId] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);

  const params: ListReportsParams = useMemo(() => (allCities ? { sort: 'priority' } : { sort: 'priority', city: source.city }), [allCities, source.city]);
  const list = useListReports(params, { query: { queryKey: getListReportsQueryKey(params), enabled: open } });
  const candidates = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list.data ?? []).filter((r) => r.id !== source.id && (!s || [r.title, r.titleAr, r.location, r.locationAr, String(r.id)].some((x) => x?.toLowerCase().includes(s))));
  }, [list.data, q, source.id]);
  const target = (list.data ?? []).find((r) => r.id === targetId && r.id !== source.id) ?? null;

  const reset = () => { setOpen(false); setTargetId(null); setConfirming(false); setErr(null); setConflict(false); setQ(''); };

  const go = async () => {
    if (!target) return;
    setErr(null); setConflict(false);
    onPendingChange(true);
    try {
      const canonical = await merge.mutateAsync({ id: source.id, data: { targetId: target.id, targetUpdatedAt: target.updatedAt, sourceUpdatedAt: source.updatedAt } });
      qc.setQueryData(getGetReportQueryKey(target.id), canonical);
      qc.invalidateQueries({ queryKey: getGetReportQueryKey(source.id) });
      invalidate(target.id);
      onPendingChange(false);
      onMerged(canonical);
    } catch (e) {
      onPendingChange(false);
      const status = (e as { status?: number }).status;
      if (status === 409) {
        setConflict(true);
        setConfirming(false);
        await Promise.all([list.refetch(), qc.invalidateQueries({ queryKey: getListReportsQueryKey() }), qc.invalidateQueries({ queryKey: getGetReportQueryKey(source.id) })]);
      } else {
        setErr((e as Error).message || L('Merge failed', 'فشل الدمج'));
      }
    }
  };

  if (!open)
    return (
      <div>
        <button data-testid="button-open-merge" disabled={blocked} onClick={() => setOpen(true)} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border text-sm font-semibold disabled:opacity-40">
          <GitMerge className="size-4" />{L('Merge into another report', 'دمج في بلاغ آخر')}
        </button>
        {blocked && <p className="mt-1 text-center text-[11px] text-muted-foreground">{L('Finish saving repair proof before merging.', 'أكمل حفظ إثبات الإصلاح قبل الدمج.')}</p>}
      </div>
    );

  const pending = merge.isPending;
  return (
    <div data-testid="section-merge" className="rounded-2xl border p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold"><GitMerge className="size-4" />{L('Merge duplicate', 'دمج بلاغ مكرر')}</p>
        <button data-testid="button-cancel-merge-x" disabled={pending} onClick={reset} aria-label={L('Cancel', 'إلغاء')} className="flex size-8 items-center justify-center rounded-full bg-secondary disabled:opacity-40"><X className="size-4" /></button>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{L('This report joins the one you pick. The picked report keeps its status.', 'ينضم هذا البلاغ إلى البلاغ الذي تختاره. يحتفظ البلاغ المختار بحالته.')}</p>

      {conflict && (
        <p data-testid="text-merge-conflict" className="mt-3 flex items-start gap-2 rounded-xl bg-[hsl(var(--st-prog)/0.2)] p-2.5 text-xs font-semibold">
          <RotateCw className="mt-0.5 size-3.5 shrink-0" />{L('One of these reports changed meanwhile. Data was refreshed; review and confirm again.', 'تغيّر أحد البلاغين في الأثناء. تم تحديث البيانات؛ راجع وأكّد مجدداً.')}
        </p>
      )}

      {!confirming && (
        <>
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-secondary px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input data-testid="input-merge-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Search title or location', 'ابحث بالعنوان أو الموقع')} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </div>
          <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
            <input data-testid="checkbox-merge-all-cities" type="checkbox" checked={allCities} onChange={(e) => setAllCities(e.target.checked)} />
            {L(`Search all cities (suggested: ${source.city})`, `البحث في كل المدن (المقترح: ${t(source.city as CityId)})`)}
          </label>
          <div className="mt-2 max-h-56 space-y-1 overflow-y-auto">
            {list.isLoading ? [0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-secondary" />)
              : list.isError ? (
                <button data-testid="button-retry-candidates" onClick={() => list.refetch()} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-secondary text-xs font-semibold"><RotateCw className="size-3.5" />{t('retry')}</button>
              ) : candidates.length === 0 ? (
                <p className="rounded-xl border-2 border-dashed p-4 text-center text-xs text-muted-foreground">{L('No other active reports match.', 'لا توجد بلاغات نشطة أخرى مطابقة.')}</p>
              ) : candidates.map((c) => (
                <button key={c.id} data-testid={`button-merge-candidate-${c.id}`} onClick={() => setTargetId(c.id)}
                  className={cn('flex w-full min-w-0 items-center gap-2 rounded-xl p-1.5 text-start transition', targetId === c.id ? 'bg-foreground text-background' : 'hover:bg-secondary')}>
                  <Photo src={c.photos[0]} alt="" className="size-10 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{rTitle(c, lang)}</span>
                    <span className="block truncate text-[11px] opacity-70">{rLoc(c, lang)} · #{c.id}</span>
                  </span>
                  <span className="size-2 shrink-0 rounded-full" style={{ background: STATUS_COLOR[c.status] }} />
                </button>
              ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button data-testid="button-cancel-merge" onClick={reset} className="h-10 rounded-xl bg-secondary text-sm font-semibold">{L('Cancel', 'إلغاء')}</button>
            <button data-testid="button-review-merge" disabled={!target || blocked} onClick={() => { setConfirming(true); setConflict(false); }} className="h-10 rounded-xl bg-foreground text-sm font-semibold text-background disabled:opacity-40">{L('Review merge', 'مراجعة الدمج')}</button>
          </div>
        </>
      )}

      {confirming && target && (
        <div data-testid="dialog-merge-confirm" role="alertdialog" className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-secondary/70 p-2">
            <MiniReport r={source} label={L('Archived', 'يُؤرشف')} />
            <MiniReport r={target} label={L('Kept', 'يُحتفظ به')} />
          </div>
          <div className="flex items-center gap-2 text-xs"><span className="text-muted-foreground">{L('Kept status:', 'الحالة المحتفظ بها:')}</span><StatusPill status={target.status} /></div>
          <ul className="list-disc space-y-1 ps-4 text-xs text-muted-foreground">
            <li>{L('All photos and repair proof from both reports are retained.', 'تُحفظ جميع الصور وإثباتات الإصلاح من البلاغين.')}</li>
            <li>{L(`Report #${source.id} is archived, not deleted. Old links open #${target.id}.`, `يُؤرشف البلاغ #${source.id} ولا يُحذف. الروابط القديمة تفتح #${target.id}.`)}</li>
            <li>{L('Recorded supporters are combined by distinct browser. Illustrative demo support is shown separately and is not deduplicated.', 'يُجمع الداعمون المسجّلون حسب المتصفح المميّز. يُعرض الدعم التوضيحي التجريبي منفصلاً دون إزالة التكرار.')}</li>
          </ul>
          <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
            {[source, target].map((x) => (
              <p key={x.id} className="rounded-lg bg-secondary p-2">#{x.id}: {num(x.recordedUpvotes ?? x.upvotes, lang)} {L('recorded', 'مسجّل')}{x.demoUpvotes ? ` + ${num(x.demoUpvotes, lang)} ${L('demo', 'تجريبي')}` : ''}</p>
            ))}
          </div>
          {err && <p data-testid="text-merge-error" className="flex items-start gap-1.5 text-xs font-semibold text-[hsl(var(--st-open))]"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{err}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button data-testid="button-back-merge" disabled={pending} onClick={() => setConfirming(false)} className="h-10 rounded-xl bg-secondary text-sm font-semibold disabled:opacity-40">{L('Back', 'رجوع')}</button>
            <button data-testid="button-confirm-merge" disabled={pending || blocked} onClick={go} className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-foreground text-sm font-semibold text-background disabled:opacity-50">
              {pending ? <Loader2 className="size-4 animate-spin" /> : <GitMerge className="size-4" />}{err ? L('Retry merge', 'أعد المحاولة') : L('Confirm merge', 'تأكيد الدمج')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
