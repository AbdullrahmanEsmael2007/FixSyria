import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storageStub, windowStub } from '../test-setup';

async function loadStore() {
  vi.resetModules();
  return await import('./local-reports');
}

describe('demo seed data', () => {
  beforeEach(() => {
    storageStub.clear();
  });

  it('seeds 19 reports satisfying the upvotes invariant with photos', async () => {
    const { getReportSnapshot } = await loadStore();
    const reports = getReportSnapshot();
    expect(reports).toHaveLength(19);
    for (const r of reports) {
      expect(r.upvotes).toBe((r.recordedUpvotes ?? 0) + (r.demoUpvotes ?? 0));
      expect(r.photos.length).toBeGreaterThanOrEqual(1);
      expect(r.photos[0].startsWith('/images/')).toBe(true);
    }
  });

  it('gives every resolved report repair proof', async () => {
    const { getReportSnapshot } = await loadStore();
    const resolved = getReportSnapshot().filter((r) => r.status === 'resolved');
    expect(resolved.length).toBeGreaterThanOrEqual(1);
    for (const r of resolved) expect(r.repairPhotos.length).toBeGreaterThanOrEqual(1);
  });

  it('keeps one same-category Damascus pair within 50 metres', async () => {
    const { findNearbyReports, getReportSnapshot } = await loadStore();
    const reports = getReportSnapshot();
    const original = reports.find((r) => r.lat === 33.5069 && r.lng === 36.2698);
    const duplicate = reports.find((r) => r.title === 'More potholes near the university turn');
    expect(original).toBeTruthy();
    expect(duplicate).toBeTruthy();
    const near = findNearbyReports(duplicate!.lat, duplicate!.lng, 'roads').filter((r) => r.id !== duplicate!.id);
    expect(near.map((n) => n.id)).toContain(original!.id);
    expect(near.find((n) => n.id === original!.id)!.distance).toBeLessThan(50);
    let sameCategoryPairs = 0;
    for (const a of reports.filter((r) => r.city === 'Damascus' && r.status !== 'resolved')) {
      const hits = findNearbyReports(a.lat, a.lng, a.category).filter((r) => r.id !== a.id && r.category === a.category);
      for (const b of hits) if (b.id > a.id) sameCategoryPairs += 1;
    }
    expect(sameCategoryPairs).toBe(1);
  });

  it('ignores data stored under the old v1 key', async () => {
    const legacy = {
      id: 999, title: 'legacy only', titleAr: 'قديم', description: '', descriptionAr: '',
      category: 'roads', city: 'Damascus', location: '', locationAr: '',
      lat: 33.5, lng: 36.3, status: 'pending', upvotes: 1, photos: [], repairPhotos: [],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      voted: false, urgent: false,
    };
    storageStub.setItem('fixsyria:local-reports:v1', JSON.stringify([legacy]));
    const { getReportSnapshot } = await loadStore();
    const reports = getReportSnapshot();
    expect(reports.some((r) => r.title === 'legacy only')).toBe(false);
    expect(reports).toHaveLength(19);
  });

  it('raises a clear error when stored v2 data is invalid', async () => {
    storageStub.setItem('fixsyria:local-reports:v2', 'not-json{');
    const { getReportSnapshot } = await loadStore();
    expect(() => getReportSnapshot()).toThrow(/Saved FixSyria reports are invalid/);
  });
});

describe('local store operations', () => {
  beforeEach(() => {
    storageStub.clear();
  });

  it('updates status and bumps updatedAt while preserving the invariant', async () => {
    const { updateLocalReport, getReportSnapshot, LocalStoreError } = await loadStore();
    const before = getReportSnapshot()[0];
    const updated = updateLocalReport(before.id, { status: 'scheduled' });
    expect(updated.status).toBe('scheduled');
    expect(updated.updatedAt).not.toBe(before.createdAt);
    expect(updated.upvotes).toBe((updated.recordedUpvotes ?? 0) + (updated.demoUpvotes ?? 0));
    let caught: { kind?: string } | unknown;
    try {
      updateLocalReport(9999, { status: 'scheduled' });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(LocalStoreError);
    expect((caught as { kind?: string }).kind).toBe('missing');
  });

  it('deletes a plain report', async () => {
    const { deleteLocalReport, getLocalReport, getLocalReportList } = await loadStore();
    expect(getLocalReportList({})).toHaveLength(19);
    deleteLocalReport(2);
    expect(getLocalReport(2)).toBeUndefined();
    expect(getLocalReportList({})).toHaveLength(18);
  });

  it('merges duplicates keeping provenance, counts and redirects', async () => {
    const { upvoteLocalReport, mergeLocalReports, getLocalReport, getLocalReportList, getReportSnapshot } = await loadStore();
    upvoteLocalReport(1);
    upvoteLocalReport(19);
    const merged = mergeLocalReports(19, 1);
    expect(merged.id).toBe(1);
    expect(merged.status).toBe('pending');
    expect(merged.demoUpvotes).toBe(137);
    expect(merged.recordedUpvotes).toBe(1);
    expect(merged.voted).toBe(true);
    expect(merged.upvotes).toBe(138);
    expect(merged.photos).toEqual(['/images/sample-road.jpg']);
    expect(merged.mergedReports?.map((m) => m.id)).toEqual([19]);
    expect(getLocalReportList({}).some((r) => r.id === 19)).toBe(false);
    const redirect = getLocalReport(19);
    expect(redirect?.id).toBe(1);
    expect(redirect?.redirectedFromId).toBe(19);
    const stored = getReportSnapshot() as Array<{ id: number; mergedIntoId?: number }>;
    expect(stored.some((r) => r.id === 19 && r.mergedIntoId === 1)).toBe(true);
    expect(getReportSnapshot().find((r) => r.id === 1)!.upvotes).toBe(138);
  });

  it('blocks deleting merged targets and archived sources', async () => {
    const { mergeLocalReports, deleteLocalReport, LocalStoreError } = await loadStore();
    mergeLocalReports(19, 1);
    let targetErr: { kind?: string } | unknown;
    try {
      deleteLocalReport(1);
    } catch (e) {
      targetErr = e;
    }
    expect(targetErr).toBeInstanceOf(LocalStoreError);
    expect((targetErr as { kind?: string }).kind).toBe('provenance');
    let sourceErr: { kind?: string } | unknown;
    try {
      deleteLocalReport(19);
    } catch (e) {
      sourceErr = e;
    }
    expect((sourceErr as { kind?: string }).kind).toBe('provenance');
  });

  it('rejects merges whose guards are stale', async () => {
    const { mergeLocalReports, LocalStoreError } = await loadStore();
    let err: { kind?: string } | unknown;
    try {
      mergeLocalReports(19, 1, { sourceUpdatedAt: '2020-01-01T00:00:00.000Z', targetUpdatedAt: '2020-01-01T00:00:00.000Z' });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(LocalStoreError);
    expect((err as { kind?: string }).kind).toBe('conflict');
  });

  it('unions evidence photos on repeat votes without double counting', async () => {
    const { upvoteLocalReport, getLocalReport } = await loadStore();
    const first = upvoteLocalReport(6);
    expect(first.alreadyVoted).toBe(false);
    const second = upvoteLocalReport(6, ['/images/sample-wall.jpg']);
    expect(second.alreadyVoted).toBe(true);
    expect(second.report.upvotes).toBe(first.report.upvotes);
    expect(second.report.photos).toContain('/images/sample-wall.jpg');
    expect(getLocalReport(6)!.photos).toContain('/images/sample-wall.jpg');
  });

  it('surfaces quota failures as a friendly error and keeps data intact', async () => {
    const { getReportSnapshot, upvoteLocalReport, LocalStoreError } = await loadStore();
    const before = getReportSnapshot();
    const original = storageStub.setItem;
    storageStub.setItem = () => {
      const err = new Error('full');
      err.name = 'QuotaExceededError';
      throw err;
    };
    let caught: { kind?: string } | unknown;
    try {
      upvoteLocalReport(7);
    } catch (e) {
      caught = e;
    } finally {
      storageStub.setItem = original;
    }
    expect(caught).toBeInstanceOf(LocalStoreError);
    expect((caught as { kind?: string }).kind).toBe('quota');
    expect(getReportSnapshot()).toBe(before);
    expect(getReportSnapshot().find((r) => r.id === 7)!.voted).toBe(false);
  });

  it('refreshes the snapshot when another tab writes', async () => {
    const { subscribeToReports, getReportSnapshot, getLocalReport } = await loadStore();
    const unsubscribe = subscribeToReports(() => {});
    const external = getReportSnapshot().map((r) => (r.id === 3 ? { ...r, status: 'resolved' } : r));
    storageStub.setItem('fixsyria:local-reports:v2', JSON.stringify(external));
    windowStub.dispatch('storage', { key: 'fixsyria:local-reports:v2' });
    expect(getLocalReport(3)!.status).toBe('resolved');
    unsubscribe();
  });
});

describe('creation with photos', () => {
  beforeEach(() => {
    storageStub.clear();
  });

  it('stores photos passed at creation and keeps the vote invariant', async () => {
    const { createLocalReport, getLocalReport } = await loadStore();
    const created = createLocalReport({
      title: 'Broken streetlight',
      category: 'lighting',
      city: 'Damascus',
      location: 'Test St',
      lat: 33.51,
      lng: 36.29,
      photos: ['/images/sample-lighting.jpg'],
    });
    expect(created.photos).toEqual(['/images/sample-lighting.jpg']);
    expect(getLocalReport(created.id)!.photos).toEqual(['/images/sample-lighting.jpg']);
    expect(created.upvotes).toBe((created.recordedUpvotes ?? 0) + (created.demoUpvotes ?? 0));
  });

  it('defaults to no photos when none are passed', async () => {
    const { createLocalReport } = await loadStore();
    const created = createLocalReport({
      title: 'Open manhole',
      category: 'sanitation',
      city: 'Homs',
      location: 'Al-Zahra St',
      lat: 34.72,
      lng: 36.72,
    });
    expect(created.photos).toEqual([]);
  });
});
