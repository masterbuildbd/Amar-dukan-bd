import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { Customer, Sale, Shop } from '../types';
import { getSaleEncryptedCode } from './invoiceCrypto';
import { formatBDDate, formatBDT } from './i18n';
import { amountToInvoiceWords, getQrVerificationCopy } from './invoiceFormatting';

export function exportRowsToExcel(
  rows: Record<string, string | number | boolean | null | undefined>[],
  sheetName: string,
  fileName: string
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${fileName}.xlsx`);
}

export function exportJsonBackup(data: unknown, fileName: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function normalizeWhatsAppNumber(mobile: string): string {
  let cleaned = mobile.replace(/[^\d]/g, '');
  if (cleaned.startsWith('01') && cleaned.length === 11) {
    cleaned = `88${cleaned}`;
  }
  return cleaned;
}

export function buildWhatsAppInvoiceUrl(
  mobile: string,
  shopName: string,
  invoiceNumber: string,
  customerName: string,
  totalAmount: number,
  paidAmount: number,
  dueAmount: number,
  _encryptedCode?: string
): string {
  const cleaned = normalizeWhatsAppNumber(mobile);
  const lines = [
    `*${shopName}*`,
    `Invoice: ${invoiceNumber}`,
    `Customer: ${customerName}`,
    `Total: ৳${totalAmount.toFixed(2)}`,
    `Paid: ৳${paidAmount.toFixed(2)}`,
    `Current Due: ৳${dueAmount.toFixed(2)}`,
    `Invoice PDF (${invoiceNumber}.pdf) includes a scannable verification QR code. Thank you for your business.`,
  ];
  return `https://wa.me/${cleaned}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export interface InvoicePdfOptions {
  lang?: 'en' | 'bn';
  title?: string;
  footer?: string;
  signatory?: string;
  showQr?: boolean;
  template?: 'modern' | 'classic' | 'thermal';
}

async function loadImageSafe(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = String(text || '').split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export async function generateInvoicePdfBlob(
  sale: Sale,
  shop: Shop,
  customer?: Customer,
  options: InvoicePdfOptions = {}
): Promise<{ blob: Blob; fileName: string; encryptedCode: string }> {
  const lang = options.lang || 'en';
  const encryptedCode = getSaleEncryptedCode(sale, shop.shopCode);
  const showQr = options.showQr !== false;

  const width = 1240;
  const padding = 72;
  const contentWidth = width - padding * 2;
  const rowHeight = 52;
  const itemRowsCount = Math.max(1, sale.items.length);
  const extraHeight = Math.max(0, (itemRowsCount - 8) * rowHeight);
  const height = Math.max(1754, 1520 + extraHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize PDF canvas renderer');

  const isClassic = options.template === 'classic';
  const fontSans = `'Plus Jakarta Sans', 'Noto Sans Bengali', system-ui, sans-serif`;
  const fontSerif = `'Playfair Display', 'Noto Sans Bengali', Georgia, serif`;
  const fontMono = `'IBM Plex Mono', monospace`;

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  if (isClassic) {
    // Double-ruled formal classic stationery border
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, width - 64, height - 64);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(42, 42, width - 84, height - 84);
  } else {
    // Modern top signature gradient bar
    const grad = ctx.createLinearGradient(0, 0, width, 0);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.65, '#1e293b');
    grad.addColorStop(1, '#047857');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, 18);
  }

  let y = 76;

  // Shop header
  const logoImg = await loadImageSafe(shop.logoUrl);
  let textStartX = padding;
  if (logoImg) {
    ctx.save();
    ctx.drawImage(logoImg, padding, y - 8, 86, 86);
    ctx.restore();
    textStartX = padding + 106;
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = `700 ${isClassic ? 36 : 34}px ${isClassic ? fontSerif : fontSans}`;
  ctx.fillText(shop.name, textStartX, y + 22);

  ctx.fillStyle = isClassic ? '#475569' : '#047857';
  ctx.font = `${isClassic ? 'italic 500' : '500'} 19px ${isClassic ? fontSerif : fontSans}`;
  if (shop.invoiceHeader) {
    ctx.fillText(shop.invoiceHeader, textStartX, y + 52);
  }
  ctx.fillStyle = '#64748b';
  ctx.font = `400 17px ${fontSans}`;
  ctx.fillText(`${shop.address || ''} · ${shop.mobile || ''}`, textStartX, y + 80);

  // Invoice badge & number right-aligned
  const defaultTitle = sale.isReturn
    ? lang === 'bn'
      ? 'বিক্রয় রিটার্ন ইনভয়েস'
      : 'SALES RETURN INVOICE'
    : lang === 'bn'
      ? 'বিক্রয় ইনভয়েস'
      : 'SALES INVOICE';
  const titleText = isClassic
    ? options.title || sale.customTitle || defaultTitle
    : (options.title || sale.customTitle || defaultTitle).toUpperCase();

  ctx.textAlign = 'right';
  ctx.fillStyle = isClassic ? '#0f172a' : '#047857';
  ctx.font = `700 ${isClassic ? 28 : 17}px ${isClassic ? fontSerif : fontSans}`;
  ctx.fillText(titleText, width - padding, y + 16);

  ctx.fillStyle = '#0f172a';
  ctx.font = `700 26px ${fontMono}`;
  ctx.fillText(sale.invoiceNumber, width - padding, y + 50);

  ctx.fillStyle = '#64748b';
  ctx.font = `500 18px ${fontMono}`;
  ctx.fillText(formatBDDate(sale.date, lang), width - padding, y + 78);
  ctx.textAlign = 'left';

  y += 126;

  // Divider
  if (isClassic) {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(padding, y);
    ctx.lineTo(width - padding, y);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padding, y + 6);
    ctx.lineTo(width - padding, y + 6);
    ctx.stroke();
    y += 32;
  } else {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padding, y);
    ctx.lineTo(width - padding, y);
    ctx.stroke();
    y += 28;
  }

  // Customer & Billing Info Box
  const custBoxHeight = 148;
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.fillRect(padding, y, contentWidth, custBoxHeight);
  ctx.strokeRect(padding, y, contentWidth, custBoxHeight);

  const custMobile = sale.customerMobile || customer?.mobile || '';
  const custVillage = customer?.villageAddress || sale.customerAddress || customer?.address || '';
  const custCode = sale.customerCode || customer?.customerCode || '';

  ctx.fillStyle = '#64748b';
  ctx.font = `600 16px ${fontSans}`;
  ctx.fillText(lang === 'bn' ? 'ক্রেতার বিবরণ' : 'BILL TO / CUSTOMER DETAILS', padding + 22, y + 32);

  ctx.fillStyle = '#0f172a';
  ctx.font = `700 24px ${fontSans}`;
  ctx.fillText(
    `${sale.customerName}${custCode ? ` (${custCode})` : ''}`,
    padding + 22,
    y + 66
  );

  ctx.fillStyle = '#334155';
  ctx.font = `500 18px ${fontSans}`;
  if (custMobile) {
    ctx.fillText(`${lang === 'bn' ? 'মোবাইল:' : 'Phone:'} ${custMobile}`, padding + 22, y + 98);
  }
  if (custVillage) {
    const addrLines = wrapCanvasText(ctx, `${lang === 'bn' ? 'ঠিকানা:' : 'Location:'} ${custVillage}`, 560);
    ctx.fillText(addrLines[0], padding + 22, y + 126);
  }

  // Right side payment summary
  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';
  ctx.font = `500 18px ${fontSans}`;
  ctx.fillText(
    `${lang === 'bn' ? 'পেমেন্ট মাধ্যম:' : 'Payment:'} ${sale.paymentMethod}`,
    width - padding - 22,
    y + 42
  );
  ctx.fillText(
    `${lang === 'bn' ? 'অবস্থা:' : 'Status:'} ${sale.paymentStatus.toUpperCase()}`,
    width - padding - 22,
    y + 74
  );
  ctx.fillStyle = '#64748b';
  ctx.fillText(
    `${lang === 'bn' ? 'ক্যাশিয়ার:' : 'Cashier:'} ${sale.cashierName}`,
    width - padding - 22,
    y + 106
  );
  ctx.textAlign = 'left';

  y += custBoxHeight + 34;

  // Items Table Header
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(padding, y, contentWidth, 48);

  ctx.fillStyle = '#ffffff';
  ctx.font = `600 18px ${fontSans}`;
  ctx.fillText('#', padding + 16, y + 31);
  ctx.fillText(lang === 'bn' ? 'পণ্যের বিবরণ' : 'Item Description', padding + 64, y + 31);
  ctx.textAlign = 'right';
  ctx.fillText(lang === 'bn' ? 'পরিমাণ' : 'Qty / Unit', width - padding - 360, y + 31);
  ctx.fillText(lang === 'bn' ? 'দর' : 'Unit Rate', width - padding - 180, y + 31);
  ctx.fillText(lang === 'bn' ? 'মোট' : 'Total', width - padding - 18, y + 31);
  ctx.textAlign = 'left';

  y += 48;

  // Table Rows
  sale.items.forEach((item, idx) => {
    if (idx % 2 === 1) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(padding, y, contentWidth, rowHeight);
    }
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padding, y + rowHeight);
    ctx.lineTo(width - padding, y + rowHeight);
    ctx.stroke();

    const itemName = lang === 'bn' ? item.productNameBn || item.productNameEn : item.productNameEn;
    ctx.fillStyle = '#64748b';
    ctx.font = `500 17px ${fontMono}`;
    ctx.fillText(String(idx + 1), padding + 16, y + 33);

    ctx.fillStyle = '#0f172a';
    ctx.font = `600 19px ${fontSans}`;
    const clippedName = itemName.length > 42 ? `${itemName.slice(0, 41)}…` : itemName;
    ctx.fillText(clippedName, padding + 64, y + 33);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#334155';
    ctx.font = `500 18px ${fontMono}`;
    ctx.fillText(`${item.qty} ${item.unit}`, width - padding - 360, y + 33);
    ctx.fillText(formatBDT(item.unitPrice, lang), width - padding - 180, y + 33);

    ctx.fillStyle = '#0f172a';
    ctx.font = `700 19px ${fontMono}`;
    ctx.fillText(formatBDT(item.lineTotal, lang), width - padding - 18, y + 33);
    ctx.textAlign = 'left';

    y += rowHeight;
  });

  y += 38;

  // Bottom Section: Clean Scannable QR + Amount in Words on Left, Totals on Right
  const qrCopy = getQrVerificationCopy(lang);
  const words = amountToInvoiceWords(sale.totalAmount, lang);

  if (showQr) {
    try {
      const qrDataUrl = await QRCode.toDataURL(encryptedCode, {
        width: 300,
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' },
        errorCorrectionLevel: 'M',
      });
      const qrImg = await loadImageSafe(qrDataUrl);
      ctx.fillStyle = isClassic ? '#ffffff' : '#f8fafc';
      ctx.strokeStyle = isClassic ? '#94a3b8' : '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.fillRect(padding, y, 470, 156);
      ctx.strokeRect(padding, y, 470, 156);

      if (qrImg) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(padding + 16, y + 16, 124, 124);
        ctx.strokeStyle = '#cbd5e1';
        ctx.strokeRect(padding + 16, y + 16, 124, 124);
        ctx.drawImage(qrImg, padding + 22, y + 22, 112, 112);
      }

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 18px ${fontSans}`;
      ctx.fillText(qrCopy.title, padding + 160, y + 66);
      ctx.fillStyle = '#64748b';
      ctx.font = `500 15px ${fontSans}`;
      ctx.fillText(qrCopy.subtitle, padding + 160, y + 94);
    } catch {
      // Ignore QR draw error gracefully
    }
  }

  const wordsY = showQr ? y + 196 : y + 12;
  ctx.fillStyle = '#64748b';
  ctx.font = `600 14px ${fontSans}`;
  ctx.fillText(lang === 'bn' ? 'কথায় মোট পরিমাণ' : 'AMOUNT IN WORDS', padding, wordsY);
  ctx.fillStyle = '#1e293b';
  ctx.font = `italic 500 17px ${isClassic ? fontSerif : fontSans}`;
  const wordLines = wrapCanvasText(ctx, words, 480);
  wordLines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, padding, wordsY + 26 + idx * 24);
  });

  // Totals Column
  const totalsX = width - padding - 390;
  const totalsWidth = 390;
  let ty = y + 10;

  const drawTotalRow = (label: string, val: string, color = '#334155', bold = false, topBorder = false) => {
    if (topBorder) {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(totalsX, ty - 18);
      ctx.lineTo(totalsX + totalsWidth, ty - 18);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.font = `${bold ? '700' : '500'} ${bold ? 22 : 18}px ${fontSans}`;
    ctx.fillText(label, totalsX, ty);
    ctx.textAlign = 'right';
    ctx.font = `${bold ? '700' : '600'} ${bold ? 23 : 18}px ${fontMono}`;
    ctx.fillText(val, totalsX + totalsWidth, ty);
    ctx.textAlign = 'left';
    ty += bold ? 38 : 32;
  };

  drawTotalRow(lang === 'bn' ? 'সাবটোটাল' : 'Subtotal', formatBDT(sale.subtotal, lang));
  if (sale.discount > 0) {
    drawTotalRow(lang === 'bn' ? 'ছাড়' : 'Discount', `-${formatBDT(sale.discount, lang)}`);
  }
  if (sale.vatAmount > 0) {
    drawTotalRow(`VAT (${sale.vatPercent}%)`, formatBDT(sale.vatAmount, lang));
  }
  if (sale.deliveryCharge > 0) {
    drawTotalRow(lang === 'bn' ? 'ডেলিভারি' : 'Delivery', formatBDT(sale.deliveryCharge, lang));
  }
  ty += 6;
  drawTotalRow(lang === 'bn' ? 'সর্বমোট' : 'Total Amount', formatBDT(sale.totalAmount, lang), '#0f172a', true, true);
  drawTotalRow(lang === 'bn' ? 'পরিশোধিত' : 'Paid Amount', formatBDT(sale.paidAmount, lang), '#047857');
  drawTotalRow(lang === 'bn' ? 'পূর্বের বাকি' : 'Previous Due', formatBDT(sale.previousDue, lang), '#64748b');
  drawTotalRow(lang === 'bn' ? 'বর্তমান বাকি' : 'Current Due', formatBDT(sale.currentDue, lang), '#b45309', true);

  // Footer & Signature
  const footerY = height - 110;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padding, footerY - 30);
  ctx.lineTo(width - padding, footerY - 30);
  ctx.stroke();

  const footerText = options.footer || sale.customFooter || shop.invoiceFooter || '';
  const signatoryText = options.signatory || sale.customSignatory || shop.invoiceSignature || 'Authorized Signatory';

  ctx.fillStyle = '#64748b';
  ctx.font = `400 16px ${fontSans}`;
  const footerLines = wrapCanvasText(ctx, footerText, 640);
  footerLines.slice(0, 2).forEach((line, i) => {
    ctx.fillText(line, padding, footerY + i * 24);
  });

  ctx.strokeStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(width - padding - 240, footerY - 4);
  ctx.lineTo(width - padding, footerY - 4);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = `600 17px ${fontSans}`;
  ctx.fillText(signatoryText, width - padding - 120, footerY + 22);
  ctx.textAlign = 'left';

  // Convert canvas into PDF document
  const imgData = canvas.toDataURL('image/jpeg', 0.92);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });
  const pdfW = pdf.internal.pageSize.getWidth();
  const pdfH = (height * pdfW) / width;
  const pageH = pdf.internal.pageSize.getHeight();

  if (pdfH <= pageH) {
    pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH);
  } else {
    let remaining = pdfH;
    let position = 0;
    while (remaining > 0) {
      pdf.addImage(imgData, 'JPEG', 0, position, pdfW, pdfH);
      remaining -= pageH;
      position -= pageH;
      if (remaining > 5) pdf.addPage();
    }
  }

  const fileName = `${sale.invoiceNumber.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`;
  const blob = pdf.output('blob');
  return { blob, fileName, encryptedCode };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadInvoicePdf(
  sale: Sale,
  shop: Shop,
  customer?: Customer,
  options: InvoicePdfOptions = {}
): Promise<{ fileName: string; encryptedCode: string }> {
  const { blob, fileName, encryptedCode } = await generateInvoicePdfBlob(sale, shop, customer, options);
  triggerBlobDownload(blob, fileName);
  return { fileName, encryptedCode };
}

export async function shareInvoiceWithPdf(
  sale: Sale,
  shop: Shop,
  customer?: Customer,
  options: InvoicePdfOptions = {}
): Promise<'shared_file' | 'shared_text' | 'downloaded'> {
  const { blob, fileName } = await generateInvoicePdfBlob(sale, shop, customer, options);
  const pdfFile = new File([blob], fileName, { type: 'application/pdf' });
  const text = `${shop.name}\nInvoice: ${sale.invoiceNumber}\nCustomer: ${sale.customerName}\nTotal: ৳${sale.totalAmount.toFixed(2)}\nPaid: ৳${sale.paidAmount.toFixed(2)}\nDue: ৳${sale.currentDue.toFixed(2)}\nScan QR on the PDF to verify.`;

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          title: `Invoice ${sale.invoiceNumber}`,
          text,
          files: [pdfFile],
        });
        return 'shared_file';
      }
      await navigator.share({
        title: `Invoice ${sale.invoiceNumber}`,
        text,
      });
      triggerBlobDownload(blob, fileName);
      return 'shared_text';
    } catch {
      // Fall back to downloading PDF
    }
  }

  triggerBlobDownload(blob, fileName);
  return 'downloaded';
}

export async function sendWhatsAppWithAutoPdf(
  mobile: string,
  sale: Sale,
  shop: Shop,
  customer?: Customer,
  options: InvoicePdfOptions = {}
): Promise<{ fileName: string; encryptedCode: string; whatsappUrl: string }> {
  const { blob, fileName, encryptedCode } = await generateInvoicePdfBlob(sale, shop, customer, options);
  const pdfFile = new File([blob], fileName, { type: 'application/pdf' });
  const whatsappUrl = buildWhatsAppInvoiceUrl(
    mobile,
    shop.name,
    sale.invoiceNumber,
    sale.customerName,
    sale.totalAmount,
    sale.paidAmount,
    sale.currentDue,
    encryptedCode
  );

  // Download the real PDF invoice automatically so it is ready immediately
  triggerBlobDownload(blob, fileName);

  // On mobile devices supporting Web Share with PDF attachment, also try native share if possible
  if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [pdfFile] })) {
    try {
      await navigator.share({
        title: `Invoice ${sale.invoiceNumber}`,
        text: `${shop.name} - Invoice ${sale.invoiceNumber} (Total ৳${sale.totalAmount.toFixed(2)}, Due ৳${sale.currentDue.toFixed(2)})`,
        files: [pdfFile],
      });
      return { fileName, encryptedCode, whatsappUrl };
    } catch {
      // User dismissed native share or unsupported; fall through to wa.me link
    }
  }

  // Trigger WhatsApp chat via anchor element without using window.open
  const link = document.createElement('a');
  link.href = whatsappUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return { fileName, encryptedCode, whatsappUrl };
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 480,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function readDocumentFileToDataUrl(
  file: File,
  maxBytes = 1500000
): Promise<string> {
  if (file.type.startsWith('image/')) {
    return compressImageFileToDataUrl(file, 960, 0.78);
  }
  if (file.size > maxBytes) {
    throw new Error('File exceeds 1.5 MB limit. Please upload a smaller image or PDF.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}
