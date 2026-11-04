import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, type Point } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-demo-auth';
import {
  useListReports, useUpdateReport, useDeleteReport, getReport, getListReportsQueryKey, getGetReportQueryKey,
  type ListReportsParams, type Report, type ReportStatus,
} from '@workspace/api-client-react';
import { AlertTriangle, ArrowBigUp, ArrowLeft, ArrowRight, CheckCircle2, Loader2, MapPin, RotateCw, ShieldAlert, Trash2, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useI18n } from '@/lib/i18n';
import { CITIES, STATUSES, STATUS_COLOR, ago, catIcon, num, rLoc, rTitle, type CityId } from '@/lib/domain';
import { POLL, saveIntent, takeIntent, useInvalidateReports } from '@/hooks/use-fixsyria';
import { Logo, NavControls } from '@/components/top-bar';
import { Photo, StatusPill } from '@/components/bits';
import { BeforeAfter, StatusTrack } from '@/components/report-detail';
import { PhotoPicker } from '@/components/photo-picker';
import { AdminMiniMap } from '@/components/report-map';
import { cn } from '@/lib/utils';
import { MergeControl, MergedHistory, SupportBreakdown } from '@/components/report-merging';
import { DraggableIssueCard, statusAtPoint, type IssueDrag } from '@/components/draggable-issue-card';

function useL() {
  const { lang } = useI18n();
  return (en: string, ar: string) => (lang === 'ar' ? ar : en);
}
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function proofDraft(r: Report): string[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(`fs:proof:${r.id}`) || 'null');
    if(Array.isArray(value) && value.every(p => typeof p === 'string' && (r.repairPhotos.includes(p) || /^\/api\/storage\/objects\/uploads\/[a-f0-9-]+$/.test(p)))) {
      return [...new Set([...r.repairPhotos,...value])];
    }
  } catch { /* Invalid drafts never replace the saved server photos. */ }
  return r.repairPhotos;
}

type Patch = { status?: ReportStatus; repairPhotos?: string[] };

function useReportUpdate() {
  const { t } = useI18n();
  const { toast } = useToast();
  const invalidate = useInvalidateReports();
  const qc = useQueryClient();
  const m = useUpdateReport();
  const fn = useRef(m.mutateAsync);
  fn.current = m.mutateAsync;
  const sync = (updated: Report) => {
    qc.setQueryData(getGetReportQueryKey(updated.id), updated);
    qc.setQueriesData<Report[]>({ queryKey: getListReportsQueryKey() }, old => old?.map(item => item.id === updated.id ? updated : item));
  };
  const refresh = async (id: number) => {
    const latest = await getReport(id);
    sync(latest);
    return latest;
  };
  const run = async (r: Report, data: Patch, quiet = false) => {
    try {
      const updated = await fn.current({ id: r.id, data });
      sync(updated);
      if (!quiet && data.status) toast({ title: t('statusUpdated'), description: `${rTitle(r, 'en')} → ${t(`st_${data.status}` as const)}` });
      invalidate(r.id);
      return true;
    } catch (e) {
      toast({ title: t('updateFailed'), description: (e as Error).message, variant: 'destructive' });
      return false;
    }
  };
  return { run, refresh, pending: m.isPending, vars: m.variables };
}

function Card({ r, onOpen, onMove, busy, dragDisabled, drag }: { r: Report; onOpen: () => void; onMove: (s: ReportStatus) => void; busy: boolean; dragDisabled: boolean; drag: IssueDrag }) {
  const { t, lang } = useI18n();
  const idx = STATUSES.indexOf(r.status);
  const Icon = catIcon(r.category);
  const next = STATUSES[idx + 1];
  return (
    <DraggableIssueCard id={r.id} title={rTitle(r, lang)} ar={lang === 'ar'} busy={busy} dragDisabled={dragDisabled} drag={drag} onOpen={onOpen} onKeyMove={(direction) => { const target = STATUSES[idx + direction]; if (target) onMove(target); }}>
      <div className="relative">
        <Photo src={r.photos[0]} alt="" className="aspect-[16/8] w-full" />
        <span className="absolute start-2 top-2 flex items-center gap-1 rounded-full bg-foreground/85 px-2 py-1 font-mono text-[11px] font-semibold text-background backdrop-blur"><ArrowBigUp className="size-3.5 fill-current" />{num(r.upvotes, lang)}</span>
        {r.urgent && r.status !== 'resolved' && <span className="absolute end-2 top-2 rounded-full bg-[hsl(var(--st-open))] px-2 py-0.5 text-[10px] font-bold uppercase text-white">{t('urgent')}</span>}
      </div>
      <div className="p-3">
        <p className="flex min-w-0 items-center gap-1 truncate text-[11px] text-muted-foreground"><Icon className="size-3 shrink-0" />{t(r.city as CityId)} · {ago(r.createdAt, lang)}</p>
        <p className="mt-1 line-clamp-2 break-words text-sm font-semibold leading-snug">{rTitle(r, lang)}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{rLoc(r, lang)}</p>
        <div className="mt-3 flex gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button data-testid={`button-prev-${r.id}`} disabled={idx === 0 || busy} onClick={() => onMove(STATUSES[idx - 1])} className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary disabled:opacity-30" aria-label={t('back')}><ArrowLeft className="size-3.5 rtl:rotate-180" /></button>
          {next && (
            <button data-testid={`button-next-${r.id}`} disabled={busy} onClick={() => (next === 'resolved' && r.repairPhotos.length === 0 ? onOpen() : onMove(next))} className="flex h-8 min-w-0 flex-1 items-center justify-center gap-1 truncate rounded-full bg-foreground px-2 text-[11px] font-semibold text-background">
              <span className="truncate">{t(`st_${next}` as const)}</span><ArrowRight className="size-3.5 shrink-0 rtl:rotate-180" />
            </button>
          )}
        </div>
      </div>
    </DraggableIssueCard>
  );
}

function DeleteConfirm({ r, onCancel, onDeleted }: { r: Report; onCancel: () => void; onDeleted: () => void }) {
  const { lang } = useI18n();
  const L = useL();
  const qc = useQueryClient();
  const invalidate = useInvalidateReports();
  const del = useDeleteReport();
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setErr(null);
    try {
      await del.mutateAsync({ id: r.id });
      qc.removeQueries({ queryKey: getGetReportQueryKey(r.id) });
      invalidate();
      onDeleted();
    } catch (e) {
      setErr((e as Error).message || L('Delete failed', 'فشل الحذف'));
    }
  };
  return (
    <div data-testid="dialog-delete" role="alertdialog" className="rounded-2xl border-2 border-[hsl(var(--st-open))] bg-[hsl(var(--st-open)/0.06)] p-4">
      <p className="flex items-center gap-2 font-bold text-[hsl(var(--st-open))]"><AlertTriangle className="size-4" />{L('Delete this report permanently?', 'حذف هذا البلاغ نهائياً؟')}</p>
      <p className="mt-2 break-words text-sm font-semibold">"{rTitle(r, lang)}"</p>
      <p className="mt-1 text-xs text-muted-foreground">{L('The report and all of its votes will be removed. This cannot be undone.', 'سيتم حذف البلاغ وجميع أصواته. لا يمكن التراجع عن ذلك.')}</p>
      {err && <p data-testid="text-delete-error" className="mt-2 text-xs font-semibold text-[hsl(var(--st-open))]">{err}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button data-testid="button-cancel-delete" disabled={del.isPending} onClick={onCancel} className="h-10 rounded-xl bg-secondary text-sm font-semibold disabled:opacity-40">{L('Cancel', 'إلغاء')}</button>
        <button data-testid="button-confirm-delete" disabled={del.isPending} onClick={go} className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[hsl(var(--st-open))] text-sm font-semibold text-white disabled:opacity-60">
          {del.isPending ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}{err ? L('Retry delete', 'أعد المحاولة') : L('Delete', 'حذف')}
        </button>
      </div>
    </div>
  );
}

function ManagePanel({ r, onClose }: { r: Report; onClose: () => void }) {
  const { t, lang } = useI18n();
  const L = useL();
  const { toast } = useToast();
  const { run, pending } = useReportUpdate();
  const [proof, setProof] = useState<string[]>(() => proofDraft(r));
  const proofRef = useRef(proof);
  const [dirty, setDirty] = useState(() => !same(proof,r.repairPhotos));
  const [saveErr, setSaveErr] = useState(() => !same(proof,r.repairPhotos));
  const [saving, setSaving] = useState(0);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const [uploading, setUploading] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [merging, setMerging] = useState(false);

  // Sync from server only when we have no unsaved local edits
  useEffect(() => {
    if (!dirty && !pending && !saving) {
      setProof(r.repairPhotos);
      proofRef.current = r.repairPhotos;
    }
  }, [r.repairPhotos, dirty, pending, saving]);

  const busy = pending || uploading || saving > 0 || merging;

  const saveProof = async (v: string[]) => {
    setSaveErr(false);
    setSaving(n => n + 1);
    const previous = saveQueue.current;
    let release!: () => void;
    saveQueue.current = new Promise<void>(resolve => { release = resolve; });
    await previous;
    try {
      const ok = await run(r, { repairPhotos: v }, true);
      if (ok && same(proofRef.current,v)) {
        setDirty(false);
        sessionStorage.removeItem(`fs:proof:${r.id}`);
        toast({ title: L('Repair proof saved', 'تم حفظ إثبات الإصلاح') });
      } else if(!ok) setSaveErr(true);
    } finally {
      setSaving(n => n - 1);
      release();
    }
  };
  const onProof = (v: string[]) => {
    sessionStorage.setItem(`fs:proof:${r.id}`,JSON.stringify(v));
    proofRef.current = v;
    setProof(v);
    setDirty(true);
    setConfirmDiscard(false);
    void saveProof(v);
  };
  const setStatus = async (s: ReportStatus) => {
    // status only; include proof only if local proof is unsaved and needed
    const data: Patch = dirty ? { status: s, repairPhotos: proof } : { status: s };
    const ok = await run(r, data);
    if (ok && dirty) { setDirty(false); setSaveErr(false); sessionStorage.removeItem(`fs:proof:${r.id}`); }
  };
  const hasProof = proof.length > 0;

  const tryClose = () => {
    if (busy) { toast({ title: L('Please wait — saving in progress', 'يرجى الانتظار — جارٍ الحفظ') }); return; }
    if (dirty && !confirmDiscard) { setConfirmDiscard(true); return; }
    onClose();
  };

  return (
    <motion.div className="fixed inset-0 z-[900]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-[hsl(222_22%_7%/0.45)]" onClick={tryClose} />
      <motion.aside
        data-testid={`panel-manage-${r.id}`}
        className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-[28px] bg-card md:inset-y-3 md:end-3 md:start-auto md:max-h-none md:w-[440px] md:rounded-[28px]"
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
      >
        <div className="flex items-center justify-between gap-2 p-5 pb-0">
          <StatusPill status={r.status} />
          <button data-testid="button-close-panel" onClick={tryClose} disabled={busy} aria-label={L('Close', 'إغلاق')} className="flex size-9 items-center justify-center rounded-full bg-secondary disabled:opacity-40">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <X className="size-4" />}
          </button>
        </div>
        <div className="space-y-5 p-5">
          {confirmDiscard && (
            <div data-testid="banner-discard" className="rounded-xl bg-[hsl(var(--st-prog)/0.2)] p-3 text-sm">
              <p className="font-semibold">{L('Repair proof is not saved yet.', 'إثبات الإصلاح لم يُحفظ بعد.')}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button data-testid="button-retry-save-banner" onClick={() => saveProof(proof)} className="h-9 rounded-full bg-foreground px-4 text-xs font-semibold text-background">{L('Retry save', 'أعد الحفظ')}</button>
                <button data-testid="button-discard-close" onClick={onClose} className="h-9 rounded-full bg-secondary px-4 text-xs font-semibold">{L('Close and keep draft', 'إغلاق والاحتفاظ بالمسودة')}</button>
              </div>
            </div>
          )}
          <div className="min-w-0">
            <h2 className="break-words text-xl font-bold leading-tight tracking-tight">{rTitle(r, lang)}</h2>
            <p className="mt-1 break-words text-sm text-muted-foreground">{rLoc(r, lang)}, {t(r.city as CityId)} · <span className="font-mono">{num(r.upvotes, lang)} {t('upvotes')}</span></p>
          </div>
          <div className="h-36 overflow-hidden rounded-2xl">
            <AdminMiniMap reports={[r]} selectedId={r.id} onSelect={() => {}} />
          </div>
          <SupportBreakdown r={r} />
          <StatusTrack status={r.status} />
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('setStatus')}</p>
            <div className="grid grid-cols-2 gap-1.5">
              {STATUSES.map((s) => (
                <button key={s} data-testid={`button-status-${s}`} disabled={busy || s === r.status || (s === 'resolved' && !hasProof)} onClick={() => setStatus(s)}
                  className={cn('flex h-11 min-w-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition disabled:cursor-not-allowed', s === r.status ? 'bg-foreground text-background' : 'bg-secondary hover:bg-accent disabled:opacity-40')}>
                  <span className="size-2 shrink-0 rounded-full" style={{ background: STATUS_COLOR[s] }} /><span className="truncate">{t(`st_${s}` as const)}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold">{t('repairProof')}</p>
              <span data-testid="text-proof-state" className="shrink-0 text-[11px] font-semibold text-muted-foreground">
                {uploading ? L('Uploading…', 'جارٍ الرفع…') : pending && dirty ? L('Saving…', 'جارٍ الحفظ…') : saveErr ? <span className="text-[hsl(var(--st-open))]">{L('Not saved', 'غير محفوظ')}</span> : hasProof ? L('Saved', 'محفوظ') : ''}
              </span>
            </div>
            <p className="mb-3 text-xs text-muted-foreground">{t('proofHint')}</p>
            <BeforeAfter before={r.photos[0]} after={proof[0]} />
            <div className="mt-3">
              <PhotoPicker value={proof} onChange={onProof} onUploadingChange={setUploading} max={proof.length + 5} disabled={busy} preserveExisting label={t('uploadProof')} testId="proof" onBeforeLogin={() => saveIntent({ kind: 'proof', id: r.id })} />
            </div>
            {saveErr && (
              <button data-testid="button-retry-proof" disabled={busy} onClick={() => saveProof(proof)} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-secondary text-sm font-semibold disabled:opacity-40">
                <RotateCw className="size-4" />{L('Retry saving proof', 'أعد محاولة حفظ الإثبات')}
              </button>
            )}
            {r.status !== 'resolved' && (
              <button data-testid="button-resolve" disabled={busy || !hasProof} onClick={() => setStatus('resolved')}
                className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[hsl(var(--st-done))] font-semibold text-[hsl(222_22%_7%)] transition active:scale-[.99] disabled:opacity-40">
                {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}{t('markResolved')}
              </button>
            )}
          </div>
          <MergedHistory reports={r.mergedReports} />
          <MergeControl source={r} blocked={pending || uploading || saving > 0 || dirty || saveErr} onPendingChange={setMerging}
            onMerged={(tg) => { toast({ title: L('Reports merged', 'تم دمج البلاغين'), description: `#${r.id} → #${tg.id}` }); onClose(); }} />
          {confirmDel ? (
            <DeleteConfirm r={r} onCancel={() => setConfirmDel(false)} onDeleted={() => { toast({ title: L('Report deleted', 'تم حذف البلاغ') }); onClose(); }} />
          ) : (
            <button data-testid="button-delete-report" disabled={busy} onClick={() => setConfirmDel(true)} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[hsl(var(--st-open)/0.4)] text-sm font-semibold text-[hsl(var(--st-open))] disabled:opacity-40">
              <Trash2 className="size-4" />{L('Delete report', 'حذف البلاغ')}
            </button>
          )}
        </div>
      </motion.aside>
    </motion.div>
  );
}

export default function Admin() {
  const { t, lang, adminMode } = useI18n();
  const L = useL();
  const { toast } = useToast();
  const { isAuthenticated } = useAuth();
  const [city, setCity] = useState<CityId | ''>('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [tab, setTab] = useState<ReportStatus>(STATUSES[0]);
  const [dragId, setDragId] = useState<number | null>(null);
  const [over, setOver] = useState<ReportStatus | null>(null);
  const [checkingId, setCheckingId] = useState<number | null>(null);
  const moveLock = useRef(false);
  const { run, refresh, pending, vars } = useReportUpdate();
  const params: ListReportsParams = useMemo(() => (city ? { sort: 'priority', city } : { sort: 'priority' }), [city]);
  const list = useListReports(params, { query: { queryKey: getListReportsQueryKey(params), refetchInterval: POLL, enabled: adminMode } });
  const reports = useMemo(() => [...(list.data ?? [])].sort((a, b) => b.upvotes - a.upvotes), [list.data]);
  const open = reports.find((r) => r.id === openId) ?? null;
  const dragged = reports.find((r) => r.id === dragId);
  const moveReport = async (r: Report, status: ReportStatus) => {
    if (moveLock.current || status === r.status) return;
    moveLock.current = true;
    setCheckingId(r.id);
    try {
      // Other sessions may have saved proof since the last polling cycle.
      const latest = await refresh(r.id);
      if (status === latest.status) return;
      if (status === 'resolved' && !latest.repairPhotos.length) {
        setOpenId(latest.id);
        toast({ title: L('Add repair proof before marking this fixed', 'أضف إثبات الإصلاح قبل إغلاق البلاغ') });
        return;
      }
      if (await run(latest, { status })) setTab(status);
    } catch (error) {
      toast({ title: t('updateFailed'), description: (error as Error).message, variant: 'destructive' });
    } finally { moveLock.current = false; setCheckingId(null); }
  };
  const targetAt = (point: Point) => {
    const value = statusAtPoint(point);
    return STATUSES.find(s => s === value) ?? null;
  };
  const dragFor = (r: Report): IssueDrag => ({
    start: () => { setDragId(r.id); setOver(r.status); },
    move: point => {
      setOver(targetAt(point));
      const y = point.y - window.scrollY;
      if (y < 72) window.scrollBy({ top: -14, behavior: 'instant' });
      else if (y > window.innerHeight - 72) window.scrollBy({ top: 14, behavior: 'instant' });
    },
    end: point => {
      const target = point ? targetAt(point) : null;
      setDragId(null); setOver(null);
      if (target) void moveReport(r, target);
    },
  });

  useEffect(() => {
    if (!isAuthenticated) return;
    const i = takeIntent('proof');
    if (i && i.kind === 'proof') setOpenId(i.id);
  }, [isAuthenticated]);

  const counts = Object.fromEntries(STATUSES.map((s) => [s, reports.filter((r) => r.status === s).length])) as Record<ReportStatus, number>;

  return (
    <div className="min-h-[100dvh] overflow-x-hidden bg-background">
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-[hsl(var(--st-prog))] px-4 py-1.5 text-center text-xs font-semibold text-[hsl(222_22%_7%)]">
        <ShieldAlert className="size-3.5 shrink-0" /><span className="min-w-0">{t('demoNote')}</span>
      </div>
      <header className="flex flex-wrap items-center justify-between gap-3 p-4 md:px-6"><Logo /><NavControls /></header>

      <div className="grid gap-4 px-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">{t('adminTitle')}</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">{t('adminSub')}</p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {(['', ...CITIES.map((c) => c.id)] as const).map((c) => (
              <button key={c || 'all'} data-testid={`admin-city-${c || 'all'}`} onClick={() => setCity(c)} className={cn('h-9 rounded-full px-3.5 text-xs font-semibold', city === c ? 'bg-foreground text-background' : 'bg-card float-shadow')}>{c ? t(c) : t('allCities')}</button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {STATUSES.map((s) => (
              <div key={s} data-testid={`stat-${s}`} className="min-w-0 rounded-2xl bg-card p-3 float-shadow">
                <p className="flex items-center gap-1.5 truncate text-[11px] font-semibold text-muted-foreground"><span className="size-2 shrink-0 rounded-full" style={{ background: STATUS_COLOR[s] }} />{t(`st_${s}` as const)}</p>
                <p className="mt-1 font-mono text-2xl font-bold">{list.isLoading ? '-' : num(counts[s], lang)}</p>
              </div>
            ))}
          </div>
        </div>
        <div data-testid="admin-minimap" className="relative h-52 min-w-0 overflow-hidden rounded-[24px] float-shadow lg:h-auto lg:min-h-[240px]">
          {list.isLoading ? <div className="size-full animate-pulse bg-secondary" /> : <AdminMiniMap reports={reports} selectedId={openId} onSelect={setOpenId} />}
          <span className="pointer-events-none absolute start-2 top-2 z-[500] flex items-center gap-1 rounded-full bg-card/90 px-2.5 py-1 text-[11px] font-semibold backdrop-blur"><MapPin className="size-3" />{L('Tap a pin to manage', 'اضغط على دبوس للإدارة')}</span>
        </div>
      </div>

      {list.isError ? (
        <div className="mx-auto mt-16 max-w-sm px-4 text-center">
          <RotateCw className="mx-auto size-6 text-[hsl(var(--st-open))]" />
          <p className="mt-3 font-semibold">{t('loadError')}</p>
          <button data-testid="button-retry-list" onClick={() => list.refetch()} className="mt-3 h-10 rounded-full bg-foreground px-5 text-sm font-semibold text-background">{t('retry')}</button>
        </div>
      ) : (
        <LayoutGroup id="admin-kanban">
          <p className="mx-4 mt-5 text-xs text-muted-foreground md:mx-6">{L('Drag cards by the grip into a status column (or a status tab on mobile). Changes save automatically. Press Esc to cancel.', 'اسحب البطاقة من المقبض إلى عمود الحالة أو تبويبها على الهاتف. تُحفظ التغييرات تلقائياً. اضغط Esc للإلغاء.')}</p>
          <div role="tablist" className="mx-4 mt-6 grid grid-cols-4 gap-1 rounded-2xl bg-secondary/70 p-1 md:hidden">
            {STATUSES.map((s) => (
              <button key={s} role="tab" aria-selected={tab === s} data-kanban-status={s} data-testid={`tab-${s}`} onClick={() => setTab(s)}
                className={cn('flex min-w-0 flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition', tab === s ? 'bg-card float-shadow' : 'text-muted-foreground', dragged && over === s && dragged.status !== s && 'ring-2 ring-foreground')}>
                <span className="flex items-center gap-1"><span className="size-1.5 rounded-full" style={{ background: STATUS_COLOR[s] }} /><span className="font-mono">{list.isLoading ? '-' : num(counts[s], lang)}</span></span>
                <span className="w-full truncate text-center">{t(`st_${s}` as const)}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-4 px-4 pb-10 md:mt-6 md:grid-cols-2 md:px-6 xl:grid-cols-[repeat(4,minmax(0,1fr))]">
            {STATUSES.map((s) => {
              const col = reports.filter((r) => r.status === s);
              return (
                <section key={s} data-kanban-status={s} data-testid={`column-${s}`} className={cn('min-h-[220px] min-w-0 rounded-[24px] bg-secondary/70 p-2.5 transition-colors', tab !== s && 'hidden md:block', dragged && over === s && dragged.status !== s && 'bg-accent ring-2 ring-foreground/60')}>
                  <div className="flex items-center justify-between px-1.5 pb-3 pt-1">
                    <span className="flex items-center gap-2 text-sm font-bold"><span className="size-2.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />{t(`st_${s}` as const)}</span>
                    <span className="rounded-full bg-card px-2 py-0.5 font-mono text-xs font-semibold">{list.isLoading ? '-' : num(col.length, lang)}</span>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-1">
                    {list.isLoading ? (
                      [0, 1].map((i) => <div key={i} className="h-52 animate-pulse rounded-2xl bg-card" />)
                    ) : col.length === 0 ? (
                      <div className="flex h-28 items-center justify-center rounded-2xl border-2 border-dashed border-border text-xs font-medium text-muted-foreground sm:col-span-2 md:col-span-1">{t('emptyColumn')}</div>
                    ) : (
                      col.map((r) => (
                        <Card key={r.id} r={r} onOpen={() => setOpenId(r.id)} busy={checkingId === r.id || (pending && vars?.id === r.id)} dragDisabled={pending || checkingId !== null || (dragId !== null && dragId !== r.id)} drag={dragFor(r)} onMove={(ns) => { void moveReport(r, ns); }} />
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </LayoutGroup>
      )}
      <AnimatePresence>{open && <ManagePanel key={open.id} r={open} onClose={() => setOpenId(null)} />}</AnimatePresence>
    </div>
  );
}
