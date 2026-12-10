import { useCallback, useEffect, useRef, useState } from 'react';
import { helmEntry, helmLaunchPages, isHelmGuidePage, type HelmEntry, type HelmLaunch, type HelmPage } from './helmNavigation';

export function useHelmNavigation(returnHome: () => void) {
  const session = useRef<{ id: string; launch: HelmLaunch } | null>(null);
  const exiting = useRef<'home' | 'back' | null>(null);
  const [current, setCurrent] = useState<{ entry: HelmEntry; launch: HelmLaunch } | null>(null);

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const active = session.current;
      const entry = active ? helmEntry(event.state, active.id) : null;
      const goHome = exiting.current === 'home';
      exiting.current = null;
      setCurrent(entry && active ? { entry, launch: active.launch } : null);
      if (goHome && !entry) returnHome();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [returnHome]);

  const push = useCallback((entry: HelmEntry, launch: HelmLaunch) => {
    window.history.pushState({ ...window.history.state, badaHelm: entry }, '');
    setCurrent({ entry, launch });
  }, []);

  const open = useCallback((launch: HelmLaunch) => {
    if (exiting.current || (session.current && helmEntry(window.history.state, session.current.id))) return;
    const id = crypto.randomUUID();
    session.current = { id, launch };
    helmLaunchPages(launch).forEach((page, index) => {
      push({ session: id, page, depth: index + 1 }, launch);
    });
  }, [push]);

  function navigate(page: HelmPage) {
    if (!current || current.entry.page === page || exiting.current) return;
    if (isHelmGuidePage(page) && isHelmGuidePage(current.entry.page)) {
      const entry = { ...current.entry, page };
      window.history.replaceState({ ...window.history.state, badaHelm: entry }, '');
      setCurrent({ ...current, entry });
      return;
    }
    push({ ...current.entry, page, depth: current.entry.depth + 1 }, current.launch);
  }

  function leave(direction: 'back' | 'close' | 'home') {
    if (!current || exiting.current) return;
    exiting.current = direction === 'home' ? 'home' : 'back';
    window.history.go(direction === 'back' ? -1 : -current.entry.depth);
  }

  return { current, open, navigate, leave };
}
