import type { Report, ReportCategory, ReportStatus } from '@workspace/api-client-react';
import { Construction, Lightbulb, Droplets, Trash2, BusFront, TriangleAlert, type LucideIcon } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { ar as arLocale } from 'date-fns/locale';
import type { Lang, TKey } from './i18n';

export const CATEGORIES: { id: ReportCategory; icon: LucideIcon }[] = [
  { id: 'roads', icon: Construction },
  { id: 'lighting', icon: Lightbulb },
  { id: 'water', icon: Droplets },
  { id: 'sanitation', icon: Trash2 },
  { id: 'transport', icon: BusFront },
  { id: 'potential', icon: TriangleAlert },
];
export const catIcon = (c: string) => CATEGORIES.find((x) => x.id === c)?.icon ?? Construction;

export const STATUSES: ReportStatus[] = ['pending', 'scheduled', 'in_progress', 'resolved'];
export const STATUS_COLOR: Record<ReportStatus, string> = {
  pending: 'hsl(356 82% 52%)',
  scheduled: 'hsl(28 90% 56%)',
  in_progress: 'hsl(41 98% 50%)',
  resolved: 'hsl(158 64% 44%)',
};

export type CityId = 'Damascus' | 'Aleppo' | 'Homs' | 'Latakia';
export const CITIES: { id: CityId; lat: number; lng: number; zoom: number }[] = [
  { id: 'Damascus', lat: 33.5138, lng: 36.2765, zoom: 13 },
  { id: 'Aleppo', lat: 36.2021, lng: 37.1343, zoom: 13 },
  { id: 'Homs', lat: 34.7324, lng: 36.7137, zoom: 13 },
  { id: 'Latakia', lat: 35.5317, lng: 35.7915, zoom: 13 },
];
export const CAMPUSES: { id: TKey; city: CityId; lat: number; lng: number; zoom: number }[] = [
  { id: 'damascusUni', city: 'Damascus', lat: 33.5112, lng: 36.2889, zoom: 16 },
  { id: 'baathUni', city: 'Homs', lat: 34.7175, lng: 36.7055, zoom: 16 },
];
export const SYRIA_CENTER: [number, number] = [34.8, 37.6];
export const SYRIA_BOUNDS: [[number, number], [number, number]] = [[32.3, 35.6], [37.4, 42.5]];
export const inSyria = (lat: number, lng: number) => lat >= 32.3 && lat <= 37.4 && lng >= 35.6 && lng <= 42.5;

export function nearestCity(lat: number, lng: number): CityId {
  let best = CITIES[0]; let d = Infinity;
  for (const c of CITIES) { const dd = (c.lat - lat) ** 2 + (c.lng - lng) ** 2; if (dd < d) { d = dd; best = c; } }
  return best.id;
}

export const rTitle = (r: Report, lang: Lang) => (lang === 'ar' && r.titleAr ? r.titleAr : r.title);
export const rDesc = (r: Report, lang: Lang) => (lang === 'ar' && r.descriptionAr ? r.descriptionAr : r.description);
export const rLoc = (r: Report, lang: Lang) => (lang === 'ar' && r.locationAr ? r.locationAr : r.location);

export function ago(iso: string, lang: Lang) {
  try { return formatDistanceToNowStrict(new Date(iso), { addSuffix: true, locale: lang === 'ar' ? arLocale : undefined }); } catch { return ''; }
}
export function fmtDistance(m?: number) {
  if (m == null) return null;
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}
export const num = (n: number, lang: Lang) => n.toLocaleString(lang === 'ar' ? 'ar-SY' : 'en-US');

export function geoErrorKey(err: GeolocationPositionError | null): TKey {
  if (!err) return 'geoUnsupported';
  if (err.code === 1) return 'geoDenied';
  if (err.code === 3) return 'geoTimeout';
  return 'geoUnavailable';
}
export function getPosition(): Promise<GeolocationPosition> {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(null);
    navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  });
}
