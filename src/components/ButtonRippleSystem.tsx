import { useEffect } from 'react';

const INTERACTIVE_SELECTOR =
  'button:not(:disabled), [role="button"]:not([aria-disabled="true"]), a.erp-btn-primary, a.erp-btn-secondary, a.erp-btn-dark, a.erp-btn-danger';

function isLightColor(rgb: string): boolean {
  const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!match) return true;
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  const a = match[4] !== undefined ? Number(match[4]) : 1;
  // Transparent / very translucent backgrounds usually sit on light surfaces in this app
  if (a < 0.25) return true;
  // Relative luminance heuristic
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

function resolveRippleColor(el: HTMLElement): string {
  const styles = window.getComputedStyle(el);
  const bg = styles.backgroundColor;
  const textColor = styles.color;

  // Explicit danger / rose-toned buttons
  if (
    el.classList.contains('erp-btn-danger') ||
    el.className?.toString().includes('text-rose') ||
    el.className?.toString().includes('text-red')
  ) {
    return isLightColor(bg) ? 'rgba(225, 29, 72, 0.18)' : 'rgba(255, 255, 255, 0.34)';
  }

  // Dark / colored solid buttons (white/bright text)
  if (!isLightColor(bg) || isLightColor(textColor)) {
    return 'rgba(255, 255, 255, 0.32)';
  }

  // Emerald-tinted light buttons / active nav links
  if (
    el.className?.toString().includes('emerald') ||
    el.className?.toString().includes('teal')
  ) {
    return 'rgba(4, 120, 87, 0.16)';
  }

  // Default crisp slate ink ripple for light/neutral buttons
  return 'rgba(15, 23, 42, 0.11)';
}

function spawnRipple(el: HTMLElement, clientX: number, clientY: number) {
  if (
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }

  // Never animate disabled or print-hidden buttons during print
  if ((el as HTMLButtonElement).disabled) return;

  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  let layer = document.getElementById('global-btn-ripple-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'global-btn-ripple-layer';
    layer.className = 'no-print';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.position = 'fixed';
    layer.style.inset = '0';
    layer.style.pointerEvents = 'none';
    layer.style.zIndex = '9999';
    layer.style.overflow = 'hidden';
    document.body.appendChild(layer);
  }

  const computed = window.getComputedStyle(el);

  // Clip container mirrors the exact button bounds & corner radius
  // so we never mutate React-managed button children or cause layout shifts.
  const clip = document.createElement('span');
  clip.className = 'global-btn-ripple-clip';
  clip.style.left = `${rect.left}px`;
  clip.style.top = `${rect.top}px`;
  clip.style.width = `${rect.width}px`;
  clip.style.height = `${rect.height}px`;
  clip.style.borderRadius = computed.borderRadius || '8px';

  const wave = document.createElement('span');
  wave.className = 'global-btn-ripple-wave';

  const size = Math.max(rect.width, rect.height) * 2.15;
  const x = clientX - rect.left - size / 2;
  const y = clientY - rect.top - size / 2;

  wave.style.width = `${size}px`;
  wave.style.height = `${size}px`;
  wave.style.left = `${x}px`;
  wave.style.top = `${y}px`;
  wave.style.backgroundColor = resolveRippleColor(el);

  clip.appendChild(wave);
  layer.appendChild(clip);

  // Subtle tactile pulse class on the button itself (pure compositor transform)
  el.classList.remove('btn-click-pulse');
  // Force reflow only when re-triggering rapid consecutive clicks on the same button
  void el.offsetWidth;
  el.classList.add('btn-click-pulse');

  const cleanup = () => {
    clip.remove();
    el.classList.remove('btn-click-pulse');
  };

  const timer = window.setTimeout(cleanup, 520);
  wave.addEventListener(
    'animationend',
    () => {
      window.clearTimeout(timer);
      cleanup();
    },
    { once: true }
  );
}

/**
 * Mounts once at the app root to deliver responsive, compositor-only ripple waves
 * and tactile click feedback across every button in the entire application
 * (including portals, modals, drawers, sidebar nav, print previews, and tables).
 */
export function ButtonRippleSystem() {
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      const target = event.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function') return;
      const btn = target.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      if (!btn) return;
      spawnRipple(btn, event.clientX, event.clientY);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const active = document.activeElement as HTMLElement | null;
      if (!active || !active.matches(INTERACTIVE_SELECTOR)) return;
      const rect = active.getBoundingClientRect();
      spawnRipple(active, rect.left + rect.width / 2, rect.top + rect.height / 2);
    };

    document.addEventListener('pointerdown', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleKeyDown, { passive: true });

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      const existing = document.getElementById('global-btn-ripple-layer');
      if (existing) existing.remove();
    };
  }, []);

  return null;
}
