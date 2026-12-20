import { useCallback, useState } from 'react';
import { useI18n, type TKey } from '@/lib/i18n';
import { upvoteLocalReport } from '@/lib/local-reports';

export const POLL = 30_000;

export function useInvalidateReports() {
  return useCallback((_id?: number) => {}, []);
}

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'] as const;
type Allowed = (typeof ALLOWED)[number];

export class UploadError extends Error {
  constructor(public key: TKey | null, msg: string, public unauthorized = false) { super(msg); }
}

export function usePhotoUpload() {
  const upload = useCallback(async (file: File): Promise<string> => {
    if (!ALLOWED.includes(file.type as Allowed)) throw new UploadError('badType', 'bad type');
    throw new UploadError(null, 'Photo uploads are not available in this local-only demo.');
  }, []);
  return { upload, uploading: false };
}

export function useVote() {
  const { t } = useI18n();
  const invalidate = useInvalidateReports();
  const [pending, setPending] = useState(false);
  const vote = useCallback(
    async (id: number) => {
      setPending(true);
      try {
        const { report, alreadyVoted } = upvoteLocalReport(id);
        invalidate(id);
        if (alreadyVoted) return { ok: false as const, msg: t('alreadyVoted'), report };
        return { ok: true as const, msg: t('upvoteThanks'), report };
      } catch (e) {
        return { ok: false as const, msg: (e as Error).message };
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
