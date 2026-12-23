/**
 * Pure formatting helpers shared across Sales, Document, Transfer, and PDF invoices.
 * Keeps currency-in-words, status labels, and QR verification copy consistent.
 */

const EN_ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const EN_TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function convertBelowHundredEn(num: number): string {
  if (num < 20) return EN_ONES[num];
  const ten = Math.floor(num / 10);
  const one = num % 10;
  return `${EN_TENS[ten]}${one ? ` ${EN_ONES[one]}` : ''}`;
}

function convertBelowThousandEn(num: number): string {
  const hundred = Math.floor(num / 100);
  const rest = num % 100;
  if (hundred && rest) {
    return `${EN_ONES[hundred]} Hundred ${convertBelowHundredEn(rest)}`;
  }
  if (hundred) return `${EN_ONES[hundred]} Hundred`;
  return convertBelowHundredEn(rest);
}

/**
 * Formats an amount using South Asian (Crore / Lakh / Thousand) grouping in English words.
 */
export function numberToWordsSouthAsianEn(value: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(value) ? value : 0));
  if (safe === 0) return 'Zero';

  const parts: string[] = [];
  const crore = Math.floor(safe / 10000000);
  const lakh = Math.floor((safe % 10000000) / 100000);
  const thousand = Math.floor((safe % 100000) / 1000);
  const rest = safe % 1000;

  if (crore > 0) {
    parts.push(`${numberToWordsSouthAsianEn(crore)} Crore`);
  }
  if (lakh > 0) {
    parts.push(`${convertBelowHundredEn(lakh)} Lakh`);
  }
  if (thousand > 0) {
    parts.push(`${convertBelowHundredEn(thousand)} Thousand`);
  }
  if (rest > 0) {
    parts.push(convertBelowThousandEn(rest));
  }
  return parts.join(' ');
}

export function amountToInvoiceWords(amount: number, lang: 'en' | 'bn' = 'en'): string {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const taka = Math.floor(safe);
  const poisha = Math.round((safe - taka) * 100);
  const adjustedTaka = poisha === 100 ? taka + 1 : taka;
  const adjustedPoisha = poisha === 100 ? 0 : poisha;

  if (lang === 'bn') {
    const formatted = adjustedTaka.toLocaleString('en-IN');
    if (adjustedPoisha > 0) {
      return `${formatted} টাকা ${adjustedPoisha} পয়সা মাত্র`;
    }
    return `${formatted} টাকা মাত্র`;
  }

  const takaWords = numberToWordsSouthAsianEn(adjustedTaka);
  if (adjustedPoisha > 0) {
    return `${takaWords} Taka and ${convertBelowHundredEn(adjustedPoisha)} Poisha Only`;
  }
  return `${takaWords} Taka Only`;
}

export function formatInvoicePaymentStatus(
  status: string,
  lang: 'en' | 'bn' = 'en'
): { label: string; toneClass: string } {
  const normalized = (status || '').toLowerCase();
  if (normalized === 'paid') {
    return {
      label: lang === 'bn' ? 'পরিশোধিত' : 'Paid in Full',
      toneClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    };
  }
  if (normalized === 'partial' || normalized === 'partially_received') {
    return {
      label: lang === 'bn' ? 'আংশিক পরিশোধিত' : 'Partially Paid',
      toneClass: 'text-amber-800 bg-amber-50 border-amber-200',
    };
  }
  if (normalized === 'due' || normalized === 'unpaid') {
    return {
      label: lang === 'bn' ? 'বাকি' : 'Payment Due',
      toneClass: 'text-rose-800 bg-rose-50 border-rose-200',
    };
  }
  if (normalized === 'cancelled') {
    return {
      label: lang === 'bn' ? 'বাতিল' : 'Cancelled',
      toneClass: 'text-rose-700 bg-rose-50 border-rose-200',
    };
  }
  return {
    label: status.replace(/_/g, ' '),
    toneClass: 'text-slate-700 bg-slate-100 border-slate-200',
  };
}

export function getQrVerificationCopy(lang: 'en' | 'bn' = 'en'): {
  title: string;
  subtitle: string;
  thermalCaption: string;
} {
  if (lang === 'bn') {
    return {
      title: 'স্ক্যান করে যাচাই করুন',
      subtitle: 'এনক্রিপ্টেড ডিজিটাল প্রমাণপত্র',
      thermalCaption: 'ইনভয়েস যাচাই করতে স্ক্যান করুন',
    };
  }
  return {
    title: 'Scan to Verify',
    subtitle: 'Digital authenticity QR',
    thermalCaption: 'Scan QR to verify receipt',
  };
}
