export type PrintPageMode = 'portrait' | 'landscape' | 'thermal' | 'barcode-thermal';

export interface PrintPageConfig {
  cssRule: string;
  bodyAttr: PrintPageMode;
}

/**
 * Computes the `@page` CSS rule for each document type so wide ERP tables
 * print cleanly in A4 landscape, invoices in A4 portrait, and POS slips on 80mm thermal rolls.
 */
export function buildPrintPageConfig(mode: PrintPageMode = 'portrait'): PrintPageConfig {
  switch (mode) {
    case 'landscape':
      return {
        bodyAttr: 'landscape',
        cssRule: '@page { size: A4 landscape; margin: 7mm; }',
      };
    case 'thermal':
      return {
        bodyAttr: 'thermal',
        cssRule: '@page { size: 80mm auto; margin: 2mm; }',
      };
    case 'barcode-thermal':
      return {
        bodyAttr: 'barcode-thermal',
        cssRule: '@page { size: auto; margin: 2mm; }',
      };
    case 'portrait':
    default:
      return {
        bodyAttr: 'portrait',
        cssRule: '@page { size: A4 portrait; margin: 8mm; }',
      };
  }
}

const DYNAMIC_STYLE_ID = 'dokanos-dynamic-print-page';
let activeCleanupTimer: number | null = null;
let activeAfterPrintHandler: (() => void) | null = null;

export function clearDynamicPrintMode(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (activeCleanupTimer !== null) {
    window.clearTimeout(activeCleanupTimer);
    activeCleanupTimer = null;
  }
  if (activeAfterPrintHandler) {
    window.removeEventListener('afterprint', activeAfterPrintHandler);
    activeAfterPrintHandler = null;
  }
  const styleEl = document.getElementById(DYNAMIC_STYLE_ID);
  if (styleEl && styleEl.parentNode) {
    styleEl.parentNode.removeChild(styleEl);
  }
  document.body.removeAttribute('data-print-mode');
}

export interface TriggerPrintOptions {
  mode?: PrintPageMode;
  onAfterPrint?: () => void;
}

/**
 * Applies the target `@page` orientation/size, triggers `window.print()` on the
 * next frame so the browser picks up the updated print stylesheet, and cleans up after printing.
 */
export function triggerPrint(options: TriggerPrintOptions = {}): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const { mode = 'portrait', onAfterPrint } = options;
  const config = buildPrintPageConfig(mode);

  clearDynamicPrintMode();

  const styleEl = document.createElement('style');
  styleEl.id = DYNAMIC_STYLE_ID;
  styleEl.setAttribute('media', 'print');
  styleEl.textContent = config.cssRule;
  document.head.appendChild(styleEl);
  document.body.setAttribute('data-print-mode', config.bodyAttr);

  const cleanup = () => {
    clearDynamicPrintMode();
    if (onAfterPrint) onAfterPrint();
  };

  activeAfterPrintHandler = cleanup;
  window.addEventListener('afterprint', cleanup, { once: true });

  // Double-rAF ensures React state updates and the injected @page rule flush before print preview opens.
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      try {
        window.print();
      } finally {
        // Fallback cleanup for browsers/iFrames that skip the `afterprint` event.
        activeCleanupTimer = window.setTimeout(cleanup, 120000);
      }
    });
  });
}
