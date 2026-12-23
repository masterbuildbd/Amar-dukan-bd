import React, { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { Camera, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';

export const BarcodeSvg: React.FC<{
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
}> = ({ value, height = 42, width = 1.6, fontSize = 11 }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        lineColor: '#0f172a',
        width,
        height,
        displayValue: true,
        fontSize,
        margin: 4,
      });
    } catch {
      // Fallback gracefully on invalid barcode input
    }
  }, [value, height, width, fontSize]);

  return <svg ref={svgRef} className="max-w-full" />;
};

export const QrCodeImg: React.FC<{
  value: string;
  size?: number;
  altText?: string;
  className?: string;
}> = ({ value, size = 96, altText = 'Verification QR code', className = '' }) => {
  const [src, setSrc] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!value) return;
    QRCode.toDataURL(value, {
      width: Math.max(size * 3, 240),
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!src) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`bg-slate-100 rounded border border-slate-200 ${className}`}
        aria-label={altText}
      />
    );
  }
  return (
    <img
      src={src}
      alt={altText}
      width={size}
      height={size}
      className={`block ${className}`}
    />
  );
};

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

export const BarcodeCameraModal: React.FC<{
  open: boolean;
  language: 'en' | 'bn';
  onClose: () => void;
  onDetected: (code: string) => void;
}> = ({ open, language, onClose, onDetected }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [camError, setCamError] = useState('');
  const [camActive, setCamActive] = useState(false);

  useEffect(() => {
    if (!open) return;
    setManualCode('');
    setCamError('');
    setCamActive(false);

    let stream: MediaStream | null = null;
    let rafId = 0;
    let cancelled = false;

    const startScanner = async () => {
      const detectorCtor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
        .BarcodeDetector;
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamError(
          language === 'bn'
            ? 'এই ব্রাউজারে ক্যামেরা অ্যাক্সেস নেই — নিচের বক্সে USB/Bluetooth স্ক্যানার দিয়ে স্ক্যান করুন।'
            : 'Camera access is unavailable in this browser view — scan with a USB/Bluetooth scanner or type below.'
        );
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCamActive(true);
        }

        if (!detectorCtor) {
          setCamError(
            language === 'bn'
              ? 'ব্রাউজারে লাইভ ক্যামেরা ডিকোডার নেই — USB/Bluetooth বারকোড স্ক্যানার দিয়ে স্ক্যান করুন অথবা নম্বর লিখুন।'
              : 'Live camera barcode decoding is not supported in this browser — use a USB/Bluetooth scanner or enter barcode below.'
          );
          return;
        }

        const detector = new detectorCtor({
          formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'qr_code'],
        });

        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          if (videoRef.current.readyState >= 2) {
            try {
              const found = await detector.detect(videoRef.current);
              const val = found.find((item) => item.rawValue)?.rawValue?.trim();
              if (val) {
                onDetected(val);
                onClose();
                return;
              }
            } catch {
              // Ignore frame decode error and continue scanning
            }
          }
          rafId = window.requestAnimationFrame(tick);
        };
        rafId = window.requestAnimationFrame(tick);
      } catch {
        setCamError(
          language === 'bn'
            ? 'ক্যামেরা চালু করা যায়নি — নিচের বক্সে বারকোড স্ক্যান বা টাইপ করুন।'
            : 'Camera permission unavailable — scan with USB/Bluetooth barcode gun or type below.'
        );
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open, language, onClose, onDetected]);

  if (!open) return null;

  return (
    <div className="erp-modal-overlay no-print">
      <div className="erp-modal-panel max-w-md space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              {language === 'bn' ? 'বারকোড / QR স্ক্যানার' : 'Barcode & QR Scanner'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-video flex items-center justify-center border border-slate-800">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-cover ${camActive ? 'block' : 'hidden'}`}
          />
          {!camActive && (
            <div className="text-center p-4 text-slate-400 text-xs space-y-1.5">
              <QrCode className="w-8 h-8 mx-auto text-emerald-500" />
              <div>
                {language === 'bn'
                  ? 'ক্যামেরা বা হার্ডওয়্যার বারকোড স্ক্যানার প্রস্তুত'
                  : 'Camera & Hardware Scanner Ready'}
              </div>
            </div>
          )}
          {camActive && (
            <div className="pointer-events-none absolute inset-6 border-2 border-emerald-400/70 rounded-lg" />
          )}
        </div>

        {camError && (
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
            {camError}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!manualCode.trim()) return;
            onDetected(manualCode.trim());
            onClose();
          }}
          className="space-y-2"
        >
          <label className="block text-xs font-medium text-slate-700">
            {language === 'bn'
              ? 'USB/Bluetooth স্ক্যানার বা বারকোড / প্রোডাক্ট নম্বর লিখুন'
              : 'USB / Bluetooth Scanner or Enter Barcode / Product #'}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              autoFocus
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={language === 'bn' ? 'বারকোড স্ক্যান করুন বা #001 লিখুন...' : 'Scan barcode or type #001...'}
              className="erp-input font-mono flex-1"
            />
            <button type="submit" className="erp-btn-primary">
              {language === 'bn' ? 'খুঁজুন' : 'Lookup'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
