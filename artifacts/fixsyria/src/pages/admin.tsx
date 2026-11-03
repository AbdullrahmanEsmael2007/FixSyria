import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '@workspace/replit-auth-web';
import {
  useListReports, useUpdateReport, getListReportsQueryKey,
  type ListReportsParams, type Report, type ReportStatus,
} from '@workspace/api-client-react';
import { ArrowBigUp, ArrowLeft, ArrowRight, CheckCircle2, Loader2, RotateCw, ShieldAlert, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useI18n } from '@/lib/i18n';
import { CITIES, STATUSES, STATUS_COLOR, ago, catIcon, num, rLoc, rTitle, type CityId } from '@/lib/domain';
import { POLL, saveIntent, takeIntent, useInvalidateReports } from '@/hooks/use-fixsyria';
import { Logo, NavControls } from '@/components/top-bar';
import { Photo, StatusPill } from '@/components/bits';
import { BeforeAfter, StatusTrack } from '@/components/report-detail';
import { PhotoPicker } from '@/components/photo-picker';
import { cn } from '@/lib/utils';

function useStatusMutation() {
  const { t } = useI18n();
  const { toast } = useToast();
  const invalidate = useInvalidateReports();
  const m = useUpdateReport();
  const run = async (r: Report, status: ReportStatus, repairPhotos?: string[]) => {
    try {
      await m.mutateAsync({ id: r.id, data: repairPhotos ? { status, repairPhotos } : { status } });
      toast({ title: t('statusUpdated'), description: `${rTitle(r, 'en')} → ${t(`st_${status}` as const)}` });
      invalidate(r.id);
      return true;
    } catch (e) {
      toast({ title: t('updateFailed'), description: (e as Error).message, variant: 'destructive' });
      return false;
    }
  };
  return { run, pending: m.isPending, vars: m.variables };
}

function Card({ r, onOpen, onMove, busy }: { r: Report; onOpen: () => void; onMove: (s: ReportStatus) => void; busy: boolean }) {
  const { t, lang } = useI18n();
  const idx = STATUSES.indexOf(r.status);
  const Icon = catIcon(r.category);
  return (
    <motion.div layout layoutId={`k-${r.id}`} data-testid={`kanban-card-${r.id}`} onClick={onOpen} className={cn('group cursor-pointer overflow-hidden rounded-2xl bg-card float-shadow transition hover:-translate-y-0.5', busy && 'opacity-50')}>
      <div className="relative">
        <Photo src={r.photos[0]} alt="" className="aspect-[16/8] w-full" />
        <span className="absolute start-2 top-2 flex items-center gap-1 rounded-full bg-foreground/85 px-2 py-1 font-mono text-[11px] font-semibold text-background backdrop-blur"><ArrowBigUp className="size-3.5 fill-current" />{num(r.upvotes, lang)}</span>
        {r.urgent && r.status !== 'resolved' && <span className="absolute end-2 top-2 rounded-full bg-[hsl(var(--st-open))] px-2 py-0.5 text-[10px] font-bold uppercase text-white">{t('urgent')}</span>}
      </div>
      <div className="p-3">
        <p className="flex items-center gap-1 text-[11px] text-muted-foreground"><Icon className="size-3" />{t(r.city as CityId)} · {ago(r.createdAt, lang)}</p>
        <p className="mt-1 line-clamp-2 text-sm font-semibold leading-snug">{rTitle(r, lang)}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{rLoc(r, lang)}</p>
        <div className="mt-3 flex gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button data-testid={`button-prev-${r.id}`} disabled={idx === 0 || busy} onClick={() => onMove(STATUSES[idx - 1])} className="flex size-8 items-center justify-center rounded-full bg-secondary disabled:opacity-30" aria-label={t('back')}><ArrowLeft className="size-3.5 rtl:rotate-180" /></button>
          {idx < 3 && (
            <button data-testid={`button-next-${r.id}`} disabled={busy} onClick={() => (STATUSES[idx + 1] === 'resolved' ? onOpen() : onMove(STATUSES[idx + 1]))} className="flex h-8 flex-1 items-center justify-center gap-1 rounded-full bg-foreground text-[11px] font-semibold text-background">
              {t(`st_${STATUSES[idx + 1]}` as const)}<ArrowRight className="size-3.5 rtl:rotate-180" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function ManagePanel({ r, onClose }: { r: Report; onClose: () => void }) {
  const { t, lang } = useI18n();
  const { run, pending } = useStatusMutation();
  const [proof, setProof] = useState<string[]>(r.repairPhotos);
  useEffect(() => setProof(r.repairPhotos), [r.id, r.repairPhotos]);
  return (
    <motion.div className="fixed inset-0 z-[900]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-[hsl(222_22%_7%/0.45)]" onClick={onClose} />
      <motion.aside
        data-testid={`panel-manage-${r.id}`}
        className="absolute inset-x-0 bottom-0 max-h-[92dvh] overflow-y-auto rounded-t-[28px] bg-card md:inset-y-3 md:end-3 md:start-auto md:max-h-none md:w-[440px] md:rounded-[28px]"
        initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
      >
        <div className="flex items-center justify-between p-5 pb-0">
          <StatusPill status={r.status} />
          <button data-testid="button-close-panel" onClick={onClose} className="flex size-9 items-center justify-center rounded-full bg-secondary"><X className="size-4" /></button>
        </div>
        <div className="space-y-5 p-5">
          <div>
            <h2 className="text-xl font-bold leading-tight tracking-tight">{rTitle(r, lang)}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{rLoc(r, lang)}, {t(r.city as CityId)} · <span className="font-mono">{num(r.upvotes, lang)} {t('upvotes')}</span></p>
          </div>
          <StatusTrack status={r.status} />
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('setStatus')}</p>
            <div className="grid grid-cols-2 gap-1.5">
              {STATUSES.map((s) => (
                <button key={s} data-testid={`button-status-${s}`} disabled={pending || s === r.status} onClick={() => run(r, s, s === 'resolved' && proof.length ? proof : undefined)}
                  className={cn('flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition', s === r.status ? 'bg-foreground text-background' : 'bg-secondary hover:bg-accent')}>
                  <span className="size-2 rounded-full" style={{ background: STATUS_COLOR[s] }} />{t(`st_${s}` as const)}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border p-4">
            <p className="font-semibold">{t('repairProof')}</p>
            <p className="mb-3 text-xs text-muted-foreground">{t('proofHint')}</p>
            <BeforeAfter before={r.photos[0]} after={proof[0]} />
            <div className="mt-3">
              <PhotoPicker value={proof} onChange={setProof} label={t('uploadProof')} testId="proof" onBeforeLogin={() => saveIntent({ kind: 'proof', id: r.id })} />
            </div>
            <button data-testid="button-resolve" disabled={pending || proof.length === 0} onClick={() => run(r, 'resolved', proof)}
              className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[hsl(var(--st-done))] font-semibold text-[hsl(222_22%_7%)] transition active:scale-[.99] disabled:opacity-40">
              {pending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}{t('markResolved')}
            </button>
          </div>
        </div>
      </motion.aside>
    </motion.div>
  );
}

export default function Admin() {
  const { t, lang, adminMode, setAdminMode } = useI18n();
  const { isAuthenticated } = useAuth();
  const [city, setCity] = useState<CityId | ''>('');
  const [openId, setOpenId] = useState<number | null>(null);
  const { run, pending, vars } = useStatusMutation();
  const params: ListReportsParams = useMemo(() => (city ? { sort: 'priority', city } : { sort: 'priority' }), [city]);
  const list = useListReports(params, { query: { queryKey: getListReportsQueryKey(params), refetchInterval: POLL, enabled: adminMode } });
  const reports = useMemo(() => [...(list.data ?? [])].sort((a, b) => b.upvotes - a.upvotes), [list.data]);
  const open = reports.find((r) => r.id === openId) ?? null;

  useEffect(() => {
    if (!isAuthenticated) return;
    const i = takeIntent('proof');
    if (i && i.kind === 'proof') setOpenId(i.id);
  }, [isAuthenticated]);

  if (!adminMode)
    return (
      <div className="flex min-h-[100dvh] flex-col bg-background">
        <header className="flex flex-wrap items-center justify-between gap-3 p-4"><Logo /><NavControls /></header>
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-md rounded-[28px] bg-foreground p-7 text-background float-shadow">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[hsl(var(--st-prog))] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[hsl(222_22%_7%)]"><ShieldAlert className="size-3.5" />{t('demoAccess')}</span>
            <h1 className="mt-5 text-3xl font-extrabold tracking-tight">{t('adminTitle')}</h1>
            <p className="mt-2 text-background/70">{t('adminSub')}</p>
            <p className="mt-4 rounded-xl bg-background/10 p-3 text-sm text-background/80">{t('demoNote')}</p>
            <button data-testid="button-enter-demo" onClick={() => setAdminMode(true)} className="mt-6 h-12 w-full rounded-full bg-background font-semibold text-foreground transition active:scale-[.98]">{t('enterDemo')}</button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="min-h-[100dvh] bg-background">
      <div className="flex items-center justify-center gap-2 bg-[hsl(var(--st-prog))] px-4 py-1.5 text-center text-xs font-semibold text-[hsl(222_22%_7%)]">
        <ShieldAlert className="size-3.5 shrink-0" />{t('demoNote')}
        <button data-testid="button-exit-demo" onClick={() => setAdminMode(false)} className="ms-2 shrink-0 underline underline-offset-2">{t('exitDemo')}</button>
      </div>
      <header className="flex flex-wrap items-center justify-between gap-3 p-4 md:px-6"><Logo /><NavControls /></header>
      <div className="px-4 md:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">{t('adminTitle')}</h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">{t('adminSub')}</p>
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {(['', ...CITIES.map((c) => c.id)] as const).map((c) => (
              <button key={c || 'all'} data-testid={`admin-city-${c || 'all'}`} onClick={() => setCity(c)} className={cn('h-9 shrink-0 rounded-full px-3.5 text-xs font-semibold', city === c ? 'bg-foreground text-background' : 'bg-card float-shadow')}>{c ? t(c) : t('allCities')}</button>
            ))}
          </div>
        </div>
      </div>
      {list.isError ? (
        <div className="mx-auto mt-16 max-w-sm text-center">
          <RotateCw className="mx-auto size-6 text-[hsl(var(--st-open))]" />
          <p className="mt-3 font-semibold">{t('loadError')}</p>
          <button onClick={() => list.refetch()} className="mt-3 h-10 rounded-full bg-foreground px-5 text-sm font-semibold text-background">{t('retry')}</button>
        </div>
      ) : (
        <div className="mt-6 grid snap-x snap-mandatory auto-cols-[85%] grid-flow-col gap-4 overflow-x-auto px-4 pb-10 no-scrollbar sm:auto-cols-[46%] md:px-6 lg:grid-flow-row lg:grid-cols-4 lg:overflow-visible">
          {STATUSES.map((s) => {
            const col = reports.filter((r) => r.status === s);
            return (
              <section key={s} data-testid={`column-${s}`} className="snap-start rounded-[24px] bg-secondary/70 p-2.5">
                <div className="flex items-center justify-between px-1.5 pb-3 pt-1">
                  <span className="flex items-center gap-2 text-sm font-bold"><span className="size-2.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />{t(`st_${s}` as const)}</span>
                  <span className="rounded-full bg-card px-2 py-0.5 font-mono text-xs font-semibold">{list.isLoading ? '-' : num(col.length, lang)}</span>
                </div>
                <div className="space-y-2.5">
                  {list.isLoading ? (
                    [0, 1].map((i) => <div key={i} className="h-52 animate-pulse rounded-2xl bg-card" />)
                  ) : col.length === 0 ? (
                    <div className="flex h-28 items-center justify-center rounded-2xl border-2 border-dashed border-border text-xs font-medium text-muted-foreground">{t('emptyColumn')}</div>
                  ) : (
                    col.map((r) => (
                      <Card key={r.id} r={r} onOpen={() => setOpenId(r.id)} busy={pending && vars?.id === r.id} onMove={(ns) => run(r, ns)} />
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <AnimatePresence>{open && <ManagePanel key={open.id} r={open} onClose={() => setOpenId(null)} />}</AnimatePresence>
    </div>
  );
}
