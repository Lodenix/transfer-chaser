import { useEffect, useState } from 'react';
import { ApiRequestError, api, type User } from './api';
import { CaseDetail } from './screens/CaseDetail';
import { CaseList } from './screens/CaseList';
import { Login } from './screens/Login';
import { NewCase } from './screens/NewCase';
import { Loading, Notice } from './ui';

// Hash routes keep the app a set of static files the server can serve as they are.
type Route = { name: 'cases' } | { name: 'new' } | { name: 'case'; id: string };

function readRoute(hash: string): Route {
  if (hash === '#/new') return { name: 'new' };
  const match = /^#\/cases\/([^/]+)$/.exec(hash);
  return match?.[1] ? { name: 'case', id: decodeURIComponent(match[1]) } : { name: 'cases' };
}

function useRoute(): Route {
  const [route, setRoute] = useState(() => readRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(readRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function App() {
  const route = useRoute();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    api
      .currentUser()
      .then(({ user }) => setUser(user))
      .catch((caught: unknown) => {
        if (caught instanceof ApiRequestError && caught.status === 401) setUser(null);
        else setError(caught instanceof Error ? caught.message : 'Could not reach Chaser.');
      });
  }, []);

  if (error) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <Notice>{error}</Notice>
      </main>
    );
  }
  if (user === undefined) return <Loading what="Chaser" />;
  if (user === null) return <Login onLoggedIn={setUser} />;

  async function logOut() {
    await api.logOut().catch(() => undefined);
    setUser(null);
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <a href="#/" className="text-lg font-semibold tracking-tight">
            Chaser<span className="text-accent">.</span>
          </a>
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden text-muted sm:inline">{user.name}</span>
            <button onClick={logOut} className="text-muted hover:text-ink">
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        {route.name === 'case' && <CaseDetail key={route.id} id={route.id} now={now} />}
        {route.name === 'new' && <NewCase />}
        {route.name === 'cases' && <CaseList now={now} />}
      </main>
    </div>
  );
}
