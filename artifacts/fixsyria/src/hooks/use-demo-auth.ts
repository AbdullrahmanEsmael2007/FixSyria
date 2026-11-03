import { useI18n } from '@/lib/i18n';

/** Public demo personas; deliberately not a claim of secure authentication. */
export function useAuth() {
  const { adminMode, setAdminMode } = useI18n();
  return {
    isAuthenticated: true,
    isLoading: false,
    user: { id: adminMode ? 'demo-admin' : 'demo-user' },
    login: () => setAdminMode(false),
    logout: () => setAdminMode(false),
  };
}
