import { Link, useLocation } from 'wouter';
import { useAuth } from '@workspace/replit-auth-web';
import { Languages, LogIn, LogOut, Moon, Sun } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export function Logo() {
  const { t } = useI18n();
  return (
    <Link href="/" data-testid="link-home" className="flex items-center gap-2">
      <span className="relative flex size-8 items-center justify-center rounded-[10px] bg-foreground">
        <span className="size-3 rounded-full border-[3px] border-background" />
        <span className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full border-2 border-foreground bg-[hsl(var(--st-done))]" />
      </span>
      <span className="text-[17px] font-extrabold tracking-tight">{t('brand')}</span>
    </Link>
  );
}

export function NavControls({ className }: { className?: string }) {
  const { t, lang, setLang, dark, setDark } = useI18n();
  const { isAuthenticated, login, logout } = useAuth();
  const [loc] = useLocation();
  const pill = 'flex h-10 items-center gap-1.5 rounded-full bg-card px-3.5 text-sm font-semibold float-shadow transition active:scale-95';
  return (
    <div className={cn('flex max-w-full flex-wrap items-center gap-2', className)}>
      <div className="flex h-10 items-center rounded-full bg-card p-1 float-shadow">
        {(['/', '/admin'] as const).map((p) => (
          <Link key={p} href={p} data-testid={`link-nav-${p === '/' ? 'map' : 'admin'}`} className={cn('flex h-8 items-center rounded-full px-3.5 text-sm font-semibold transition', loc === p ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}>
            {p === '/' ? t('explore') : t('admin')}
          </Link>
        ))}
      </div>
      <button data-testid="button-lang" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} className={pill}>
        <Languages className="size-4" /><span className="hidden sm:inline">{t('language')}</span>
      </button>
      <button data-testid="button-theme" onClick={() => setDark(!dark)} aria-label={dark ? t('mapLight') : t('mapDark')} title={dark ? t('mapLight') : t('mapDark')} className={cn(pill, 'w-10 justify-center px-0')}>
        {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </button>
      <button data-testid="button-auth" onClick={isAuthenticated ? logout : login} aria-label={isAuthenticated ? t('signOut') : t('signIn')} title={isAuthenticated ? t('signOut') : t('signIn')} className={cn(pill, 'w-10 justify-center px-0')}>
        {isAuthenticated ? <LogOut className="size-4 rtl:rotate-180" /> : <LogIn className="size-4 rtl:rotate-180" />}
      </button>
    </div>
  );
}
