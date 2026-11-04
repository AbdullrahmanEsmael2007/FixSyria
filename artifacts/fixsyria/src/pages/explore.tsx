import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '@/hooks/use-demo-auth';
import {
  useGetSummary, useListReports, useGetReport, getGetReportQueryKey, getGetSummaryQueryKey, getListReportsQueryKey,
  type ListReportsParams, type ListReportsSort, type Report,
} from '@workspace/api-client-react';
import { ChevronUp, GraduationCap, Loader2, LocateFixed, Plus, RotateCw, Search, SearchX, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useI18n } from '@/lib/i18n';
import { CAMPUSES, CATEGORIES, CITIES, STATUSES, STATUS_COLOR, geoErrorKey, getPosition, inSyria, num, type CityId } from '@/lib/domain';
import { POLL, takeIntent, useVote } from '@/hooks/use-fixsyria';
import { ReportMap, type FlyTarget } from '@/components/report-map';
import { ReportDetail } from '@/components/report-detail';
import { ReportModal } from '@/components/report-modal';
import { ReportRow, RowSkeleton } from '@/components/bits';
import { Logo, NavControls } from '@/components/top-bar';
import { FilterScrollRow } from '@/components/filter-scroll-row';
import { IssueBrowsePanel } from '@/components/issue-browse-panel';
import { cn } from '@/lib/utils';

function useDebounced<T>(v: T, ms = 300) {
  const [d, setD] = useState(v);
  useEffect(() => { const h = setTimeout(() => setD(v), ms); return () => clearTimeout(h); }, [v, ms]);
  return d;
}
const chip = (on: boolean) => cn('h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition active:scale-95 whitespace-nowrap', on ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-accent');

export default function Explore() {
  const { t, lang } = useI18n();
  const { toast } = useToast();
  const { isAuthenticated } = useAuth();
  const { vote, pending } = useVote();

  const [search, setSearch] = useState('');
  const [city, setCity] = useState<CityId | ''>('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<ListReportsSort>('priority');
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [selected, setSelected] = useState<number | null>(() => {
    const v = new URLSearchParams(location.search).get('report'); return v ? Number(v) : null;
  });
  const [fly, setFly] = useState<FlyTarget>(null);
  const [modal, setModal] = useState(false);
  const [modalStart, setModalStart] = useState({ lat: 33.5138, lng: 36.2765 });
  const [sheetOpen, setSheetOpen] = useState(false);
  const dSearch = useDebounced(search);

  const params: ListReportsParams = useMemo(() => {
    const p: ListReportsParams = { sort };
    if (city) p.city = city;
    if (category) p.category = category;
    if (status) p.status = status;
    if (dSearch.trim()) p.search = dSearch.trim();
    if (me) { p.lat = me.lat; p.lng = me.lng; }
    return p;
  }, [sort, city, category, status, dSearch, me]);

  const list = useListReports(params, { query: { queryKey: getListReportsQueryKey(params), refetchInterval: POLL, placeholderData: (prev) => prev } });
  const summary = useGetSummary({ query: { queryKey: getGetSummaryQueryKey(), refetchInterval: POLL } });
  const reports = list.data ?? [];
  const linked = useGetReport(selected ?? 0, { query: {
    queryKey: getGetReportQueryKey(selected ?? 0), enabled: selected != null && !reports.some(r=>r.id===selected),
  } });
  const selectedReport = reports.find(r=>r.id===selected) ?? (selected != null ? linked.data : undefined);

  // Resume a report flow interrupted by sign-in
  useEffect(() => {
    if (!isAuthenticated) return;
    const i = takeIntent('report');
    if (i && i.kind === 'report') { if (i.lat && i.lng) setModalStart({ lat: i.lat, lng: i.lng }); setModal(true); }
  }, [isAuthenticated]);

  useEffect(() => {
    if (selected == null) return;
    const r = selectedReport;
    if (r) setFly({ lat: r.lat, lng: r.lng, zoom: 16, key: Date.now() });
    // only when the selection changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, selectedReport?.id]);

  const goCity = (c: CityId | '') => {
    setCity(c);
    const x = CITIES.find((k) => k.id === c);
    if (x) setFly({ lat: x.lat, lng: x.lng, zoom: x.zoom, key: Date.now() });
    else setFly({ lat: 34.8, lng: 37.6, zoom: 7, key: Date.now() });
  };

  const nearMe = async (andSort = true) => {
    setLocating(true);
    try {
      const p = await getPosition();
      const pt = { lat: p.coords.latitude, lng: p.coords.longitude };
      setMe(pt);
      if (!inSyria(pt.lat, pt.lng)) toast({ title: t('geoOutside') });
      else setFly({ ...pt, zoom: 15, key: Date.now() });
      if (andSort) { setSort('near'); setCity(''); }
      return pt;
    } catch (e) {
      toast({ title: t(geoErrorKey(e as GeolocationPositionError | null)), variant: 'destructive' });
      if (sort === 'near') setSort('priority');
      return null;
    } finally { setLocating(false); }
  };

  const setSortSafe = (s: ListReportsSort) => { if (s === 'near' && !me) nearMe(); else setSort(s); };
  const clear = () => { setSearch(''); setCity(''); setCategory(''); setStatus(''); setSort('priority'); };
  const hasFilters = !!(search || city || category || status);

  const openReport = () => {
    const c = city ? CITIES.find((x) => x.id === city)! : null;
    setModalStart(me && inSyria(me.lat, me.lng) ? me : c ? { lat: c.lat, lng: c.lng } : { lat: 33.5138, lng: 36.2765 });
    setModal(true);
  };
  const doVote = async (r: Report) => { const res = await vote(r.id); toast({ title: res.msg, variant: res.ok ? 'default' : 'destructive' }); };

  const s = summary.data;
  const stats = [
    { k: 'open', v: s?.open, c: STATUS_COLOR.pending },
    { k: 'inProgress', v: s?.inProgress, c: STATUS_COLOR.in_progress },
    { k: 'resolved', v: s?.resolved, c: STATUS_COLOR.resolved },
    { k: 'upvotes', v: s?.upvotes, c: 'hsl(var(--foreground))' },
  ] as const;

  const panel = (
    <IssueBrowsePanel
      activeCount={[city, category, status, sort !== 'priority'].filter(Boolean).length}
      search={<div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input data-testid="input-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('search')} className="h-12 w-full rounded-2xl bg-secondary pe-10 ps-10 text-[15px] font-medium outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-foreground" />
          {search && <button onClick={() => setSearch('')} className="absolute end-3 top-1/2 -translate-y-1/2" aria-label={t('close')}><X className="size-4" /></button>}
        </div>}
      controls={<>
        <div className="grid grid-cols-4 gap-2 rounded-2xl bg-foreground p-3 text-background">
          {stats.map((x) => (
            <div key={x.k} data-testid={`stat-${x.k}`} className="flex h-20 w-full min-w-0 flex-col justify-center px-1">
              <div className="flex h-8 items-center gap-1 text-[10px] font-medium uppercase leading-4 tracking-wider text-background/60"><span className="size-1.5 shrink-0 rounded-full" style={{ background: x.k === 'upvotes' ? 'hsl(var(--background))' : x.c }} /><span className="min-w-0">{t(x.k)}</span></div>
              <div className="mt-1 h-7 font-mono text-xl font-semibold tabular-nums tracking-tight">{x.v == null ? <span className="inline-block h-5 w-8 animate-pulse rounded bg-background/20" /> : num(x.v, lang)}</div>
            </div>
          ))}
        </div>
        <FilterScrollRow label={lang === 'ar' ? 'المدن' : 'cities'}>
          <button data-testid="filter-city-all" className={chip(!city)} onClick={() => goCity('')}>{t('allCities')}</button>
          {CITIES.map((c) => <button key={c.id} data-testid={`filter-city-${c.id}`} className={chip(city === c.id)} onClick={() => goCity(c.id)}>{t(c.id)}</button>)}
          {CAMPUSES.map((c) => (
            <button key={c.id} data-testid={`button-campus-${c.id}`} className={cn(chip(false), 'flex items-center gap-1 border border-border bg-transparent')} onClick={() => { setCity(c.city); setFly({ lat: c.lat, lng: c.lng, zoom: c.zoom, key: Date.now() }); }}>
              <GraduationCap className="size-3.5" />{t(c.id)}
            </button>
          ))}
        </FilterScrollRow>
        <FilterScrollRow label={lang === 'ar' ? 'الفئات' : 'categories'}>
          <button className={chip(!category)} onClick={() => setCategory('')}>{t('all')}</button>
          {CATEGORIES.map(({ id, icon: Icon }) => (
            <button key={id} data-testid={`filter-category-${id}`} className={cn(chip(category === id), 'flex items-center gap-1.5')} onClick={() => setCategory(category === id ? '' : id)}><Icon className="size-3.5" />{t(`cat_${id}` as const)}</button>
          ))}
        </FilterScrollRow>
        <FilterScrollRow label={lang === 'ar' ? 'الحالات' : 'statuses'}>
          {STATUSES.map((st) => (
            <button key={st} data-testid={`filter-status-${st}`} className={cn(chip(status === st), 'flex items-center gap-1.5')} onClick={() => setStatus(status === st ? '' : st)}>
              <span className="size-2 rounded-full" style={{ background: STATUS_COLOR[st] }} />{t(`st_${st}` as const)}
            </button>
          ))}
        </FilterScrollRow>
        <div className="flex items-center gap-2 border-b pb-3">
          <div className="flex min-w-0 flex-1 rounded-full bg-secondary p-0.5">
            {(['priority', 'recent', 'near'] as const).map((k) => (
              <button key={k} data-testid={`sort-${k}`} onClick={() => setSortSafe(k)} className={cn('flex h-7 flex-1 items-center justify-center gap-1 rounded-full px-2 text-[11px] font-semibold transition', sort === k ? 'bg-card shadow-sm' : 'text-muted-foreground')}>
                {k === 'near' && locating && <Loader2 className="size-3 animate-spin" />}{t(`sort_${k}` as const)}
              </button>
            ))}
          </div>
          <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-muted-foreground" data-testid="text-count">{list.isFetching && !list.isLoading ? <Loader2 className="size-3 animate-spin" /> : `${num(reports.length, lang)} ${t('issues')}`}</span>
        </div>
      </>}
    >
        {list.isLoading ? (
          Array.from({ length: 5 }).map((_, i) => <RowSkeleton key={i} />)
        ) : list.isError ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-[hsl(var(--st-open)/0.12)] text-[hsl(var(--st-open))]"><RotateCw className="size-5" /></span>
            <p className="mt-3 font-semibold">{t('loadError')}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t('loadErrorBody')}</p>
            <button data-testid="button-retry" onClick={() => list.refetch()} className="mt-4 h-10 rounded-full bg-foreground px-5 text-sm font-semibold text-background">{t('retry')}</button>
          </div>
        ) : reports.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center" data-testid="empty-reports">
            <div className="relative mb-4 size-16">
              <span className="absolute inset-0 rounded-full border-2 border-dashed border-border" />
              <span className="absolute inset-3 flex items-center justify-center rounded-full bg-secondary"><SearchX className="size-5 text-muted-foreground" /></span>
            </div>
            <p className="font-semibold">{t('noResults')}</p>
            <p className="mt-1 max-w-xs text-sm text-muted-foreground">{t('noResultsBody')}</p>
            <div className="mt-4 flex gap-2">
              {hasFilters && <button data-testid="button-clear" onClick={clear} className="h-10 rounded-full bg-secondary px-4 text-sm font-semibold">{t('clearFilters')}</button>}
              <button onClick={openReport} className="h-10 rounded-full bg-foreground px-4 text-sm font-semibold text-background">{t('reportIssue')}</button>
            </div>
          </div>
        ) : (
          reports.map((r, i) => (
            <motion.div key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.03 }}>
              <ReportRow r={r} active={r.id === selected} onClick={() => { setSelected(r.id); setSheetOpen(false); }} onVote={() => doVote(r)} pending={pending} />
            </motion.div>
          ))
        )}
    </IssueBrowsePanel>
  );

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-background">
      {/* Desktop sidebar occupies its own column, rather than covering the map. */}
      <aside className="z-[700] hidden h-full w-[440px] shrink-0 flex-col overflow-hidden border-e border-border bg-card md:flex lg:w-[480px]">
        <div className="flex items-center justify-between px-5 pt-5">
          <Logo />
          <span className="text-[11px] text-muted-foreground">{t('tagline')}</span>
        </div>
        {panel}
      </aside>

      <section aria-label={lang === 'ar' ? 'خريطة البلاغات' : 'Report map'} className="relative h-full min-w-0 flex-1">
      <div className="absolute inset-0 z-0">
        <ReportMap reports={reports} selectedId={selectedReport?.id ?? selected} onSelect={setSelected} fly={fly} me={me} />
      </div>

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[600] flex flex-wrap items-start justify-between gap-2 p-3 md:p-4">
        <div className="pointer-events-auto flex h-12 items-center rounded-full bg-card px-4 float-shadow md:hidden"><Logo /></div>
        <NavControls className="pointer-events-auto ms-auto" />
      </div>

      {/* Desktop detail */}
      <AnimatePresence>
        {selected != null && (
          <motion.div
            key={selected}
            initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24 }}
            transition={{ type: 'spring', damping: 26, stiffness: 300 }}
            className="absolute bottom-4 end-4 z-[800] hidden max-h-[calc(100dvh-6rem)] w-[400px] overflow-y-auto rounded-[28px] bg-card float-shadow md:block"
          >
            <ReportDetail id={selected} onClose={() => setSelected(null)} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Map actions */}
      <div className="absolute bottom-[calc(7.5rem+env(safe-area-inset-bottom))] end-3 z-[650] flex flex-col items-end gap-2 md:bottom-6 md:end-auto md:start-6">
        <button data-testid="button-near-me" onClick={() => nearMe(false)} aria-label={t('nearMe')} className="flex size-12 items-center justify-center rounded-full bg-card float-shadow transition active:scale-90">
          {locating ? <Loader2 className="size-5 animate-spin" /> : <LocateFixed className="size-5" />}
        </button>
      </div>
      <button data-testid="button-report-fab" onClick={openReport} className={cn("absolute bottom-[calc(7.5rem+env(safe-area-inset-bottom))] start-3 z-[650] flex h-14 items-center gap-2 rounded-full bg-foreground pe-6 ps-5 font-semibold text-background float-shadow transition hover:scale-[1.03] active:scale-95 md:bottom-6 md:start-auto md:end-6", selected != null && "xl:end-[440px]")}>
        <Plus className="size-5" />{t('reportIssue')}
      </button>

      {/* Mobile bottom sheet list */}
      <motion.div
        className="absolute inset-x-0 bottom-0 z-[700] flex flex-col rounded-t-[28px] bg-card float-shadow md:hidden"
        animate={{ height: sheetOpen ? '82dvh' : '6.75rem' }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
      >
        <button data-testid="button-toggle-sheet" onClick={() => setSheetOpen(!sheetOpen)} className="flex w-full flex-col items-center px-5 pb-2 pt-2">
          <span className="h-1 w-10 rounded-full bg-muted" />
          <span className="mt-2.5 flex w-full items-center justify-between">
            <span className="text-start">
              <span className="block text-base font-bold">{list.isLoading ? '...' : `${num(reports.length, lang)} ${t('issues')}`}</span>
              <span className="block text-xs text-muted-foreground">{t(`sort_${sort}` as const)}{city ? ` · ${t(city)}` : ''}</span>
            </span>
            <ChevronUp className={cn('size-5 transition-transform', sheetOpen && 'rotate-180')} />
          </span>
        </button>
        {sheetOpen && <div className="flex min-h-0 flex-1 flex-col">{panel}</div>}
      </motion.div>

      {/* Mobile detail sheet */}
      <AnimatePresence>
        {selected != null && (
          <motion.div className="fixed inset-0 z-[900] md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-[hsl(222_22%_7%/0.35)]" onClick={() => setSelected(null)} />
            <motion.div
              className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[28px] bg-card"
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
              onDragEnd={(_, i) => { if (i.offset.y > 120) setSelected(null); }}
            >
              <ReportDetail id={selected} onClose={() => setSelected(null)} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ReportModal open={modal} onClose={() => setModal(false)} start={modalStart} onCreated={(r) => { setModal(false); setSelected(r.id); }} />
      </section>
    </div>
  );
}
