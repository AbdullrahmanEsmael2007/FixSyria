import { useCallback, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { LocalStoreError, upvoteLocalReport } from '@/lib/local-reports';
import { encodePhoto, validatePhoto } from '@/lib/photo-codec';

export const POLL = 30_000;

export function useInvalidateReports() {
  return useCallback((_id?: number) => {}, []);
}

export { UploadError } from '@/lib/photo-codec';

export function usePhotoUpload() {
  const [busy, setBusy] = useState(0);
  const upload = useCallback(async (file: File): Promise<string> => {
    setBusy((n) => n + 1);
    try {
      validatePhoto(file);
      return await encodePhoto(file);
    } finally {
      setBusy((n) => n - 1);
    }
  }, []);
  return { upload, uploading: busy > 0 };
}

export function useVote() {
  const { t } = useI18n();
  const invalidate = useInvalidateReports();
  const [pending, setPending] = useState(false);
  const vote = useCallback(
    async (id: number, photo?: string | string[]) => {
      setPending(true);
      try {
        const photos = photo === undefined ? undefined : Array.isArray(photo) ? photo : [photo];
        const { report, alreadyVoted } = upvoteLocalReport(id, photos);
        invalidate(id);
        if (alreadyVoted && photos?.length) return { ok: true as const, msg: t('evidenceSaved'), report };
        if (alreadyVoted) return { ok: false as const, msg: t('alreadyVoted'), report };
        return { ok: true as const, msg: t('upvoteThanks'), report };
      } catch (e) {
        const msg = e instanceof LocalStoreError && e.kind === 'quota' ? t('storageFull') : (e as Error).message;
        return { ok: false as const, msg };
      } finally {
        setPending(false);
      }
    },
    [invalidate, t],
  );
  return { vote, pending };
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
