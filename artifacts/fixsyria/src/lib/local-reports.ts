import type { Report, ReportCategory, ReportStatus } from '@workspace/api-client-react';
import demoReports from './demo-reports.json';

const STORAGE_KEY = 'fixsyria:local-reports:v2';
const listeners = new Set<() => void>();
let snapshot: Report[] | undefined;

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

function seedReports(): Report[] {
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

function readReports(): Report[] {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === null) {
    const seeded = seedReports();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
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

export function getReportSnapshot(): Report[] {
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

function saveReports(reports: Report[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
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
    photos: [],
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
  return getReportSnapshot()
    .filter((report) => report.status !== 'resolved')
    .map((report) => ({ ...report, distance: distanceMeters(lat, lng, report.lat, report.lng) }))
    .filter((report) => (report.distance ?? Infinity) <= 50)
    .sort((a, b) =>
      Number(b.category === category) - Number(a.category === category) ||
      (a.distance ?? 0) - (b.distance ?? 0),
    );
}

export function upvoteLocalReport(id: number): { report: Report; alreadyVoted: boolean } {
  const reports = getReportSnapshot();
  const existing = reports.find((report) => report.id === id);
  if (!existing) throw new Error('This report is no longer available.');
  if (existing.voted) return { report: existing, alreadyVoted: true };

  const report = {
    ...existing,
    upvotes: existing.upvotes + 1,
    recordedUpvotes: (existing.recordedUpvotes ?? 0) + 1,
    voted: true,
    updatedAt: new Date().toISOString(),
  };
  saveReports(reports.map((item) => item.id === id ? report : item));
  return { report, alreadyVoted: false };
}

export function getLocalReport(id: number): Report | undefined {
  return getReportSnapshot().find((report) => report.id === id);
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
  const filtered = getReportSnapshot()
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
  const reports = getReportSnapshot();
  return {
    total: reports.length,
    open: reports.filter((report) => report.status === 'pending' || report.status === 'scheduled').length,
    inProgress: reports.filter((report) => report.status === 'in_progress').length,
    resolved: reports.filter((report) => report.status === 'resolved').length,
    upvotes: reports.reduce((total, report) => total + report.upvotes, 0),
  };
}

export type LocalReportStatus = ReportStatus;
