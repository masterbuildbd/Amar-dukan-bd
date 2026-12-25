import { useEffect, useRef } from 'react';

export type PortalHistoryKey = 'dev' | 'shop';

export interface PortalHistoryState {
  dokanosPortal: PortalHistoryKey;
  tab: string;
  isGuard?: boolean;
  layerId?: string;
}

interface BackLayerEntry {
  id: string;
  onClose: () => void;
}

// Global LIFO stack of currently open overlays/forms/drawers/modals inside the active portal.
const backLayerStack: BackLayerEntry[] = [];
let activePortalRef: PortalHistoryKey | null = null;
let activeTabValueRef = 'overview';
let layerSeq = 0;

function nextLayerId(): string {
  layerSeq += 1;
  return `layer_${layerSeq}`;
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

/**
 * Pure helper for unit testing step-by-step tab stack navigation.
 */
export function pushTabToStack(stack: readonly string[], tab: string, maxLen = 40): string[] {
  if (stack.length > 0 && stack[stack.length - 1] === tab) {
    return [...stack];
  }
  const next = [...stack, tab];
  return next.length > maxLen ? next.slice(next.length - maxLen) : next;
}

/**
 * Pure helper for popping exactly one step from the tab history stack.
 */
export function popTabFromStack(
  stack: readonly string[],
  defaultTab: string
): { nextTab: string; nextStack: string[] } {
  if (stack.length <= 1) {
    return { nextTab: defaultTab, nextStack: [defaultTab] };
  }
  const nextStack = stack.slice(0, stack.length - 1);
  return {
    nextTab: nextStack[nextStack.length - 1] || defaultTab,
    nextStack,
  };
}

/**
 * Registers an open modal, drawer, preview, or inner form onto the browser Back stack.
 * When the user presses browser Back, only the topmost open layer closes (1 step at a time).
 */
export function useBackLayer(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    const id = nextLayerId();
    const entry: BackLayerEntry = {
      id,
      onClose: () => onCloseRef.current(),
    };
    backLayerStack.push(entry);

    if (activePortalRef) {
      try {
        window.history.pushState(
          {
            dokanosPortal: activePortalRef,
            tab: activeTabValueRef,
            layerId: id,
          } satisfies PortalHistoryState,
          '',
          buildPortalHash(activePortalRef, activeTabValueRef)
        );
      } catch {
        // Ignore restricted History API environments.
      }
    }

    return () => {
      const idx = backLayerStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        backLayerStack.splice(idx, 1);
      }
    };
  }, [isOpen]);
}

interface UsePortalHistoryOptions<T extends string> {
  portal: PortalHistoryKey;
  activeTab: T;
  defaultTab: T;
  validTabs: readonly T[];
  onRestoreTab: (tab: T) => void;
}

/**
 * Keeps browser Back/Forward navigation strictly step-by-step inside the active portal:
 * 1) Closes the topmost open modal, drawer, preview, form, or expanded sidebar (1 at a time).
 * 2) Steps back 1 visited page at a time through tabStack (never skips or jumps out).
 * 3) Stops at the portal home instead of exiting the website.
 */
export function usePortalHistory<T extends string>({
  portal,
  activeTab,
  defaultTab,
  validTabs,
  onRestoreTab,
}: UsePortalHistoryOptions<T>): void {
  const initializedRef = useRef(false);
  const tabStackRef = useRef<T[]>([activeTab]);
  const currentTabRef = useRef<T>(activeTab);
  const isPoppingRef = useRef(false);
  const onRestoreTabRef = useRef(onRestoreTab);
  const validTabsRef = useRef(validTabs);

  currentTabRef.current = activeTab;
  activeTabValueRef = activeTab;
  onRestoreTabRef.current = onRestoreTab;
  validTabsRef.current = validTabs;

  useEffect(() => {
    if (typeof window === 'undefined') return;

    activePortalRef = portal;
    const initialTab = currentTabRef.current;
    tabStackRef.current =
      initialTab === defaultTab ? [defaultTab] : [defaultTab, initialTab];
    activeTabValueRef = initialTab;

    try {
      // Base guard sits behind the initial screen so pressing Back never exits the site.
      window.history.replaceState(
        { dokanosPortal: portal, tab: defaultTab, isGuard: true } satisfies PortalHistoryState,
        '',
        buildPortalHash(portal, defaultTab)
      );
      if (initialTab !== defaultTab) {
        window.history.pushState(
          { dokanosPortal: portal, tab: defaultTab } satisfies PortalHistoryState,
          '',
          buildPortalHash(portal, defaultTab)
        );
      }
      window.history.pushState(
        { dokanosPortal: portal, tab: initialTab } satisfies PortalHistoryState,
        '',
        buildPortalHash(portal, initialTab)
      );
    } catch {
      // Ignore restricted History API environments.
    }
    initializedRef.current = true;

    const handlePopState = () => {
      // 1) Pop strictly the topmost open overlay / form / drawer / modal.
      if (backLayerStack.length > 0) {
        const top = backLayerStack.pop();
        if (top) {
          top.onClose();
        }
        try {
          // Keep URL hash aligned to the active tab and keep guard intact.
          window.history.replaceState(
            { dokanosPortal: portal, tab: currentTabRef.current } satisfies PortalHistoryState,
            '',
            buildPortalHash(portal, currentTabRef.current)
          );
        } catch {
          // ignore
        }
        return;
      }

      // 2) No overlay open: step back exactly ONE page in tabStack.
      if (tabStackRef.current.length > 1) {
        const { nextTab, nextStack } = popTabFromStack(tabStackRef.current, defaultTab);
        const safeNext = validTabsRef.current.includes(nextTab as T)
          ? (nextTab as T)
          : defaultTab;
        tabStackRef.current = nextStack as T[];
        activeTabValueRef = safeNext;
        currentTabRef.current = safeNext;
        isPoppingRef.current = true;
        onRestoreTabRef.current(safeNext);
        try {
          window.history.replaceState(
            { dokanosPortal: portal, tab: safeNext } satisfies PortalHistoryState,
            '',
            buildPortalHash(portal, safeNext)
          );
          // Re-arm guard if we just stepped all the way back to the root entry.
          if (nextStack.length <= 1) {
            window.history.pushState(
              { dokanosPortal: portal, tab: safeNext } satisfies PortalHistoryState,
              '',
              buildPortalHash(portal, safeNext)
            );
          }
        } catch {
          // ignore
        }
        return;
      }

      // 3) Already at home/defaultTab: never exit the website; keep guard armed.
      if (currentTabRef.current !== defaultTab) {
        isPoppingRef.current = true;
        currentTabRef.current = defaultTab;
        activeTabValueRef = defaultTab;
        onRestoreTabRef.current(defaultTab);
      }
      try {
        window.history.replaceState(
          { dokanosPortal: portal, tab: defaultTab, isGuard: true } satisfies PortalHistoryState,
          '',
          buildPortalHash(portal, defaultTab)
        );
        window.history.pushState(
          { dokanosPortal: portal, tab: defaultTab } satisfies PortalHistoryState,
          '',
          buildPortalHash(portal, defaultTab)
        );
      } catch {
        // ignore
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      backLayerStack.length = 0;
      if (activePortalRef === portal) {
        activePortalRef = null;
      }
    };
  }, [portal, defaultTab]);

  // Record every in-app page navigation strictly 1 step at a time.
  useEffect(() => {
    if (typeof window === 'undefined' || !initializedRef.current) return;
    if (isPoppingRef.current) {
      isPoppingRef.current = false;
      return;
    }

    const prevTop = tabStackRef.current[tabStackRef.current.length - 1];
    if (prevTop === activeTab) return;

    tabStackRef.current = pushTabToStack(tabStackRef.current, activeTab) as T[];
    activeTabValueRef = activeTab;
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
