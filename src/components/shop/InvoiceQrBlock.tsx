import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { getQrVerificationCopy } from '../../lib/invoiceFormatting';
import { QrCodeImg } from '../BarcodeQr';

interface InvoiceQrBlockProps {
  value: string;
  lang: 'en' | 'bn';
  variant: 'modern' | 'classic' | 'thermal';
  size?: number;
}

/**
 * Displays a scannable encrypted verification QR code without exposing the raw
 * encrypted cipher string on the printed or displayed invoice.
 */
export const InvoiceQrBlock: React.FC<InvoiceQrBlockProps> = ({
  value,
  lang,
  variant,
  size,
}) => {
  const copy = getQrVerificationCopy(lang);
  const qrSize = size ?? (variant === 'thermal' ? 84 : 82);

  if (variant === 'thermal') {
    return (
      <div className="flex flex-col items-center gap-1.5 pt-2">
        <div className="bg-white p-1.5 border border-slate-300">
          <QrCodeImg value={value} size={qrSize} altText={copy.thermalCaption} />
        </div>
        <div className="text-[10px] font-medium text-slate-600 text-center">
          {copy.thermalCaption}
        </div>
      </div>
    );
  }

  if (variant === 'classic') {
    return (
      <div className="inline-flex items-center gap-3 p-2.5 border border-slate-400 bg-white">
        <div className="bg-white p-1 border border-slate-300 shrink-0">
          <QrCodeImg value={value} size={qrSize} altText={copy.title} />
        </div>
        <div className="space-y-1 pr-1">
          <div className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wide text-slate-900">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-800 shrink-0" />
            <span>{copy.title}</span>
          </div>
          <div className="text-[10px] text-slate-600 max-w-[130px] leading-snug">
            {copy.subtitle}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-3.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50/60">
      <div className="bg-white p-1.5 rounded-lg border border-slate-200/90 shrink-0">
        <QrCodeImg value={value} size={qrSize} altText={copy.title} />
      </div>
      <div className="space-y-1 pr-1.5">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <span>{copy.title}</span>
        </div>
        <div className="text-[11px] text-slate-500 max-w-[135px] leading-snug">
          {copy.subtitle}
        </div>
      </div>
    </div>
  );
};
