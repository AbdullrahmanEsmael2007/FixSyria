import type { MergedReport, Report, ReportCategory, ReportStatus } from '@workspace/api-client-react';
import demoReports from './demo-reports.json';

const STORAGE_KEY = 'fixsyria:local-reports:v2';
const listeners = new Set<() => void>();
let snapshot: StoredReport[] | undefined;

export type StoredReport = Report & { mergedIntoId?: number };

export class LocalStoreError extends Error {
  kind: 'conflict' | 'quota' | 'provenance' | 'missing';

  constructor(kind: LocalStoreError['kind'], message: string) {
    super(message);
    this.name = 'LocalStoreError';
    this.kind = kind;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function safeWrite(reports: StoredReport[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
  } catch (error) {
    const name = (error as { name?: string })?.name ?? '';
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
      throw new LocalStoreError('quota', 'Browser storage is full. Remove some photos and retry.');
    }
    throw error;
  }
}

function activeReports(reports: StoredReport[]): StoredReport[] {
  return reports.filter((report) => report.mergedIntoId == null);
}

type DemoReport = Omit<Report, 'id' | 'createdAt' | 'updatedAt' | 'voted' | 'recordedUpvotes' | 'demoUpvotes'> & {
  ageHours: number;
};

function isReportList(value: unknown): value is Report[] {
  return Array.isArray(value) && value.every((item) =>
    item !== null &&
    typeof item === 'object' &&
    typeof item.id === 'number' &&
    typeof item.title === 'string' &&
    typeof item.lat === 'number' &&
    typeof item.lng === 'number' &&
    Array.isArray(item.photos) &&
    Array.isArray(item.repairPhotos),
  );
}

function seedReports(): StoredReport[] {
  const now = Date.now();
  return (demoReports as DemoReport[]).map((item, index) => {
    const { ageHours, ...report } = item;
    const createdAt = new Date(now - ageHours * 60 * 60 * 1000).toISOString();
    return {
      ...report,
      id: index + 1,
      createdAt,
      updatedAt: createdAt,
      voted: false,
      recordedUpvotes: 0,
      demoUpvotes: item.upvotes,
    };
  });
}

function readReports(): StoredReport[] {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === null) {
    const seeded = seedReports();
    safeWrite(seeded);
    return seeded;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    throw new Error('Saved FixSyria reports are invalid. Clear this site’s local storage to reset the demo.');
  }
  if (!isReportList(parsed)) {
    throw new Error('Saved FixSyria reports are invalid. Clear this site’s local storage to reset the demo.');
  }
  return parsed;
}

function notify() {
  listeners.forEach((listener) => listener());
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  snapshot = readReports();
  notify();
}

export function getReportSnapshot(): StoredReport[] {
  snapshot ??= readReports();
  return snapshot;
}

export function subscribeToReports(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

function saveReports(reports: StoredReport[]) {
  safeWrite(reports);
  snapshot = reports;
  notify();
}

export type NewLocalReport = {
  title: string;
  titleAr?: string;
  description?: string;
  category: ReportCategory;
  city: string;
  location: string;
  lat: number;
  lng: number;
  photos?: string[];
};

export function createLocalReport(input: NewLocalReport): Report {
  const now = new Date().toISOString();
  const reports = getReportSnapshot();
  const report: Report = {
    id: reports.reduce((max, current) => Math.max(max, current.id), 0) + 1,
    title: input.title.trim(),
    titleAr: input.titleAr ?? '',
    description: input.description?.trim() ?? '',
    descriptionAr: '',
    category: input.category,
    city: input.city,
    location: input.location.trim(),
    locationAr: '',
    lat: input.lat,
    lng: input.lng,
    status: 'pending',
    upvotes: 0,
    photos: input.photos ? [...new Set(input.photos)] : [],
    repairPhotos: [],
    createdAt: now,
    updatedAt: now,
    voted: false,
    urgent: false,
    recordedUpvotes: 0,
    demoUpvotes: 0,
  };
  saveReports([report, ...reports]);
  return report;
}

function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number) {
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(bLat - aLat);
  const dLng = radians(bLng - aLng);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(aLat)) * Math.cos(radians(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearbyReports(lat: number, lng: number, category?: string): Report[] {
  return activeReports(getReportSnapshot())
    .filter((report) => report.status !== 'resolved')
    .map((report) => ({ ...report, distance: distanceMeters(lat, lng, report.lat, report.lng) }))
    .filter((report) => (report.distance ?? Infinity) <= 50)
    .sort((a, b) =>
      Number(b.category === category) - Number(a.category === category) ||
      (a.distance ?? 0) - (b.distance ?? 0),
    );
}

export function upvoteLocalReport(id: number, photos?: string[]): { report: Report; alreadyVoted: boolean } {
  const reports = getReportSnapshot();
  const existing = reports.find((report) => report.id === id);
  if (!existing || existing.mergedIntoId != null) throw new LocalStoreError('missing', 'This report is no longer available.');
  const evidence = photos?.length ? [...new Set([...existing.photos, ...photos])] : undefined;
  if (existing.voted) {
    if (!evidence) return { report: existing, alreadyVoted: true };
    const report: StoredReport = { ...existing, photos: evidence, updatedAt: nowIso() };
    saveReports(reports.map((item) => item.id === id ? report : item));
    return { report, alreadyVoted: true };
  }

  const report: StoredReport = {
    ...existing,
    upvotes: existing.upvotes + 1,
    recordedUpvotes: (existing.recordedUpvotes ?? 0) + 1,
    voted: true,
    ...(evidence ? { photos: evidence } : {}),
    updatedAt: nowIso(),
  };
  saveReports(reports.map((item) => item.id === id ? report : item));
  return { report, alreadyVoted: false };
}

export function updateLocalReport(id: number, patch: { status?: ReportStatus; repairPhotos?: string[] }): Report {
  const reports = getReportSnapshot();
  const existing = reports.find((report) => report.id === id);
  if (!existing || existing.mergedIntoId != null) throw new LocalStoreError('missing', 'This report is no longer available.');
  const report: StoredReport = {
    ...existing,
    ...(patch.status ? { status: patch.status } : {}),
    ...(patch.repairPhotos ? { repairPhotos: [...new Set(patch.repairPhotos)] } : {}),
    updatedAt: nowIso(),
  };
  saveReports(reports.map((item) => item.id === id ? report : item));
  return report;
}

export function deleteLocalReport(id: number): void {
  const reports = getReportSnapshot();
  const existing = reports.find((report) => report.id === id);
  if (!existing) throw new LocalStoreError('missing', 'This report is no longer available.');
  if (existing.mergedIntoId != null || existing.mergedReports?.length) {
    throw new LocalStoreError('provenance', 'Merged reports keep their history and cannot be deleted.');
  }
  saveReports(reports.filter((report) => report.id !== id));
}

function mergedSnapshot(source: StoredReport): MergedReport {
  const { mergedIntoId: _archive, ...report } = source;
  return { ...report, mergedAt: nowIso() };
}

export function mergeLocalReports(
  sourceId: number,
  targetId: number,
  guards?: { sourceUpdatedAt?: string; targetUpdatedAt?: string },
): Report {
  const reports = getReportSnapshot();
  if (sourceId === targetId) throw new LocalStoreError('missing', 'A report cannot be merged into itself.');
  const source = reports.find((report) => report.id === sourceId);
  const target = reports.find((report) => report.id === targetId);
  if (!source || !target || source.mergedIntoId != null || target.mergedIntoId != null) {
    throw new LocalStoreError('missing', 'One of these reports is no longer available.');
  }
  if (guards?.sourceUpdatedAt && source.updatedAt !== guards.sourceUpdatedAt) {
    throw new LocalStoreError('conflict', 'One of these reports changed meanwhile.');
  }
  if (guards?.targetUpdatedAt && target.updatedAt !== guards.targetUpdatedAt) {
    throw new LocalStoreError('conflict', 'One of these reports changed meanwhile.');
  }
  const voted = source.voted || target.voted;
  const recorded = voted ? 1 : 0;
  const demo = (source.demoUpvotes ?? 0) + (target.demoUpvotes ?? 0);
  const merged: StoredReport = {
    ...target,
    voted,
    recordedUpvotes: recorded,
    demoUpvotes: demo,
    upvotes: recorded + demo,
    photos: [...new Set([...target.photos, ...source.photos])],
    repairPhotos: [...new Set([...target.repairPhotos, ...source.repairPhotos])],
    mergedReports: [...(target.mergedReports ?? []), ...(source.mergedReports ?? []), mergedSnapshot(source)],
    updatedAt: nowIso(),
  };
  const archived: StoredReport = { ...source, mergedIntoId: targetId };
  saveReports(reports.map((report) => report.id === targetId ? merged : report.id === sourceId ? archived : report));
  return merged;
}

export function getLocalReport(id: number): Report | undefined {
  const reports = getReportSnapshot();
  let current = reports.find((report) => report.id === id);
  if (!current) return undefined;
  const seen = new Set<number>([id]);
  while (current.mergedIntoId != null) {
    if (seen.has(current.mergedIntoId)) return undefined;
    const next = reports.find((report) => report.id === current!.mergedIntoId);
    if (!next) return undefined;
    seen.add(next.id);
    current = next;
  }
  return current.id === id ? current : { ...current, redirectedFromId: id };
}

export function getLocalReportList(params: {
  city?: string;
  category?: string;
  status?: string;
  search?: string;
  sort?: 'priority' | 'recent' | 'near';
  lat?: number;
  lng?: number;
} = {}): Report[] {
  const search = params.search?.trim().toLocaleLowerCase();
  const filtered = activeReports(getReportSnapshot())
    .filter((report) => !params.city || report.city === params.city)
    .filter((report) => !params.category || report.category === params.category)
    .filter((report) => !params.status || report.status === params.status)
    .filter((report) => !search || [
      report.title, report.titleAr, report.description, report.descriptionAr,
      report.location, report.locationAr,
    ].some((value) => value.toLocaleLowerCase().includes(search)))
    .map((report) => params.lat !== undefined && params.lng !== undefined
      ? { ...report, distance: distanceMeters(params.lat, params.lng, report.lat, report.lng) }
      : report);

  if (params.sort === 'recent') return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (params.sort === 'near' && params.lat !== undefined && params.lng !== undefined) {
    return filtered.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  }
  return filtered.sort((a, b) => b.upvotes - a.upvotes || b.createdAt.localeCompare(a.createdAt));
}

export function getLocalSummary() {
  const reports = activeReports(getReportSnapshot());
  return {
    total: reports.length,
    open: reports.filter((report) => report.status === 'pending' || report.status === 'scheduled').length,
    inProgress: reports.filter((report) => report.status === 'in_progress').length,
    resolved: reports.filter((report) => report.status === 'resolved').length,
    upvotes: reports.reduce((total, report) => total + report.upvotes, 0),
  };
}

export type LocalReportStatus = ReportStatus;
