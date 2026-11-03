import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  useCreateReport, useFindDuplicates, getFindDuplicatesQueryKey,
  type Report, type ReportInputCategory,
} from '@workspace/api-client-react';
import { ArrowLeft, ArrowRight, Crosshair, Loader2, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useI18n } from '@/lib/i18n';
import { CATEGORIES, CITIES, geoErrorKey, getPosition, inSyria, nearestCity, rLoc, rTitle, type CityId } from '@/lib/domain';
import { saveIntent, useInvalidateReports, useVote } from '@/hooks/use-fixsyria';
import { PickMap, type FlyTarget } from './report-map';
import { PhotoPicker } from './photo-picker';
import { Photo, StatusPill } from './bits';
import { cn } from '@/lib/utils';

type Stage = 1 | 2 | 'dup';
const DRAFT_KEY = 'fs:report-draft';
type Draft = { photos: string[]; pos: {lat:number;lng:number}; city: CityId; location: string; category: ReportInputCategory | null; title: string; desc: string };
function readDraft(): Draft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    if(d && Array.isArray(d.photos) && d.photos.every((p:unknown) => typeof p === 'string') &&
      Number.isFinite(d.pos?.lat) && Number.isFinite(d.pos?.lng) && CITIES.some(c=>c.id===d.city) &&
      [d.location,d.title,d.desc].every(v=>typeof v === 'string') &&
      (d.category === null || CATEGORIES.some(c=>c.id===d.category))) return d as Draft;
  } catch { /* Saved server data is independent of optional browser drafts. */ }
  return null;
}

export function ReportModal({ open, onClose, start, onCreated }: {
  open: boolean; onClose: () => void; start: { lat: number; lng: number }; onCreated: (r: Report) => void;
}) {
  const { t, lang } = useI18n();
  const { toast } = useToast();
  const invalidate = useInvalidateReports();
  const create = useCreateReport();
  const { vote } = useVote();
  const [draft] = useState(readDraft);

  const [stage, setStage] = useState<Stage>(1);
  const [photos, setPhotos] = useState<string[]>(draft?.photos ?? []);
  const [pos, setPos] = useState(draft?.pos ?? start);
  const [fly, setFly] = useState<FlyTarget>(null);
  const [city, setCity] = useState<CityId>(draft?.city ?? nearestCity(start.lat, start.lng));
  const [location, setLocation] = useState(draft?.location ?? '');
  const [category, setCategory] = useState<ReportInputCategory | null>(draft?.category ?? null);
  const [title, setTitle] = useState(draft?.title ?? '');
  const [desc, setDesc] = useState(draft?.desc ?? '');
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoErr, setGeoErr] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [dups, setDups] = useState<Report[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (open) {
      setStage(1);
      if(!sessionStorage.getItem(DRAFT_KEY)) { setPos(start); setCity(nearestCity(start.lat, start.lng)); }
      setTouched(false); setGeoErr(null); setDups([]);
    }
  }, [open, start]);

  useEffect(() => {
    if(!open) return;
    if(!photos.length && !location && !title && !desc && !category) {
      sessionStorage.removeItem(DRAFT_KEY);
      return;
    }
    sessionStorage.setItem(DRAFT_KEY,JSON.stringify({photos,pos,city,location,category,title,desc}));
  }, [open, photos, pos, city, location, category, title, desc]);

  const dupParams = { lat: pos.lat, lng: pos.lng, ...(category ? { category } : {}) };
  const dupQuery = useFindDuplicates(
    dupParams,
    { query: { queryKey: getFindDuplicatesQueryKey(dupParams), enabled: open && stage !== 1 } },
  );

  const pick = (lat: number, lng: number) => {
    if (!inSyria(lat, lng)) { setGeoErr(t('outside')); return; }
    setGeoErr(null); setPos({ lat, lng }); setCity(nearestCity(lat, lng));
  };
  const gps = async () => {
    setGeoBusy(true); setGeoErr(null);
    try {
      const p = await getPosition();
      const { latitude: lat, longitude: lng } = p.coords;
      if (!inSyria(lat, lng)) setGeoErr(t('geoOutside'));
      else { pick(lat, lng); setFly({ lat, lng, zoom: 17, key: Date.now() }); }
    } catch (e) {
      setGeoErr(t(geoErrorKey(e as GeolocationPositionError | null)));
    } finally { setGeoBusy(false); }
  };

  const reset = () => { sessionStorage.removeItem(DRAFT_KEY); sessionStorage.removeItem('fs:submission'); setPhotos([]); setLocation(''); setCategory(null); setTitle(''); setDesc(''); };
  const done = (r: Report) => { invalidate(r.id); toast({ title: t('created') }); reset(); onCreated(r); };

  const doCreate = async (allowDuplicate: boolean) => {
    if (!category) return;
    setBusy(true);
    try {
      const input = {
        title: title.trim(), titleAr: lang === 'ar' ? title.trim() : undefined,
        description: desc.trim() || undefined, category, city, location: location.trim(),
        lat: pos.lat, lng: pos.lng, photos,
      };
      // Retain the same key across retries/reloads, including the different-issue override.
      const signature = JSON.stringify(input);
      let prior: {key:string;signature:string} | null = null;
      try { prior = JSON.parse(sessionStorage.getItem('fs:submission') || 'null'); } catch { /* Replace an invalid draft key. */ }
      const idempotencyKey = prior?.signature === signature ? prior.key : crypto.randomUUID();
      sessionStorage.setItem('fs:submission',JSON.stringify({key:idempotencyKey,signature}));
      const r = await create.mutateAsync({
        data: { ...input, allowDuplicate, idempotencyKey },
      });
      done(r);
    } catch (e) {
      const err = e as { status?: number; data?: { duplicates?: Report[] } | null; message: string };
      if (err.status === 409 && err.data?.duplicates?.length) { setDups(err.data.duplicates); setStage('dup'); }
      else toast({ title: t('createFailed'), description: err.message, variant: 'destructive' });
    } finally { setBusy(false); }
  };

  const submit = async () => {
    setTouched(true);
    if (!category || title.trim().length < 3) return;
    const checked = await dupQuery.refetch();
    if (checked.isError || !checked.data) {
      toast({ title: t('createFailed'), description: checked.error?.message, variant: 'destructive' });
      return;
    }
    const res = checked.data;
    if (res.length) { setDups(res); setStage('dup'); return; }
    await doCreate(false);
  };

  const voteDup = async (r: Report) => {
    setBusy(true);
    const res = await vote(r.id, photos);
    setBusy(false);
    toast({ title: res.msg, variant: res.ok ? 'default' : 'destructive' });
    if (res.ok) { reset(); onCreated(res.report); }
  };

  const step1Ok = photos.length > 0 && location.trim().length > 0 && !uploading;
  const close = () => { if(!busy && !uploading) onClose(); };
  const preserve = () => saveIntent({ kind: 'report', lat: pos.lat, lng: pos.lng });

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[1200] flex items-end justify-center md:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[hsl(222_22%_7%/0.55)] backdrop-blur-[2px]" onClick={close} />
          <motion.div
            data-testid="modal-report"
            role="dialog"
            className="relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-card float-shadow md:max-w-[560px] md:rounded-[28px]"
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-muted md:hidden" />
            <header className="flex items-center gap-3 px-5 pb-3 pt-4">
              {stage !== 1 && (
                <button data-testid="button-back" onClick={() => setStage(stage === 'dup' ? 2 : 1)} className="flex size-9 items-center justify-center rounded-full bg-secondary" aria-label={t('back')}>
                  <ArrowLeft className="size-4 rtl:rotate-180" />
                </button>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                  {stage === 'dup' ? t('checkingDup').split(' ')[0] : `${t('step')} ${stage} ${t('of')} 2`}
                </p>
                <h2 className="truncate text-lg font-bold tracking-tight">{stage === 1 ? t('step1Title') : stage === 2 ? t('step2Title') : t('dupTitle')}</h2>
              </div>
              <button data-testid="button-close-modal" disabled={busy || uploading} onClick={close} className="flex size-9 items-center justify-center rounded-full bg-secondary disabled:opacity-40" aria-label={t('close')}><X className="size-4" /></button>
            </header>
            <div className="flex gap-1 px-5">
              {[1, 2].map((s) => <div key={s} className={cn('h-1 flex-1 rounded-full transition-colors duration-500', (stage === 1 ? 1 : 2) >= s ? 'bg-foreground' : 'bg-muted')} />)}
            </div>

            <div className="flex-1 overflow-y-auto px-5 pb-5 pt-4">
              {stage === 1 && (
                <div className="space-y-4">
                  <PhotoPicker value={photos} onChange={setPhotos} onBeforeLogin={preserve} onUploadingChange={setUploading} />
                  <div className="relative h-56 overflow-hidden rounded-2xl">
                    <PickMap pos={pos} onPick={pick} fly={fly} />
                    <button data-testid="button-gps" onClick={gps} disabled={geoBusy} className="absolute bottom-3 end-3 z-[500] flex h-10 items-center gap-2 rounded-full bg-foreground px-4 text-sm font-semibold text-background float-shadow active:scale-95">
                      {geoBusy ? <Loader2 className="size-4 animate-spin" /> : <Crosshair className="size-4" />}{geoBusy ? t('locating') : t('useGps')}
                    </button>
                    <span className="absolute start-3 top-3 z-[500] rounded-full bg-card/90 px-2.5 py-1 font-mono text-[10px] backdrop-blur">{pos.lat.toFixed(5)}, {pos.lng.toFixed(5)}</span>
                  </div>
                  <p className={cn('text-xs', geoErr ? 'font-medium text-destructive' : 'text-muted-foreground')} data-testid="text-geo">{geoErr ?? t('dragPin')}</p>
                  <div className="grid grid-cols-[auto_1fr] gap-2">
                    <select data-testid="select-city" value={city} onChange={(e) => setCity(e.target.value as CityId)} className="h-12 rounded-xl bg-secondary px-3 text-sm font-medium outline-none focus:ring-2 focus:ring-foreground">
                      {CITIES.map((c) => <option key={c.id} value={c.id}>{t(c.id)}</option>)}
                    </select>
                    <input data-testid="input-location" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={200} placeholder={t('locationPh')} aria-label={t('locationLabel')} className="h-12 rounded-xl bg-secondary px-4 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-foreground" />
                  </div>
                </div>
              )}

              {stage === 2 && (
                <div className="space-y-4">
                  <div>
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('category')}</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {CATEGORIES.map(({ id, icon: Icon }) => (
                        <button key={id} data-testid={`button-category-${id}`} onClick={() => setCategory(id)} className={cn('flex flex-col items-start gap-3 rounded-2xl p-3 text-start text-sm font-semibold transition active:scale-[.98]', category === id ? 'bg-foreground text-background' : 'bg-secondary hover:bg-accent')}>
                          <Icon className="size-5" />{t(`cat_${id}` as const)}
                        </button>
                      ))}
                    </div>
                    {touched && !category && <p className="mt-1.5 text-xs text-destructive">{t('required')}</p>}
                  </div>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('title')}</span>
                    <input data-testid="input-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder={t('titlePh')} className="h-12 w-full rounded-xl bg-secondary px-4 text-[15px] outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-foreground" />
                    {touched && title.trim().length < 3 && <span className="mt-1.5 block text-xs text-destructive">{t('titleMin')}</span>}
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t('description')}</span>
                    <textarea data-testid="input-description" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={3000} rows={3} placeholder={t('descriptionPh')} className="w-full resize-none rounded-xl bg-secondary px-4 py-3 text-[15px] outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-foreground" />
                  </label>
                </div>
              )}

              {stage === 'dup' && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">{t('dupBody')}</p>
                  {dups.map((d) => (
                    <div key={d.id} data-testid={`card-duplicate-${d.id}`} className="overflow-hidden rounded-2xl border">
                      <div className="flex gap-3 p-3">
                        <Photo src={d.photos[0]} alt="" className="size-20 shrink-0 rounded-xl" />
                        <div className="min-w-0">
                          <StatusPill status={d.status} />
                          <p className="mt-1.5 line-clamp-2 font-semibold leading-snug">{rTitle(d, lang)}</p>
                          <p className="truncate text-xs text-muted-foreground">{rLoc(d, lang)} · {d.upvotes} {t('upvotes')}</p>
                          <p className="mt-1 text-xs font-medium text-muted-foreground">{t(`cat_${d.category}`)} · {Math.round(d.distance ?? 0)} {t('metresAway')}</p>
                        </div>
                      </div>
                      <button data-testid={`button-dup-yes-${d.id}`} disabled={busy} onClick={() => voteDup(d)} className="flex min-h-12 w-full items-center justify-center gap-2 bg-foreground px-3 py-2 text-sm font-semibold text-background disabled:opacity-50">
                        {busy && <Loader2 className="size-4 animate-spin" />}{d.voted ? t('dupAddEvidence') : t('dupYes')}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <footer className="border-t bg-card px-5 py-3">
              {stage === 1 && (
                <button data-testid="button-next" disabled={!step1Ok} onClick={() => setStage(2)} className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-foreground py-3.5 font-semibold text-background transition active:scale-[.99] disabled:opacity-30">
                  {photos.length === 0 ? t('needPhoto') : !location.trim() ? t('needLocation') : t('next')}
                  {step1Ok && <ArrowRight className="size-4 rtl:rotate-180" />}
                </button>
              )}
              {stage === 2 && (
                <button data-testid="button-submit" disabled={busy} onClick={submit} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-foreground py-3.5 font-semibold text-background transition active:scale-[.99] disabled:opacity-50">
                  {(busy || dupQuery.isFetching) && <Loader2 className="size-4 animate-spin" />}
                  {dupQuery.isFetching ? t('checkingDup') : t('submit')}
                </button>
              )}
              {stage === 'dup' && (
                <button data-testid="button-dup-no" disabled={busy} onClick={() => doCreate(true)} className="w-full rounded-2xl bg-secondary py-3.5 font-semibold transition active:scale-[.99] disabled:opacity-50">
                  {t('dupNo')}
                </button>
              )}
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
