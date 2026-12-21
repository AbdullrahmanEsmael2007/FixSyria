import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storageStub } from '../test-setup';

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
