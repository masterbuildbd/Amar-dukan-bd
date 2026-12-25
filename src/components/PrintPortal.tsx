import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

let openPrintPortalCount = 0;

function syncBodyPrintModalClass() {
  if (typeof document === 'undefined') return;
  if (openPrintPortalCount > 0) {
    document.body.classList.add('has-print-modal');
  } else {
    document.body.classList.remove('has-print-modal');
  }
}

interface PrintPortalProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Renders printable modals directly under `document.body` so `@media print`
 * can cleanly hide `#root` (zero background dashboard bleed, zero blank trailing pages,
 * zero ancestor overflow/max-width clipping).
 */
export const PrintPortal: React.FC<PrintPortalProps> = ({ children, className = '' }) => {
  useEffect(() => {
    openPrintPortalCount += 1;
    syncBodyPrintModalClass();
    return () => {
      openPrintPortalCount = Math.max(0, openPrintPortalCount - 1);
      syncBodyPrintModalClass();
    };
  }, []);

  if (typeof document === 'undefined') {
    return <div className={`print-portal-root ${className}`.trim()}>{children}</div>;
  }

  return createPortal(
    <div className={`print-portal-root ${className}`.trim()}>{children}</div>,
    document.body
  );
};
