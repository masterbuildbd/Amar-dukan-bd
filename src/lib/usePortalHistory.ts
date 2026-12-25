import { useEffect, useRef } from 'react';

export type PortalHistoryKey = 'dev' | 'shop';

export interface PortalHistoryState {
  dokanosPortal: PortalHistoryKey;
  tab: string;
  isGuard?: boolean;
}

export function buildPortalHash(portal: PortalHistoryKey, tab: string): string {
  return `#/${portal}/${encodeURIComponent(tab)}`;
}

export function parsePortalHash(
  hash: string,
  portal: PortalHistoryKey,
  validTabs?: readonly string[]
): string | null {
  const prefix = `#/${portal}/`;
  if (!hash || !hash.startsWith(prefix)) return null;
  const raw = hash.slice(prefix.length).split('?')[0].trim();
  if (!raw) return null;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (validTabs && !validTabs.includes(decoded)) return null;
  return decoded;
}

export function isPortalHistoryState(
  value: unknown,
  portal: PortalHistoryKey
): value is PortalHistoryState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<PortalHistoryState>;
  return candidate.dokanosPortal === portal && typeof candidate.tab === 'string';
}

export function readInitialPortalTab<T extends string>(
  portal: PortalHistoryKey,
  defaultTab: T,
  validTabs: readonly T[]
): T {
  if (typeof window === 'undefined') return defaultTab;
  const parsed = parsePortalHash(window.location.hash, portal, validTabs);
  return (parsed as T) || defaultTab;
}

interface UsePortalHistoryOptions<T extends string> {
  portal: PortalHistoryKey;
  activeTab: T;
  defaultTab: T;
  validTabs: readonly T[];
  onRestoreTab: (tab: T) => void;
  onBeforeBack?: () => boolean;
}

/**
 * Keeps browser Back/Forward navigation strictly inside the active portal.
 * Pressing Back closes any open drawer/modal first, then steps back through
 * visited pages, and stops at the portal home instead of exiting the site.
 */
export function usePortalHistory<T extends string>({
  portal,
  activeTab,
  defaultTab,
  validTabs,
  onRestoreTab,
  onBeforeBack,
}: UsePortalHistoryOptions<T>): void {
  const initializedRef = useRef(false);
  const lastPushedTabRef = useRef<T>(activeTab);
  const isPoppingRef = useRef(false);
  const currentTabRef = useRef<T>(activeTab);
  const onRestoreTabRef = useRef(onRestoreTab);
  const onBeforeBackRef = useRef(onBeforeBack);
  const validTabsRef = useRef(validTabs);

  currentTabRef.current = activeTab;
  onRestoreTabRef.current = onRestoreTab;
  onBeforeBackRef.current = onBeforeBack;
  validTabsRef.current = validTabs;

  // Initialize guard sentinel + popstate listener once per mounted portal.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const initialTab = currentTabRef.current;
    const guardState: PortalHistoryState = {
      dokanosPortal: portal,
      tab: defaultTab,
      isGuard: true,
    };
    const activeState: PortalHistoryState = {
      dokanosPortal: portal,
      tab: initialTab,
    };

    try {
      // Base guard sits immediately behind the active page so pressing Back never leaves the site.
      window.history.replaceState(guardState, '', buildPortalHash(portal, defaultTab));
      window.history.pushState(activeState, '', buildPortalHash(portal, initialTab));
      lastPushedTabRef.current = initialTab;
    } catch {
      // Ignore restricted History API environments.
    }
    initializedRef.current = true;

    const handlePopState = (event: PopStateEvent) => {
      // 1) If an overlay/drawer/modal/expanded menu is open, close it first and stay on the page.
      if (onBeforeBackRef.current && onBeforeBackRef.current()) {
        try {
          window.history.pushState(
            { dokanosPortal: portal, tab: currentTabRef.current } satisfies PortalHistoryState,
            '',
            buildPortalHash(portal, currentTabRef.current)
          );
        } catch {
          // ignore
        }
        return;
      }

      const state = event.state;

      // 2) If user backed into our guard sentinel or outside this portal, keep them inside on defaultTab.
      if (!isPortalHistoryState(state, portal) || state.isGuard) {
        const target = defaultTab;
        if (currentTabRef.current !== target) {
          isPoppingRef.current = true;
          lastPushedTabRef.current = target;
          onRestoreTabRef.current(target);
        }
        try {
          window.history.pushState(
            { dokanosPortal: portal, tab: target } satisfies PortalHistoryState,
            '',
            buildPortalHash(portal, target)
          );
        } catch {
          // ignore
        }
        return;
      }

      // 3) Step back/forward to the recorded in-app page.
      const candidate = state.tab as T;
      const nextTab = validTabsRef.current.includes(candidate) ? candidate : defaultTab;
      if (currentTabRef.current !== nextTab) {
        isPoppingRef.current = true;
        lastPushedTabRef.current = nextTab;
        onRestoreTabRef.current(nextTab);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [portal, defaultTab]);

  // Push history entry whenever activeTab changes through in-app navigation.
  useEffect(() => {
    if (typeof window === 'undefined' || !initializedRef.current) return;
    if (isPoppingRef.current) {
      isPoppingRef.current = false;
      return;
    }
    if (lastPushedTabRef.current === activeTab) return;

    lastPushedTabRef.current = activeTab;
    try {
      window.history.pushState(
        { dokanosPortal: portal, tab: activeTab } satisfies PortalHistoryState,
        '',
        buildPortalHash(portal, activeTab)
      );
    } catch {
      // ignore
    }
  }, [portal, activeTab]);
}
