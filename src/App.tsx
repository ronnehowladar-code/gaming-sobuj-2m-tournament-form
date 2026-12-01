import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { AdminPage } from './components/AdminPage';
import { LandingPage } from './components/LandingPage';
import { Navbar, type AppRoute } from './components/Navbar';
import { PlayerMatchPage } from './components/PlayerMatchPage';
import { RegistrationForm } from './components/RegistrationForm';

function resolveRouteFromPath(pathname: string): AppRoute {
  if (pathname === '/register') {
    return '/register';
  }
  if (pathname === '/match') {
    return '/match';
  }
  if (pathname === '/admin') {
    return '/admin';
  }
  return '/';
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#08080A] px-4 text-center text-neutral-100">
          <h1 className="font-display text-3xl font-bold text-white">Something went wrong</h1>
          <p className="mt-2 text-sm text-neutral-400">
            Please reload the page to restore the GAMING SOBUJ 2M tournament portal.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 rounded-md bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() =>
    resolveRouteFromPath(window.location.pathname),
  );

  useEffect(() => {
    const handlePopState = () => {
      setRoute(resolveRouteFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute, sectionId?: string) => {
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
    setRoute(nextRoute);

    if (nextRoute === '/' && sectionId) {
      window.requestAnimationFrame(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth' });
        }
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  return (
    <AppErrorBoundary>
      <div className="min-h-screen bg-[#08080A] text-neutral-100">
        <Navbar currentRoute={route} onNavigate={navigate} />
        <main>
          {route === '/' && <LandingPage onNavigate={navigate} />}
          {route === '/register' && <RegistrationForm onNavigate={navigate} />}
          {route === '/match' && <PlayerMatchPage onNavigate={navigate} />}
          {route === '/admin' && <AdminPage onNavigate={navigate} />}
        </main>
      </div>
    </AppErrorBoundary>
  );
}
