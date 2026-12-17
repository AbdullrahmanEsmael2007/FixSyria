import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import Explore from '@/pages/explore';
import Admin from '@/pages/admin';
import EarlyAccess from '@/pages/early-access';
import { AppPrefsProvider } from '@/lib/i18n';
import { Redirect, Route, Switch, useLocation, Router as WouterRouter } from 'wouter';

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: true, retry: 1, staleTime: 10_000 } },
});

/** Landing page, except for shared report links that predate /map. */
function Home() {
  if (new URLSearchParams(window.location.search).has('report'))
    return <Redirect to={`/map${window.location.search}`} replace />;
  return <EarlyAccess />;
}

function Router() {
  return (
    <RoutedErrorBoundary>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/map" component={Explore} />
        <Route path="/admin" component={Admin} />
        <Route path="/early-access" component={EarlyAccess} />
        <Route component={NotFound} />
      </Switch>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppPrefsProvider>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </AppPrefsProvider>
    </QueryClientProvider>
  );
}

export default App;
