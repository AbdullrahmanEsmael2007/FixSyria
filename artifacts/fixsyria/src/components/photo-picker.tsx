import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/hooks/use-demo-auth';
import { Camera, Loader2, Plus, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { UploadError, usePhotoUpload } from '@/hooks/use-fixsyria';
import { SignInCard } from './bits';
import { cn } from '@/lib/utils';

export function PhotoPicker({
  value, onChange, max = 5, onBeforeLogin, label, testId = 'photos', onUploadingChange, disabled = false, preserveExisting = false,
}: { value: string[]; onChange: (v: string[]) => void; max?: number; onBeforeLogin?: () => void; label?: string; testId?: string; onUploadingChange?: (busy: boolean) => void; disabled?: boolean; preserveExisting?: boolean }) {
  const { t } = useI18n();
  const { isAuthenticated, isLoading } = useAuth();
  const { upload } = usePhotoUpload();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ id: string; url: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const valueRef = useRef(value);
  valueRef.current = value;
  useEffect(() => { onUploadingChange?.(pending.length > 0); }, [pending.length, onUploadingChange]);

  if (!isLoading && (!isAuthenticated || needLogin)) return <SignInCard onBeforeLogin={onBeforeLogin} compact />;

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const list = Array.from(files).slice(0, max - value.length - pending.length);
    if (files.length > list.length) setError(t('maxPhotos'));
    await Promise.all(
      list.map(async (f) => {
        const id = Math.random().toString(36).slice(2);
        const url = URL.createObjectURL(f);
        setPending((p) => [...p, { id, url }]);
        try {
          const path = await upload(f);
          onChange([...valueRef.current, path]);
          valueRef.current = [...valueRef.current, path];
        } catch (e) {
          if (e instanceof UploadError && e.unauthorized) setNeedLogin(true);
          else setError(`${t('uploadFailed')}: ${e instanceof UploadError && e.key ? t(e.key) : (e as Error).message}`);
        } finally {
          setPending((p) => p.filter((x) => x.id !== id));
          URL.revokeObjectURL(url);
        }
      }),
    );
    if (input.current) input.current.value = '';
  };

  const full = value.length + pending.length >= max;
  return (
    <div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled} className="hidden" data-testid={`input-${testId}`} onChange={(e) => pick(e.target.files)} />
      {value.length === 0 && pending.length === 0 ? (
        <button
          type="button"
          data-testid={`button-add-${testId}`}
          disabled={disabled} onClick={() => input.current?.click()}
          className="flex w-full items-center gap-4 rounded-2xl border-2 border-dashed border-border p-4 text-start transition hover:border-foreground/40 hover:bg-secondary/50"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-foreground text-background"><Camera className="size-5" /></span>
          <span>
            <span className="block font-semibold">{label ?? t('takePhoto')}</span>
            <span className="block text-xs text-muted-foreground">{t('photoHint')}</span>
          </span>
        </button>
      ) : (
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {value.map((p) => (
            <div key={p} className="relative size-20 shrink-0 overflow-hidden rounded-xl">
              <img src={p} alt="" className="size-full object-cover bg-muted" />
              {!preserveExisting && <button type="button" disabled={disabled} aria-label={t('close')} onClick={() => onChange(value.filter((x) => x !== p))} className="absolute end-1 top-1 flex size-6 items-center justify-center rounded-full bg-foreground/80 text-background"><X className="size-3" /></button>}
            </div>
          ))}
          {pending.map((p) => (
            <div key={p.id} className="relative size-20 shrink-0 overflow-hidden rounded-xl">
              <img src={p.url} alt="" className="size-full object-cover opacity-50" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[10px] font-semibold"><Loader2 className="size-4 animate-spin" />{t('uploading')}</div>
            </div>
          ))}
          {!full && (
            <button type="button" disabled={disabled} onClick={() => input.current?.click()} className={cn('flex size-20 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-[10px] font-semibold text-muted-foreground hover:text-foreground')}>
              <Plus className="size-4" />{t('addPhoto')}
            </button>
          )}
        </div>
      )}
      {error && <p data-testid={`error-${testId}`} className="mt-2 text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}
