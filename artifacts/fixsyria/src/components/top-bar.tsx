import { Link } from 'wouter';
import { Languages, Moon, Sun } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function Logo() {
  const { t } = useI18n();
  return (
    <Link href="/" data-testid="link-home" className="flex items-center gap-2">
      <img src={`${import.meta.env.BASE_URL}favicon.svg?v=syria-check`} alt="" aria-hidden="true" width={36} height={36} className="size-9 shrink-0" />
      <span className="text-[17px] font-extrabold tracking-tight">{t('brand')}</span>
    </Link>
  );
}

export function NavControls({ className }: { className?: string }) {
  const { t, lang, setLang, dark, setDark } = useI18n();
  const pill = 'flex h-10 items-center gap-1.5 rounded-full bg-card px-3.5 text-sm font-semibold float-shadow transition active:scale-95';
  return (
    <div className={cn('flex max-w-full flex-wrap items-center gap-2', className)}>
      <button data-testid="button-lang" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} className={pill}>
        <Languages className="size-4" /><span className="hidden sm:inline">{t('language')}</span>
      </button>
      <button data-testid="button-theme" onClick={() => setDark(!dark)} aria-label={dark ? t('mapLight') : t('mapDark')} title={dark ? t('mapLight') : t('mapDark')} className={cn(pill, 'w-10 justify-center px-0')}>
        {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </button>
    </div>
  );
}
