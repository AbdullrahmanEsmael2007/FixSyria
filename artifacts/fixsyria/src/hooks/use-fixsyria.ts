import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetReportQueryKey,
  getGetSummaryQueryKey,
  getListReportsQueryKey,
  useRequestUploadUrl,
  useUpvoteReport,
} from '@workspace/api-client-react';
import { useI18n, type TKey } from '@/lib/i18n';

export const POLL = 30_000;

export function useInvalidateReports() {
  const qc = useQueryClient();
  return useCallback(
    (id?: number) => {
      qc.invalidateQueries({ queryKey: getListReportsQueryKey() });
      qc.invalidateQueries({ queryKey: getGetSummaryQueryKey() });
      if (id != null) qc.invalidateQueries({ queryKey: getGetReportQueryKey(id) });
    },
    [qc],
  );
}

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'] as const;
type Allowed = (typeof ALLOWED)[number];

export class UploadError extends Error {
  constructor(public key: TKey | null, msg: string, public unauthorized = false) { super(msg); }
}

/** Real upload: request presigned URL, PUT bytes directly, return /api/storage path. */
export function usePhotoUpload() {
  const req = useRequestUploadUrl();
  const reqRef = useRef(req.mutateAsync);
  reqRef.current = req.mutateAsync;
  const [busy, setBusy] = useState(0);

  const upload = useCallback(async (file: File): Promise<string> => {
    if (!ALLOWED.includes(file.type as Allowed)) throw new UploadError('badType', 'bad type');
    if (file.size > 10 * 1024 * 1024) throw new UploadError('tooBig', 'too big');
    setBusy((b) => b + 1);
    try {
      let res;
      try {
        res = await reqRef.current({ data: { name: file.name || 'photo', size: file.size, contentType: file.type as Allowed } });
      } catch (e) {
        const status = (e as { status?: number }).status;
        if (status === 401 || status === 403) throw new UploadError('signInTitle', 'unauthorized', true);
        throw new UploadError(null, (e as Error).message || 'Upload URL request failed');
      }
      const put = await fetch(res.uploadURL, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
      if (!put.ok) throw new UploadError(null, `Storage rejected the file (${put.status})`);
      return '/api/storage' + res.objectPath;
    } finally {
      setBusy((b) => b - 1);
    }
  }, []);

  return { upload, uploading: busy > 0 };
}

export function useVote() {
  const { t } = useI18n();
  const invalidate = useInvalidateReports();
  const m = useUpvoteReport();
  const fn = useRef(m.mutateAsync);
  fn.current = m.mutateAsync;
  const vote = useCallback(
    async (id: number, photo?: string | string[]) => {
      try {
        const photos = photo ? (Array.isArray(photo) ? photo : [photo]) : [];
        const report = await fn.current({ id, data: photos.length ? { photos } : {} });
        invalidate(id);
        if(report.id !== id) invalidate(report.id);
        return { ok: true as const, msg: t(photos.length ? 'evidenceSaved' : 'upvoteThanks'), report };
      } catch (e) {
        const status = (e as { status?: number }).status;
        invalidate(id);
        if (status === 409) return { ok: false as const, msg: t('alreadyVoted') };
        return { ok: false as const, msg: (e as Error).message };
      }
    },
    [invalidate, t],
  );
  return { vote, pending: m.isPending };
}

const INTENT = 'fs:intent';
export type Intent = { kind: 'report'; lat?: number; lng?: number } | { kind: 'proof'; id: number };
export const saveIntent = (i: Intent) => sessionStorage.setItem(INTENT, JSON.stringify(i));
export function takeIntent(kind: Intent['kind']): Intent | null {
  try {
    const raw = sessionStorage.getItem(INTENT);
    if (!raw) return null;
    const i = JSON.parse(raw) as Intent;
    if (i.kind !== kind) return null;
    sessionStorage.removeItem(INTENT);
    return i;
  } catch { return null; }
}
