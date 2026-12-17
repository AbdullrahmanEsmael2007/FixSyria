import { Link } from 'wouter';
import { MapPinOff } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background p-6">
      <div className="text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-foreground text-background"><MapPinOff className="size-7" /></span>
        <p className="mt-6 font-mono text-sm text-muted-foreground">404</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{t('notFound')}</h1>
        <p className="mt-2 text-muted-foreground">{t('notFoundBody')}</p>
        <Link href="/map" data-testid="link-go-home" className="mt-6 inline-flex h-12 items-center rounded-full bg-foreground px-6 font-semibold text-background">{t('goHome')}</Link>
      </div>
    </div>
  );
}
