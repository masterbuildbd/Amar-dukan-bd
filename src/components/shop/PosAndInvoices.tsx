import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FileText,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  QrCode,
  Save,
  Search,
  Share2,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Trash2,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatShopMoney, getShopTaxConfig } from '../../lib/countryTax';
import {
  downloadInvoicePdf,
  exportRowsToExcel,
  sendWhatsAppWithAutoPdf,
  shareInvoiceWithPdf,
} from '../../lib/exportUtils';
import {
  executePosSaleTransaction,
  logShopActivity,
  makeId,
  upsertShopSubdoc,
} from '../../lib/firestoreService';
import { formatBDDate, formatBDT, todayISO } from '../../lib/i18n';
import {
  decryptInvoiceQrPayload,
  findSaleByEncryptedQuery,
  getSaleEncryptedCode,
  isForeignShopQrQuery,
} from '../../lib/invoiceCrypto';
import {
  doesProductBelongToCatalog,
  findProductByScanQuery,
  formatProductNumber,
  inferShopCatalogKey,
} from '../../lib/shopCatalogTemplates';
import { isProductAllowedInModule } from '../../lib/shopModules';
import {
  calculatePriceForUnit,
  convertToBaseQty,
  getEffectiveUnitConversions,
} from '../../lib/units';
import {
  amountToInvoiceWords,
  formatInvoicePaymentStatus,
} from '../../lib/invoiceFormatting';
import { triggerPrint } from '../../lib/printUtils';
import { useBackLayer } from '../../lib/usePortalHistory';
import { Customer, PaymentMethod, Product, Sale, SaleItem } from '../../types';
import { BarcodeCameraModal } from '../BarcodeQr';
import { PrintPortal } from '../PrintPortal';
import { InvoiceQrBlock } from './InvoiceQrBlock';

interface CartRow {
  product: Product;
  qty: number;
  qtyText?: string;
  unit: string;
  unitPrice: number;
}

export const PosAndInvoices: React.FC<{ initialSubTab?: 'pos' | 'invoices' }> = ({
  initialSubTab = 'pos',
}) => {
  const { activeShopData, session, language, refreshActiveShop } = useApp();
  const [subTab, setSubTab] = useState<'pos' | 'invoices'>(initialSubTab);

  // POS State
  const [searchTerm, setSearchTerm] = useState('');
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [scanInput, setScanInput] = useState('');
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [lastScannedBanner, setLastScannedBanner] = useState<{
    productNumber: string;
    nameEn: string;
    nameBn: string;
    price: number;
    baseUnit: string;
  } | null>(null);
  const [cart, setCart] = useState<CartRow[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('walkin');
  const [customerQuery, setCustomerQuery] = useState<string>('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState<boolean>(false);
  const [walkinMobile, setWalkinMobile] = useState<string>('');
  const [walkinAddress, setWalkinAddress] = useState<string>('');
  const [savingCustomer, setSavingCustomer] = useState<boolean>(false);
  const [discount, setDiscount] = useState<number>(0);
  const [vatPercent, setVatPercent] = useState<number>(() =>
    getShopTaxConfig(activeShopData?.shop).taxRate
  );
  const [deliveryCharge, setDeliveryCharge] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paidAmountInput, setPaidAmountInput] = useState<string>('');
  const [isReturn, setIsReturn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Invoice Viewer / Print / PDF / WhatsApp Modal
  const [previewSale, setPreviewSale] = useState<Sale | null>(null);
  useBackLayer(showCameraScanner, () => setShowCameraScanner(false));
  useBackLayer(Boolean(previewSale), () => setPreviewSale(null));
  const [invoiceLang, setInvoiceLang] = useState<'en' | 'bn'>(language);
  const [invoiceTemplate, setInvoiceTemplate] = useState<'modern' | 'classic' | 'thermal'>(
    activeShopData?.shop?.invoiceTemplate || 'modern'
  );
  const [showCustomDrawer, setShowCustomDrawer] = useState(false);
  const [customInvTitle, setCustomInvTitle] = useState('');
  const [customInvFooter, setCustomInvFooter] = useState('');
  const [customInvSignatory, setCustomInvSignatory] = useState('');
  const [showInvQr, setShowInvQr] = useState(true);
  const [invSearch, setInvSearch] = useState('');
  const [modalActionNotice, setModalActionNotice] = useState('');
  const [modalBusy, setModalBusy] = useState(false);

  const shop = activeShopData?.shop;
  const shopCatalogKey = inferShopCatalogKey(shop);
  const products = activeShopData?.products || [];
  const customers = activeShopData?.customers || [];
  const sales = activeShopData?.sales || [];

  const posEligible = useMemo(
    () =>
      products.filter(
        (p) =>
          doesProductBelongToCatalog(p, shopCatalogKey) &&
          isProductAllowedInModule(p, shop, 'pos')
      ),
    [products, shop, shopCatalogKey]
  );

  const scanLiveMatch = useMemo(
    () => findProductByScanQuery(posEligible, scanInput),
    [posEligible, scanInput]
  );

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return posEligible;
    const numQuery = q.replace(/^#/, '');
    return posEligible.filter(
      (p) =>
        (p.nameEn || '').toLowerCase().includes(q) ||
        (p.nameBn || '').toLowerCase().includes(q) ||
        (p.code || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.productNumber || '').toLowerCase().includes(numQuery) ||
        (p.category || '').toLowerCase().includes(q)
    );
  }, [posEligible, searchTerm]);

  const subtotal = useMemo(
    () => cart.reduce((acc, row) => acc + row.qty * row.unitPrice, 0),
    [cart]
  );

  const matchedCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers
      .filter(
        (c) =>
          (c.name || '').toLowerCase().includes(q) ||
          (c.mobile || '').toLowerCase().includes(q) ||
          (c.whatsapp || '').toLowerCase().includes(q) ||
          (c.customerCode || '').toLowerCase().includes(q) ||
          (c.villageAddress || '').toLowerCase().includes(q) ||
          (c.address || '').toLowerCase().includes(q) ||
          (c.nidNumber || '').toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [customers, customerQuery]);

  const encryptedMatch = useMemo(() => {
    if (!shop || !invSearch.trim()) return null;
    return findSaleByEncryptedQuery(sales, shop.shopCode, invSearch);
  }, [sales, shop, invSearch]);

  const foreignQrBlocked = useMemo(() => {
    if (!shop || !invSearch.trim()) return false;
    return isForeignShopQrQuery(invSearch, shop.shopCode);
  }, [shop, invSearch]);

  const filteredInvoices = useMemo(() => {
    const q = invSearch.trim().toLowerCase();
    const sorted = [...sales]
      .filter((s) => !shop || !s.shopId || s.shopId === shop.id)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    if (!q) return sorted;

    if (foreignQrBlocked) {
      return [];
    }

    if (encryptedMatch) {
      return [encryptedMatch.sale];
    }

    const decrypted = decryptInvoiceQrPayload(invSearch.trim());
    if (decrypted) {
      if (shop && decrypted.s.trim().toUpperCase() !== shop.shopCode.trim().toUpperCase()) {
        return [];
      }
      return sorted.filter(
        (s) => (s.invoiceNumber || '').toLowerCase() === (decrypted.i || '').toLowerCase()
      );
    }

    return sorted.filter((s) => {
      const encCode = shop ? getSaleEncryptedCode(s, shop.shopCode).toLowerCase() : '';
      return (
        (s.invoiceNumber || '').toLowerCase().includes(q) ||
        (s.customerName || '').toLowerCase().includes(q) ||
        (s.customerMobile || '').toLowerCase().includes(q) ||
        (s.customerCode || '').toLowerCase().includes(q) ||
        (s.customerAddress || '').toLowerCase().includes(q) ||
        encCode.includes(q)
      );
    });
  }, [sales, invSearch, encryptedMatch, foreignQrBlocked, shop]);

  if (!activeShopData || !session || !shop) return null;

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);
  const previousDue = selectedCustomer ? selectedCustomer.currentDue : 0;
  const discounted = Math.max(0, subtotal - (Number(discount) || 0));
  const vatAmount = Number(((discounted * (Number(vatPercent) || 0)) / 100).toFixed(2));
  const netTotal = Number((discounted + vatAmount + (Number(deliveryCharge) || 0)).toFixed(2));
  const effectivePaid =
    paidAmountInput === '' ? netTotal : Math.max(0, Number(paidAmountInput) || 0);
  const invoiceDue = Number((netTotal - effectivePaid).toFixed(2));
  const updatedCustomerDue = Number((previousDue + invoiceDue).toFixed(2));

  // Preview next separate invoice number for selected customer
  const nextInvoicePreview = (() => {
    if (selectedCustomer) {
      const custSales = sales.filter((s) => s.customerId === selectedCustomer.id);
      const maxSeq = custSales.reduce((max, s) => {
        if (typeof s.customerInvoiceSeq === 'number') return Math.max(max, s.customerInvoiceSeq);
        const m = s.invoiceNumber.match(/(\d+)$/);
        return m ? Math.max(max, Number(m[1])) : max;
      }, 0);
      const nextSeq = Math.max(maxSeq, custSales.length) + 1;
      const prefix = selectedCustomer.customerCode.replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
      return `${prefix}-INV-${String(nextSeq).padStart(4, '0')}`;
    }
    const nextCounter = (shop.invoiceCounter || 0) + 1;
    return `${shop.invoicePrefix || `${shop.shopCode}-INV-`}${String(nextCounter).padStart(4, '0')}`;
  })();

  const openInvoicePreview = (sale: Sale) => {
    setModalActionNotice('');
    setCustomInvTitle(sale.customTitle || '');
    setCustomInvFooter(sale.customFooter || '');
    setCustomInvSignatory(sale.customSignatory || '');
    setPreviewSale(sale);
  };

  const addProductToCart = (product: Product, preferredUnit?: string) => {
    setFeedback('');
    const convs = getEffectiveUnitConversions(product);
    const chosenUnit = preferredUnit && convs[preferredUnit] !== undefined ? preferredUnit : product.baseUnit;
    const chosenPrice = calculatePriceForUnit(
      product.sellingPrice,
      chosenUnit,
      product.baseUnit,
      convs
    );

    setCart((prev) => {
      const idx = prev.findIndex((r) => r.product.id === product.id && r.unit === chosenUnit);
      if (idx >= 0) {
        const next = [...prev];
        const nextQty = Number((next[idx].qty + 1).toFixed(3));
        next[idx] = { ...next[idx], qty: nextQty, qtyText: String(nextQty) };
        return next;
      }
      return [
        ...prev,
        {
          product,
          qty: 1,
          qtyText: '1',
          unit: chosenUnit,
          unitPrice: chosenPrice,
        },
      ];
    });
  };

  const processBarcodeScan = (rawCode: string) => {
    const cleaned = rawCode.trim();
    if (!cleaned) return;
    const match = findProductByScanQuery(posEligible, cleaned);
    if (match) {
      addProductToCart(match);
      setLastScannedBanner({
        productNumber: formatProductNumber(match),
        nameEn: match.nameEn,
        nameBn: match.nameBn,
        price: match.sellingPrice,
        baseUnit: match.baseUnit,
      });
      setScanInput('');
      setFeedback('');
    } else {
      setLastScannedBanner(null);
      setFeedback(
        language === 'bn'
          ? `বারকোড / পণ্য নম্বর "${cleaned}"-এর সাথে কোনো পণ্য মেলেনি।`
          : `No product matched barcode/QR or # "${cleaned}".`
      );
    }
  };

  const handleBarcodeScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    processBarcodeScan(scanInput);
  };

  const updateCartRowUnit = (idx: number, newUnit: string) => {
    setCart((prev) => {
      const next = [...prev];
      const row = next[idx];
      const convs = getEffectiveUnitConversions(row.product);
      const autoPrice = calculatePriceForUnit(
        row.product.sellingPrice,
        newUnit,
        row.product.baseUnit,
        convs
      );
      next[idx] = { ...row, unit: newUnit, unitPrice: autoPrice };
      return next;
    });
  };

  const handleQuickCreateCustomer = async () => {
    const name = customerQuery.trim();
    if (!name) return;
    setSavingCustomer(true);
    setFeedback('');
    try {
      const id = makeId('cus');
      const code = `CUST-${String(customers.length + 1).padStart(3, '0')}`;
      const newCust: Customer = {
        id,
        shopId: shop.id,
        customerCode: code,
        name,
        mobile: walkinMobile.trim(),
        whatsapp: walkinMobile.trim(),
        address: walkinAddress.trim(),
        ...(walkinAddress.trim() ? { villageAddress: walkinAddress.trim() } : {}),
        openingBalance: 0,
        totalPurchase: 0,
        totalPaid: 0,
        previousDue: 0,
        currentDue: 0,
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'customers', newCust);
      await logShopActivity(
        shop.id,
        'CUSTOMER_CREATED',
        'POS',
        session.actorName,
        session.role,
        `Quick-added customer ${name} (${code}) during sale`
      );
      await refreshActiveShop();
      setSelectedCustomerId(id);
      setShowCustomerDropdown(false);
    } finally {
      setSavingCustomer(false);
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    const zeroRow = cart.find((r) => !Number.isFinite(r.qty) || r.qty <= 0);
    if (zeroRow) {
      setFeedback(
        language === 'bn'
          ? `"${zeroRow.product.nameEn}"-এর সঠিক পরিমাণ (Qty) লিখুন।`
          : `Please enter a valid quantity greater than 0 for "${zeroRow.product.nameEn}".`
      );
      return;
    }
    if (selectedCustomerId === 'walkin' && invoiceDue > 0) {
      setFeedback('Select or save a registered customer to record a partial or due balance.');
      return;
    }

    if (!isReturn) {
      for (const row of cart) {
        const convs = getEffectiveUnitConversions(row.product);
        const neededBase = convertToBaseQty(row.qty, row.unit, row.product.baseUnit, convs);
        if (neededBase > row.product.currentStock) {
          setFeedback(
            `Insufficient stock for ${row.product.nameEn}: need ${neededBase} ${row.product.baseUnit}, available ${row.product.currentStock} ${row.product.baseUnit}.`
          );
          return;
        }
      }
    }

    setBusy(true);
    setFeedback('');
    try {
      const saleItems: SaleItem[] = cart.map((row) => {
        const convs = getEffectiveUnitConversions(row.product);
        const baseQty = convertToBaseQty(row.qty, row.unit, row.product.baseUnit, convs);
        return {
          productId: row.product.id,
          productNameEn: row.product.nameEn,
          productNameBn: row.product.nameBn || row.product.nameEn,
          qty: row.qty,
          unit: row.unit,
          baseQty,
          unitPrice: row.unitPrice,
          purchaseCostTotal: Number((baseQty * row.product.purchasePrice).toFixed(2)),
          lineTotal: Number((row.qty * row.unitPrice).toFixed(2)),
        };
      });

      const cogsTotal = saleItems.reduce((acc, i) => acc + i.purchaseCostTotal, 0);
      const grossProfit = Number((discounted - cogsTotal).toFixed(2));
      const paymentStatus =
        effectivePaid >= netTotal ? 'paid' : effectivePaid > 0 ? 'partial' : 'due';

      const resolvedCustomerName = selectedCustomer
        ? selectedCustomer.name
        : customerQuery.trim() || 'Walk-in Customer';
      const resolvedCustomerMobile = selectedCustomer
        ? selectedCustomer.mobile
        : walkinMobile.trim();
      const resolvedCustomerAddress = selectedCustomer
        ? selectedCustomer.villageAddress || selectedCustomer.address
        : walkinAddress.trim();

      const created = await executePosSaleTransaction(
        shop.id,
        {
          shopId: shop.id,
          customerId: selectedCustomerId,
          customerCode: selectedCustomer?.customerCode,
          customerName: resolvedCustomerName,
          customerMobile: resolvedCustomerMobile,
          customerWhatsapp: selectedCustomer?.whatsapp || resolvedCustomerMobile || undefined,
          customerAddress: resolvedCustomerAddress || undefined,
          customerCustomFields: selectedCustomer?.customFields,
          items: saleItems,
          subtotal,
          discount: Number(discount) || 0,
          vatPercent: Number(vatPercent) || 0,
          vatAmount,
          deliveryCharge: Number(deliveryCharge) || 0,
          totalAmount: netTotal,
          paidAmount: effectivePaid,
          previousDue,
          currentDue: updatedCustomerDue,
          paymentMethod,
          paymentStatus,
          cogsTotal,
          grossProfit,
          date: todayISO(),
          cashierName: session.actorName,
          isReturn,
          createdAt: new Date().toISOString(),
        },
        session.actorName,
        session.role
      );

      setCart([]);
      setDiscount(0);
      setVatPercent(0);
      setDeliveryCharge(0);
      setPaidAmountInput('');
      setIsReturn(false);
      setSelectedCustomerId('walkin');
      setCustomerQuery('');
      setWalkinMobile('');
      setWalkinAddress('');
      await refreshActiveShop();
      openInvoicePreview(created);
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleQrLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invSearch.trim()) return;
    if (encryptedMatch) {
      openInvoicePreview(encryptedMatch.sale);
      return;
    }
    if (filteredInvoices.length === 1) {
      openInvoicePreview(filteredInvoices[0]);
    }
  };

  const handleSaveInvoiceCustomizations = async (sale: Sale) => {
    setModalBusy(true);
    setModalActionNotice('');
    try {
      const encryptedCode = getSaleEncryptedCode(sale, shop.shopCode);
      const updated: Sale = {
        ...sale,
        encryptedCode,
        ...(customInvTitle.trim() ? { customTitle: customInvTitle.trim() } : { customTitle: undefined }),
        ...(customInvFooter.trim() ? { customFooter: customInvFooter.trim() } : { customFooter: undefined }),
        ...(customInvSignatory.trim() ? { customSignatory: customInvSignatory.trim() } : { customSignatory: undefined }),
      };
      await upsertShopSubdoc(shop.id, 'sales', updated);
      await refreshActiveShop();
      setPreviewSale(updated);
      setModalActionNotice(`Invoice ${updated.invoiceNumber} saved successfully.`);
    } catch (err: unknown) {
      setModalActionNotice(err instanceof Error ? err.message : 'Failed to save invoice.');
    } finally {
      setModalBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="erp-segmented">
          <button
            type="button"
            onClick={() => setSubTab('pos')}
            className={`erp-segment-btn ${subTab === 'pos' ? 'erp-segment-active' : 'erp-segment-idle'}`}
          >
            POS Terminal
          </button>
          <button
            type="button"
            onClick={() => setSubTab('invoices')}
            className={`erp-segment-btn ${subTab === 'invoices' ? 'erp-segment-active' : 'erp-segment-idle'}`}
          >
            Invoices & QR Lookup ({sales.length})
          </button>
        </div>

        {subTab === 'invoices' && (
          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                filteredInvoices.map((s) => ({
                  InvoiceNo: s.invoiceNumber,
                  EncryptedQRCode: getSaleEncryptedCode(s, shop.shopCode),
                  Date: s.date,
                  CustomerCode: s.customerCode || '',
                  Customer: s.customerName,
                  Mobile: s.customerMobile,
                  Address: s.customerAddress || '',
                  Total: s.totalAmount,
                  Paid: s.paidAmount,
                  Due: s.currentDue,
                  Method: s.paymentMethod,
                  Status: s.paymentStatus,
                })),
                'Invoices',
                `${shop.shopCode}-invoices-${todayISO()}`
              )
            }
            className="erp-btn-secondary"
          >
            <Download className="w-4 h-4" />
            <span>Export Invoices (.xlsx)</span>
          </button>
        )}
      </div>

      {subTab === 'pos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
          {/* Left: Product Search + KG / Bag Price Cards */}
          <div className="lg:col-span-7 space-y-4">
            <div className="erp-card p-3.5 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center gap-2 border border-slate-200 focus-within:border-emerald-700 rounded-lg px-3 py-2 bg-slate-50/70">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={
                      language === 'bn'
                        ? 'নাম, # নম্বর বা কোড দিয়ে খুঁজুন...'
                        : 'Search item name, # number or code...'
                    }
                    className="w-full text-sm focus:outline-none bg-transparent"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <form
                    onSubmit={handleBarcodeScanSubmit}
                    className="flex-1 flex items-center gap-2 border border-slate-200 focus-within:border-emerald-700 rounded-lg px-3 py-2 bg-slate-50/70"
                  >
                    <QrCode className="w-4 h-4 text-emerald-700 shrink-0" />
                    <input
                      type="text"
                      value={scanInput}
                      onChange={(e) => setScanInput(e.target.value)}
                      placeholder={
                        language === 'bn'
                          ? 'বারকোড স্ক্যান বা #001 লিখুন...'
                          : 'Scan Barcode / QR or #001 & Enter...'
                      }
                      className="w-full text-sm font-mono focus:outline-none bg-transparent"
                    />
                  </form>
                  <button
                    type="button"
                    onClick={() => setShowCameraScanner(true)}
                    className="erp-btn-secondary py-2 px-3 shrink-0"
                    title={language === 'bn' ? 'ক্যামেরা স্ক্যানার' : 'Camera Barcode Scanner'}
                  >
                    <Camera className="w-4 h-4 text-emerald-700" />
                    <span className="hidden xl:inline text-xs">
                      {language === 'bn' ? 'স্ক্যান' : 'Scan'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <div className="text-[11px] text-slate-500">
                  {searchTerm.trim()
                    ? language === 'bn'
                      ? `"${searchTerm.trim()}"-এর জন্য ${filteredProducts.length}টি পণ্য পাওয়া গেছে`
                      : `Showing ${filteredProducts.length} matching item(s) for "${searchTerm.trim()}"`
                    : showAllProducts
                      ? language === 'bn'
                        ? `সকল পণ্য দেখানো হচ্ছে (${filteredProducts.length})`
                        : `Showing all ${filteredProducts.length} catalog item(s)`
                      : language === 'bn'
                        ? 'সার্চ বা স্ক্যান করে আইটেম যোগ করুন, অথবা এক ক্লিকে সব নাম দেখুন।'
                        : 'Search or scan to add items, or click once to view all product names.'}
                </div>
                <div className="flex items-center gap-2">
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                    >
                      {language === 'bn' ? 'সার্চ ক্লিয়ার' : 'Clear Search'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAllProducts((prev) => !prev)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                      showAllProducts
                        ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    {showAllProducts
                      ? language === 'bn'
                        ? 'তালিকা লুকান'
                        : 'Hide All Items'
                      : language === 'bn'
                        ? `সকল পণ্য দেখুন (${filteredProducts.length})`
                        : `Show All Items (${filteredProducts.length})`}
                  </button>
                </div>
              </div>

              {scanLiveMatch && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-num font-bold text-emerald-800">
                      {formatProductNumber(scanLiveMatch)}
                    </span>
                    <span className="font-semibold text-slate-900 truncate">
                      {scanLiveMatch.nameEn}
                    </span>
                    {scanLiveMatch.nameBn && (
                      <span className="text-slate-600 truncate">({scanLiveMatch.nameBn})</span>
                    )}
                    <span className="font-mono-num font-semibold text-emerald-700">
                      · {formatBDT(scanLiveMatch.sellingPrice, language)} / {scanLiveMatch.baseUnit}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => processBarcodeScan(scanInput)}
                    className="px-2.5 py-1 rounded bg-emerald-700 text-white font-medium hover:bg-emerald-800 shrink-0"
                  >
                    + Add to Bill
                  </button>
                </div>
              )}

              {lastScannedBanner && !scanLiveMatch && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="truncate">
                      {language === 'bn' ? 'স্ক্যান করে বিলে যোগ হয়েছে:' : 'Scanned & Added:'}{' '}
                      <strong className="font-mono-num">{lastScannedBanner.productNumber}</strong> ·{' '}
                      <strong>{lastScannedBanner.nameEn}</strong>
                      {lastScannedBanner.nameBn ? ` (${lastScannedBanner.nameBn})` : ''} —{' '}
                      <span className="font-mono-num">
                        {formatBDT(lastScannedBanner.price, language)} / {lastScannedBanner.baseUnit}
                      </span>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastScannedBanner(null)}
                    className="text-emerald-700 hover:text-emerald-900 shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {feedback && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {feedback}
              </div>
            )}

            {!searchTerm.trim() && !showAllProducts ? (
              <div className="erp-card p-10 sm:p-12 text-center space-y-3 border-dashed border-slate-300 bg-white/80">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto">
                  <Search className="w-5 h-5 text-emerald-700" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-display font-bold text-slate-900">
                    {language === 'bn'
                      ? 'ইনভয়েস টার্মিনাল প্রস্তুত'
                      : 'Ready for Invoice Entry'}
                  </h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    {language === 'bn'
                      ? 'পেশাদার লুকের জন্য আগে থেকে কোনো পণ্য দেখানো হচ্ছে না। উপরে নাম, কোড বা বারকোড লিখুন—অথবা নিচের বাটনে এক ক্লিকে সব নাম দেখুন।'
                      : 'Items are hidden by default for a clean invoice counter. Search or scan a product above, or click once below to browse all names.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllProducts(true)}
                  className="erp-btn-primary mt-1"
                >
                  <span>
                    {language === 'bn'
                      ? `এক ক্লিকে সকল পণ্যের নাম দেখুন (${filteredProducts.length})`
                      : `Show All Item Names (${filteredProducts.length})`}
                  </span>
                </button>
              </div>
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[680px] overflow-y-auto pr-0.5">
              {filteredProducts.length === 0 ? (
                <div className="sm:col-span-2 xl:col-span-3 erp-card p-10 text-center text-sm text-slate-500">
                  {searchTerm.trim()
                    ? language === 'bn'
                      ? `"${searchTerm.trim()}" দিয়ে কোনো পণ্য পাওয়া যায়নি।`
                      : `No products matched "${searchTerm.trim()}".`
                    : 'No products found. Add products in the Products module first.'}
                </div>
              ) : (
                filteredProducts.map((p, idx) => {
                  const isLow = p.currentStock <= p.minStock;
                  const out = p.currentStock <= 0;
                  const convs = getEffectiveUnitConversions(p);
                  const hasKgAndBag = convs['KG'] !== undefined && convs['Bag'] !== undefined;
                  const kgPrice = hasKgAndBag
                    ? calculatePriceForUnit(p.sellingPrice, 'KG', p.baseUnit, convs)
                    : null;
                  const bagPrice = hasKgAndBag
                    ? calculatePriceForUnit(p.sellingPrice, 'Bag', p.baseUnit, convs)
                    : null;

                  return (
                    <div
                      key={p.id}
                      className="erp-card hover:border-emerald-600 p-3.5 transition-colors flex flex-col justify-between gap-2.5 group"
                    >
                      <button
                        type="button"
                        onClick={() => addProductToCart(p)}
                        className="text-left min-w-0 space-y-2"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-sm font-semibold text-slate-900 group-hover:text-emerald-800 line-clamp-1">
                              {language === 'bn' && p.nameBn ? p.nameBn : p.nameEn}
                            </span>
                            <span className="text-[10px] font-mono-num font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                              {formatProductNumber(p, idx)}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                            {p.nameBn && language === 'en' ? `${p.nameBn} · ` : ''}
                            <span className="font-mono">{p.code}</span>
                          </div>
                        </div>

                        <div className="flex items-end justify-between pt-2 border-t border-slate-100">
                          <div>
                            <div className="text-sm font-mono-num font-bold text-emerald-700">
                              {formatBDT(p.sellingPrice, language)}
                            </div>
                            <div className="text-[11px] text-slate-400">per {p.baseUnit}</div>
                          </div>
                          <div
                            className={`text-[11px] font-mono-num text-right ${
                              out
                                ? 'text-rose-600 font-semibold'
                                : isLow
                                ? 'text-amber-700 font-semibold'
                                : 'text-slate-600'
                            }`}
                          >
                            {out ? 'Out (0)' : `${isLow ? 'Low: ' : ''}${p.currentStock} ${p.baseUnit}`}
                          </div>
                        </div>
                      </button>

                      {/* Quick KG / Bag Unit Selector Buttons */}
                      {hasKgAndBag && kgPrice !== null && bagPrice !== null && (
                        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => addProductToCart(p, 'KG')}
                            className="px-2 py-1 text-[11px] font-medium rounded-md bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 font-mono-num truncate"
                            title="Add 1 KG"
                          >
                            +KG ({formatBDT(kgPrice, language)})
                          </button>
                          <button
                            type="button"
                            onClick={() => addProductToCart(p, 'Bag')}
                            className="px-2 py-1 text-[11px] font-medium rounded-md bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 hover:border-emerald-300 font-mono-num truncate"
                            title="Add 1 Bag"
                          >
                            +Bag ({formatBDT(bagPrice, language)})
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            )}
          </div>

          {/* Right: Sticky Billing Terminal */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 erp-card p-4 sm:p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-emerald-700" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {language === 'bn' ? 'বর্তমান বিল ও ক্রেতা' : 'Current Bill'}
                    </h3>
                    <div className="text-[11px] font-mono text-emerald-700">
                      Next Inv: {nextInvoicePreview}
                    </div>
                  </div>
                </div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isReturn}
                    onChange={(e) => setIsReturn(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  <span>Sales Return</span>
                </label>
              </div>

              {/* Searchable Customer Lookup */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700">
                    {language === 'bn'
                      ? 'ক্রেতা খুঁজুন (নাম / ফোন / গ্রাম)'
                      : 'Search Customer (Separate Invoice # per Customer)'}
                  </label>
                  {(selectedCustomerId !== 'walkin' || customerQuery.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomerId('walkin');
                        setCustomerQuery('');
                        setWalkinMobile('');
                        setWalkinAddress('');
                        setShowCustomerDropdown(false);
                      }}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-0.5"
                    >
                      <X className="w-3 h-3" />
                      <span>Reset Walk-in</span>
                    </button>
                  )}
                </div>

                <div className="relative">
                  <div className="flex items-center gap-2 border border-slate-200 focus-within:border-emerald-700 rounded-lg px-3 py-2 bg-white">
                    <Search className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={customerQuery}
                      onFocus={() => setShowCustomerDropdown(true)}
                      onBlur={() => setTimeout(() => setShowCustomerDropdown(false), 180)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomerQuery(val);
                        setShowCustomerDropdown(true);
                        if (selectedCustomer && val !== selectedCustomer.name) {
                          setSelectedCustomerId('walkin');
                        }
                      }}
                      placeholder={
                        language === 'bn'
                          ? 'নাম, মোবাইল, গ্রাম বা কোড লিখে খুঁজুন...'
                          : 'Search customer name, phone, village, NID...'
                      }
                      className="w-full text-sm focus:outline-none bg-transparent"
                    />
                  </div>

                  {showCustomerDropdown && (
                    <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-64 overflow-y-auto divide-y divide-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId('walkin');
                          setCustomerQuery('');
                          setShowCustomerDropdown(false);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between"
                      >
                        <span className="font-medium text-slate-700">
                          Walk-in Customer (Cash Sale)
                        </span>
                        <span className="text-[11px] text-slate-400">Default</span>
                      </button>

                      {matchedCustomers.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedCustomerId(c.id);
                            setCustomerQuery(c.name);
                            setShowCustomerDropdown(false);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs hover:bg-emerald-50/70 transition-colors flex items-center gap-2.5 ${
                            selectedCustomerId === c.id ? 'bg-emerald-50' : ''
                          }`}
                        >
                          {c.profileImageUrl ? (
                            <img
                              src={c.profileImageUrl}
                              alt={c.name}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 shrink-0">
                              <User className="w-4 h-4" />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900 truncate">
                                {c.name}{' '}
                                <span className="font-mono font-normal text-slate-400">
                                  ({c.customerCode})
                                </span>
                              </span>
                              <span
                                className={`font-mono-num text-[11px] font-medium shrink-0 ${
                                  c.currentDue > 0 ? 'text-amber-700' : 'text-emerald-700'
                                }`}
                              >
                                Due: {formatBDT(c.currentDue, language)}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {c.mobile}
                              {c.villageAddress || c.address ? ` · ${c.villageAddress || c.address}` : ''}
                            </div>
                          </div>
                        </button>
                      ))}

                      {matchedCustomers.length === 0 && customerQuery.trim() && (
                        <div className="px-3 py-2.5 text-xs text-slate-500 flex items-center justify-between gap-2">
                          <span>
                            No saved customer "{customerQuery.trim()}". Use quick-save below.
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowCustomerDropdown(false)}
                            className="text-emerald-700 font-medium whitespace-nowrap"
                          >
                            Done
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Customer Details Strip */}
                {selectedCustomer ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1.5">
                    <div className="flex items-center gap-2.5">
                      {selectedCustomer.profileImageUrl ? (
                        <img
                          src={selectedCustomer.profileImageUrl}
                          alt={selectedCustomer.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                          <User className="w-4 h-4" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 truncate">
                            {selectedCustomer.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 shrink-0">
                            {selectedCustomer.customerCode}
                          </span>
                        </div>
                        <div className="text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                          {selectedCustomer.mobile && (
                            <span className="font-mono">Phone: {selectedCustomer.mobile}</span>
                          )}
                          {(selectedCustomer.villageAddress || selectedCustomer.address) && (
                            <span>Village: {selectedCustomer.villageAddress || selectedCustomer.address}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="pt-1 border-t border-slate-200/80 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">
                        Total Buy:{' '}
                        <strong className="font-mono-num text-slate-800">
                          {formatBDT(selectedCustomer.totalPurchase, language)}
                        </strong>
                      </span>
                      <span className="text-amber-700 font-medium">
                        Prev Due:{' '}
                        <strong className="font-mono-num">
                          {formatBDT(selectedCustomer.currentDue, language)}
                        </strong>
                      </span>
                    </div>
                  </div>
                ) : (
                  customerQuery.trim().length > 0 && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-800">
                          Invoice Buyer: <strong>{customerQuery.trim()}</strong>
                        </span>
                        <button
                          type="button"
                          disabled={savingCustomer}
                          onClick={handleQuickCreateCustomer}
                          className="px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>{savingCustomer ? 'Saving...' : 'Save Customer'}</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={walkinMobile}
                          onChange={(e) => setWalkinMobile(e.target.value)}
                          placeholder="Phone / WhatsApp"
                          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white font-mono"
                        />
                        <input
                          type="text"
                          value={walkinAddress}
                          onChange={(e) => setWalkinAddress(e.target.value)}
                          placeholder="Village / Address"
                          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                        />
                      </div>
                    </div>
                  )
                )}
              </div>

              {/* Cart Items List with Unit/KG/Bag Pricing Controls */}
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto border-y border-slate-200/80">
                {cart.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    Search & add items, or click +KG / +Bag to start billing.
                  </div>
                ) : (
                  cart.map((row, idx) => {
                    const convs = getEffectiveUnitConversions(row.product);
                    const availableUnits = Array.from(
                      new Set([row.product.baseUnit, ...Object.keys(convs)])
                    );
                    const baseEquiv = convertToBaseQty(
                      row.qty,
                      row.unit,
                      row.product.baseUnit,
                      convs
                    );
                    const kgRate = convs['KG'] !== undefined
                      ? calculatePriceForUnit(row.product.sellingPrice, 'KG', row.product.baseUnit, convs)
                      : null;
                    const bagRate = convs['Bag'] !== undefined
                      ? calculatePriceForUnit(row.product.sellingPrice, 'Bag', row.product.baseUnit, convs)
                      : null;

                    return (
                      <div key={`${row.product.id}_${idx}`} className="py-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {language === 'bn' && row.product.nameBn ? row.product.nameBn : row.product.nameEn}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCart((p) => p.filter((_, i) => i !== idx))}
                            className="text-slate-400 hover:text-rose-600 shrink-0"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Quick Unit Pills for KG / Bag / Base Unit */}
                        <div className="flex flex-wrap items-center gap-1">
                          {availableUnits.map((u) => (
                            <button
                              key={u}
                              type="button"
                              onClick={() => updateCartRowUnit(idx, u)}
                              className={`px-2 py-0.5 text-[11px] font-medium rounded border transition-colors ${
                                row.unit === u
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {u}
                            </button>
                          ))}
                        </div>

                        <div className="grid grid-cols-12 gap-2 items-center">
                          {/* Qty Stepper */}
                          <div className="col-span-5 flex items-center border border-slate-200 rounded-md bg-white">
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.map((r, i) => {
                                    if (i !== idx) return r;
                                    const nextQty = Math.max(0, Number((r.qty - 1).toFixed(2)));
                                    return { ...r, qty: nextQty, qtyText: nextQty === 0 ? '' : String(nextQty) };
                                  })
                                )
                              }
                              className="p-1.5 text-slate-500 hover:text-slate-900"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={row.qtyText !== undefined ? row.qtyText : row.qty === 0 ? '' : String(row.qty)}
                              placeholder="0"
                              onChange={(e) => {
                                const raw = e.target.value;
                                if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
                                  const parsed = raw === '' || raw === '.' ? 0 : Number(raw);
                                  setCart((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? {
                                            ...r,
                                            qtyText: raw,
                                            qty: Number.isFinite(parsed) ? parsed : 0,
                                          }
                                        : r
                                    )
                                  );
                                }
                              }}
                              className="w-full text-center text-xs font-mono-num focus:outline-none"
                              aria-label="Quantity"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.map((r, i) => {
                                    if (i !== idx) return r;
                                    const nextQty = Number((r.qty + 1).toFixed(2));
                                    return { ...r, qty: nextQty, qtyText: String(nextQty) };
                                  })
                                )
                              }
                              className="p-1.5 text-slate-500 hover:text-slate-900"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          {/* Editable Rate per selected Unit */}
                          <div className="col-span-4 flex items-center border border-slate-200 rounded-md bg-white px-1.5 py-1">
                            <span className="text-[11px] text-slate-400 mr-1">৳</span>
                            <input
                              type="number"
                              step="any"
                              min={0}
                              value={row.unitPrice}
                              onChange={(e) => {
                                const price = Math.max(0, Number(e.target.value) || 0);
                                setCart((prev) => prev.map((r, i) => (i === idx ? { ...r, unitPrice: price } : r)));
                              }}
                              className="w-full text-xs font-mono-num focus:outline-none"
                              title={`Price per ${row.unit}`}
                            />
                          </div>

                          <div className="col-span-3 text-right font-mono-num text-xs font-semibold text-slate-900">
                            {formatBDT(row.qty * row.unitPrice, language)}
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-500 font-mono-num flex flex-wrap justify-between gap-1">
                          <span>
                            {row.qty} {row.unit} × ৳{row.unitPrice}/{row.unit}
                            {kgRate !== null && bagRate !== null
                              ? ` · (KG: ৳${kgRate} / Bag: ৳${bagRate})`
                              : ''}
                          </span>
                          <span className="text-slate-400">
                            Stock: -{baseEquiv} {row.product.baseUnit}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Adjustments */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Discount ({getShopTaxConfig(activeShopData?.shop).currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={discount}
                    onChange={(e) => setDiscount(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {getShopTaxConfig(activeShopData?.shop).taxLabel} (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={vatPercent}
                    onChange={(e) => setVatPercent(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Delivery ({getShopTaxConfig(activeShopData?.shop).currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={deliveryCharge}
                    onChange={(e) => setDeliveryCharge(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Payment Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="bKash">bKash</option>
                    <option value="Nagad">Nagad</option>
                    <option value="Rocket">Rocket</option>
                    <option value="Upay">Upay</option>
                    <option value="Bank">Bank Transfer</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Paid Amount (blank = full)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={paidAmountInput}
                    onChange={(e) => setPaidAmountInput(e.target.value)}
                    placeholder={String(netTotal)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg font-mono-num"
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="flex justify-between text-xs text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono-num">{formatBDT(subtotal, language)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-900">
                <span>Net Payable</span>
                <span className="font-mono-num text-emerald-700">{formatBDT(netTotal, language)}</span>
              </div>
              {previousDue > 0 && (
                <div className="flex justify-between text-xs text-amber-700">
                  <span>Previous Customer Due</span>
                  <span className="font-mono-num">{formatBDT(previousDue, language)}</span>
                </div>
              )}
              {invoiceDue !== 0 && (
                <div className="flex justify-between text-xs text-rose-600 font-medium">
                  <span>Updated Customer Due</span>
                  <span className="font-mono-num">{formatBDT(updatedCustomerDue, language)}</span>
                </div>
              )}

              <button
                type="button"
                disabled={busy || cart.length === 0}
                onClick={handleCheckout}
                className="w-full erp-btn-primary py-2.5 text-sm mt-2"
              >
                {busy
                  ? 'Processing Invoice...'
                  : isReturn
                  ? 'Complete Sales Return'
                  : 'Complete Sale & Generate Invoice'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INVOICES LIST & ENCRYPTED QR SEARCH (MOBILE + DESKTOP FIXED) */}
      {subTab === 'invoices' && (
        <div className="space-y-4 no-print">
          <form onSubmit={handleQrLookupSubmit} className="flex flex-col sm:flex-row gap-2.5 max-w-2xl">
            <div className="flex items-center gap-2 flex-1 bg-white border border-slate-200 focus-within:border-emerald-700 rounded-lg px-3 py-2">
              <QrCode className="w-4 h-4 text-emerald-700 shrink-0" />
              <input
                type="text"
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
                placeholder="Search invoice #, customer, phone, or paste encrypted QR code (DOKAN-ENC-...)..."
                className="w-full text-sm focus:outline-none bg-transparent"
              />
              {invSearch && (
                <button
                  type="button"
                  onClick={() => setInvSearch('')}
                  className="text-slate-400 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button type="submit" className="erp-btn-primary whitespace-nowrap shrink-0">
              <Search className="w-4 h-4" />
              <span>Lookup Invoice</span>
            </button>
          </form>

          {foreignQrBlocked && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900">
                <div className="font-semibold">Cross-Shop Access Blocked</div>
                <div className="text-rose-700 mt-0.5">
                  This encrypted QR code belongs to another shop and cannot be viewed or decrypted inside{' '}
                  <strong>{shop.name}</strong> ({shop.shopCode}).
                </div>
              </div>
            </div>
          )}

          {/* Encrypted QR Match Verification Card */}
          {encryptedMatch && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-emerald-900">
                    Encrypted QR Verified · {encryptedMatch.sale.invoiceNumber}
                  </div>
                  <div className="text-emerald-800">
                    Customer: <strong>{encryptedMatch.sale.customerName}</strong> · Total:{' '}
                    <strong className="font-mono-num">
                      {formatBDT(encryptedMatch.sale.totalAmount, language)}
                    </strong>{' '}
                    · Date: {formatBDDate(encryptedMatch.sale.date, language)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openInvoicePreview(encryptedMatch.sale)}
                className="erp-btn-primary py-2 px-4 text-xs whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Open Invoice Details</span>
              </button>
            </div>
          )}

          {/* Mobile Card Layout */}
          <div className="md:hidden space-y-3">
            {filteredInvoices.length === 0 ? (
              <div className="erp-card p-8 text-center text-xs text-slate-500">
                No matching invoices found.
              </div>
            ) : (
              filteredInvoices.map((inv) => {
                const linkedCust = customers.find((c) => c.id === inv.customerId);
                const waPhone = inv.customerWhatsapp || inv.customerMobile || linkedCust?.whatsapp || linkedCust?.mobile || '';
                return (
                  <div key={inv.id} className="erp-card p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-sm text-slate-900">
                          {inv.invoiceNumber}
                          {inv.isReturn && <span className="ml-1 text-rose-600">(Return)</span>}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatBDDate(inv.date, language)} · {inv.paymentMethod}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num font-bold text-sm text-slate-900">
                          {formatBDT(inv.totalAmount, language)}
                        </div>
                        <div className="text-[11px] font-mono-num text-amber-700 font-medium">
                          Due: {formatBDT(inv.currentDue, language)}
                        </div>
                      </div>
                    </div>

                    <div className="text-xs bg-slate-50 rounded-lg p-2.5 space-y-1">
                      <div className="font-semibold text-slate-900">
                        {inv.customerName}{' '}
                        {inv.customerCode && (
                          <span className="font-mono font-normal text-slate-400">
                            ({inv.customerCode})
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {inv.customerMobile || 'Walk-in'}
                        {inv.customerAddress ? ` · ${inv.customerAddress}` : ''}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                        <ShieldCheck className="w-3 h-3" />
                        <span>{language === 'bn' ? 'QR যাচাইযোগ্য ইনভয়েস' : 'QR Verified Invoice'}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openInvoicePreview(inv)}
                        className="erp-btn-dark py-1.5 px-3 text-xs flex-1"
                      >
                        View / Print / PDF
                      </button>
                      {waPhone && (
                        <button
                          type="button"
                          onClick={async () => {
                            await sendWhatsAppWithAutoPdf(waPhone, inv, shop, linkedCust, {
                              lang: language,
                            });
                          }}
                          className="px-3 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp PDF</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table Layout */}
          <div className="hidden md:block erp-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th">Invoice No.</th>
                    <th className="erp-th">Date</th>
                    <th className="erp-th">Customer</th>
                    <th className="erp-th">Method</th>
                    <th className="erp-th text-right">Total</th>
                    <th className="erp-th text-right">Paid</th>
                    <th className="erp-th text-right">Due</th>
                    <th className="erp-th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-xs text-slate-500">
                        No matching invoices found.
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="erp-td">
                          <div className="font-mono font-semibold text-slate-900">
                            {inv.invoiceNumber}
                            {inv.isReturn && <span className="ml-1.5 text-rose-600">(Return)</span>}
                          </div>
                          <div className="inline-flex items-center gap-1 text-[10px] text-emerald-700 mt-0.5">
                            <QrCode className="w-3 h-3" />
                            <span>{language === 'bn' ? 'QR যাচাইযোগ্য' : 'QR Verified'}</span>
                          </div>
                        </td>
                        <td className="erp-td font-mono text-slate-600">
                          {formatBDDate(inv.date, language)}
                        </td>
                        <td className="erp-td">
                          <div className="font-medium text-slate-900">
                            {inv.customerName}{' '}
                            {inv.customerCode && (
                              <span className="font-mono text-[11px] font-normal text-slate-400">
                                ({inv.customerCode})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            <span className="font-mono">{inv.customerMobile || 'Walk-in'}</span>
                            {inv.customerAddress ? ` · ${inv.customerAddress}` : ''}
                          </div>
                        </td>
                        <td className="erp-td text-slate-600">{inv.paymentMethod}</td>
                        <td className="erp-td text-right font-mono-num font-semibold text-slate-900">
                          {formatBDT(inv.totalAmount, language)}
                        </td>
                        <td className="erp-td text-right font-mono-num text-emerald-700">
                          {formatBDT(inv.paidAmount, language)}
                        </td>
                        <td className="erp-td text-right font-mono-num text-amber-700 font-medium">
                          {formatBDT(inv.currentDue, language)}
                        </td>
                        <td className="erp-td text-right">
                          <button
                            type="button"
                            onClick={() => openInvoicePreview(inv)}
                            className="px-3 py-1 text-xs font-medium border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap"
                          >
                            View / Print / PDF
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* INVOICE SAVE / SHARE / PRINT / AUTO-PDF WHATSAPP MODAL */}
      {previewSale && (() => {
        const linkedCustomer = customers.find((c) => c.id === previewSale.customerId);
        const invCustCode = previewSale.customerCode || linkedCustomer?.customerCode || '';
        const invCustMobile = previewSale.customerMobile || linkedCustomer?.mobile || '';
        const invCustWhatsapp =
          previewSale.customerWhatsapp || linkedCustomer?.whatsapp || invCustMobile || '';
        const invCustAddress =
          previewSale.customerAddress ||
          linkedCustomer?.villageAddress ||
          linkedCustomer?.address ||
          '';
        const invCustFields = previewSale.customerCustomFields || linkedCustomer?.customFields || {};
        const invCustomEntries = Object.entries(invCustFields).filter(([, v]) => v);

        const defaultTitle = previewSale.isReturn
          ? invoiceLang === 'bn'
            ? 'বিক্রয় রিটার্ন ইনভয়েস'
            : 'Sales Return Invoice'
          : invoiceLang === 'bn'
            ? 'বিক্রয় ইনভয়েস'
            : 'Sales Invoice';
        const resolvedTitle = customInvTitle.trim() || previewSale.customTitle || defaultTitle;
        const resolvedFooter = customInvFooter.trim() || previewSale.customFooter || shop.invoiceFooter;
        const resolvedSignatory =
          customInvSignatory.trim() || previewSale.customSignatory || shop.invoiceSignature;
        const isThermal = invoiceTemplate === 'thermal';
        const isClassic = invoiceTemplate === 'classic';
        const encryptedQrCode = getSaleEncryptedCode(previewSale, shop.shopCode);
        const paymentBadge = formatInvoicePaymentStatus(previewSale.paymentStatus, invoiceLang);
        const totalInWords = amountToInvoiceWords(previewSale.totalAmount, invoiceLang);
        const shopInitial = (shop.name || 'D').trim().charAt(0).toUpperCase();

        const pdfOptions = {
          lang: invoiceLang,
          title: resolvedTitle,
          footer: resolvedFooter,
          signatory: resolvedSignatory,
          showQr: showInvQr,
          template: invoiceTemplate,
        };

        return (
          <PrintPortal>
          <div
            data-print-overlay="true"
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-start justify-center p-2 sm:p-5 overflow-y-auto print:static print:block print:overflow-visible print:bg-white print:p-0"
          >
            <div
              data-print-card="true"
              className={`bg-white border border-slate-200 rounded-2xl shadow-2xl w-full p-3.5 sm:p-6 space-y-5 my-2 sm:my-6 print:shadow-none print:border-none print:rounded-none print:max-w-none print:my-0 print:p-0 ${
                isThermal ? 'max-w-md' : 'max-w-[820px]'
              }`}
            >
              {/* Toolbar (hidden on print) */}
              <div className="space-y-3 pb-3.5 border-b border-slate-200 no-print">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="erp-segmented">
                      {(['modern', 'classic', 'thermal'] as const).map((tpl) => (
                        <button
                          key={tpl}
                          type="button"
                          onClick={() => setInvoiceTemplate(tpl)}
                          className={`px-2.5 py-1 text-xs rounded-md capitalize whitespace-nowrap transition-colors ${
                            invoiceTemplate === tpl
                              ? 'bg-white text-slate-900 font-semibold shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tpl === 'thermal' ? '80mm Thermal' : tpl}
                        </button>
                      ))}
                    </div>

                    <div className="erp-segmented">
                      <button
                        type="button"
                        onClick={() => setInvoiceLang('en')}
                        className={`px-2.5 py-1 text-xs rounded-md whitespace-nowrap ${
                          invoiceLang === 'en' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => setInvoiceLang('bn')}
                        className={`px-2.5 py-1 text-xs rounded-md whitespace-nowrap ${
                          invoiceLang === 'bn' ? 'bg-white text-slate-900 font-semibold shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        বাংলা
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCustomDrawer((v) => !v)}
                      className={`px-2.5 py-1.5 text-xs font-medium border rounded-lg inline-flex items-center gap-1 whitespace-nowrap ${
                        showCustomDrawer
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      disabled={modalBusy}
                      onClick={() => handleSaveInvoiceCustomizations(previewSale)}
                      className="px-2.5 py-1.5 text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Save</span>
                    </button>

                    <button
                      type="button"
                      disabled={modalBusy}
                      onClick={async () => {
                        setModalBusy(true);
                        try {
                          const { fileName } = await downloadInvoicePdf(
                            previewSale,
                            shop,
                            linkedCustomer,
                            pdfOptions
                          );
                          setModalActionNotice(`Downloaded ${fileName}`);
                        } finally {
                          setModalBusy(false);
                        }
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-700" />
                      <span>PDF</span>
                    </button>

                    <button
                      type="button"
                      disabled={modalBusy}
                      onClick={async () => {
                        setModalBusy(true);
                        try {
                          const outcome = await shareInvoiceWithPdf(
                            previewSale,
                            shop,
                            linkedCustomer,
                            pdfOptions
                          );
                          setModalActionNotice(
                            outcome === 'downloaded'
                              ? 'PDF downloaded for sharing.'
                              : 'Invoice shared successfully.'
                          );
                        } finally {
                          setModalBusy(false);
                        }
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5 text-blue-600" />
                      <span>Share</span>
                    </button>

                    {invCustWhatsapp && (
                      <button
                        type="button"
                        disabled={modalBusy}
                        onClick={async () => {
                          setModalBusy(true);
                          try {
                            const { fileName } = await sendWhatsAppWithAutoPdf(
                              invCustWhatsapp,
                              previewSale,
                              shop,
                              linkedCustomer,
                              pdfOptions
                            );
                            setModalActionNotice(
                              `Auto-downloaded ${fileName} & opened WhatsApp for ${invCustWhatsapp}.`
                            );
                          } finally {
                            setModalBusy(false);
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp PDF</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => triggerPrint({ mode: isThermal ? 'thermal' : 'portrait' })}
                      className="erp-btn-dark py-1.5 px-3"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPreviewSale(null)}
                      className="p-1.5 text-slate-500 border border-slate-200 rounded-lg hover:bg-slate-50"
                      aria-label="Close invoice"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {modalActionNotice && (
                  <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{modalActionNotice}</span>
                  </div>
                )}

                {showCustomDrawer && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Custom Heading
                      </label>
                      <input
                        type="text"
                        value={customInvTitle}
                        onChange={(e) => setCustomInvTitle(e.target.value)}
                        placeholder={defaultTitle}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Custom Footer Note
                      </label>
                      <input
                        type="text"
                        value={customInvFooter}
                        onChange={(e) => setCustomInvFooter(e.target.value)}
                        placeholder={shop.invoiceFooter}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Signatory Label
                      </label>
                      <input
                        type="text"
                        value={customInvSignatory}
                        onChange={(e) => setCustomInvSignatory(e.target.value)}
                        placeholder={shop.invoiceSignature}
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 pb-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showInvQr}
                        onChange={(e) => setShowInvQr(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Show Verification QR</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Printable Customer Invoice */}
              {isThermal ? (
                <div
                  data-print-sheet="thermal"
                  className="max-w-[320px] mx-auto font-mono text-[11px] text-slate-900 space-y-3 border border-dashed border-slate-300 bg-white px-5 py-5 print:border-none print:p-0"
                >
                  <div className="text-center space-y-1 border-b border-dashed border-slate-400 pb-3">
                    <div className="text-sm font-bold tracking-tight">{shop.name}</div>
                    {shop.invoiceHeader && (
                      <div className="text-[10px] text-slate-600">{shop.invoiceHeader}</div>
                    )}
                    <div className="text-[10px] text-slate-600">{shop.address}</div>
                    <div className="text-[10px] text-slate-600">{shop.mobile}</div>
                    <div className="pt-1.5 text-[11px] font-bold uppercase tracking-widest border-t border-dotted border-slate-300 mt-1.5">
                      {resolvedTitle}
                    </div>
                  </div>
                  <div className="space-y-1 text-[10px] border-b border-dashed border-slate-400 pb-2.5">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Invoice:</span>
                      <span className="font-bold">{previewSale.invoiceNumber}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Date:</span>
                      <span>{formatBDDate(previewSale.date, invoiceLang)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Customer:</span>
                      <span className="font-semibold text-right">
                        {previewSale.customerName}
                        {invCustCode ? ` (${invCustCode})` : ''}
                      </span>
                    </div>
                    {invCustMobile && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Phone:</span>
                        <span>{invCustMobile}</span>
                      </div>
                    )}
                    {invCustAddress && (
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Address:</span>
                        <span className="text-right">{invCustAddress}</span>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Payment:</span>
                      <span>{previewSale.paymentMethod}</span>
                    </div>
                  </div>
                  <table className="w-full text-[10px]">
                    <thead>
                      <tr className="border-b border-dashed border-slate-400 text-left text-slate-600">
                        <th className="py-1.5 font-semibold">Item</th>
                        <th className="py-1.5 text-right font-semibold">Qty</th>
                        <th className="py-1.5 text-right font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewSale.items.map((item, i) => (
                        <tr key={i} className="border-b border-dotted border-slate-200">
                          <td className="py-1.5 pr-1 font-medium">
                            {invoiceLang === 'bn' ? item.productNameBn : item.productNameEn}
                          </td>
                          <td className="py-1.5 text-right whitespace-nowrap tabular-nums">
                            {item.qty} {item.unit}
                          </td>
                          <td className="py-1.5 text-right whitespace-nowrap tabular-nums font-semibold">
                            {formatBDT(item.lineTotal, invoiceLang)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="space-y-1 pt-2 border-t border-dashed border-slate-400 text-[11px]">
                    <div className="flex justify-between text-slate-600">
                      <span>{invoiceLang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                      <span className="tabular-nums">{formatBDT(previewSale.subtotal, invoiceLang)}</span>
                    </div>
                    {previewSale.discount > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>{invoiceLang === 'bn' ? 'ছাড়' : 'Discount'}</span>
                        <span className="tabular-nums">-{formatBDT(previewSale.discount, invoiceLang)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-xs pt-1 border-t border-slate-300">
                      <span>{invoiceLang === 'bn' ? 'সর্বমোট' : 'Grand Total'}</span>
                      <span className="tabular-nums">{formatBDT(previewSale.totalAmount, invoiceLang)}</span>
                    </div>
                    <div className="flex justify-between text-slate-700">
                      <span>{invoiceLang === 'bn' ? 'পরিশোধিত' : 'Paid'}</span>
                      <span className="tabular-nums">{formatBDT(previewSale.paidAmount, invoiceLang)}</span>
                    </div>
                    <div className="flex justify-between font-semibold">
                      <span>{invoiceLang === 'bn' ? 'বর্তমান বাকি' : 'Due'}</span>
                      <span className="tabular-nums">{formatBDT(previewSale.currentDue, invoiceLang)}</span>
                    </div>
                  </div>
                  {showInvQr && (
                    <InvoiceQrBlock value={encryptedQrCode} lang={invoiceLang} variant="thermal" />
                  )}
                  <div className="text-center text-[10px] text-slate-500 pt-2 border-t border-dashed border-slate-300">
                    {resolvedFooter}
                  </div>
                </div>
              ) : isClassic ? (
                /* ───────── CLASSIC FORMAL LETTERHEAD INVOICE ───────── */
                <div className="bg-white border border-slate-800 p-1.5 print:border-slate-900">
                  <div className="border border-slate-300 p-5 sm:p-8 space-y-6 text-slate-900">
                    {/* Formal Masthead */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b-4 border-double border-slate-800">
                      <div className="flex items-center gap-4 min-w-0">
                        {shop.logoUrl ? (
                          <img
                            src={shop.logoUrl}
                            alt={shop.name}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 object-cover border border-slate-400 p-0.5 bg-white shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 border-2 border-slate-800 flex items-center justify-center font-serif-classic text-2xl font-bold text-slate-900 shrink-0">
                            {shopInitial}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h2 className="font-serif-classic text-2xl font-bold tracking-tight text-slate-900 leading-tight">
                            {shop.name}
                          </h2>
                          {shop.invoiceHeader && (
                            <div className="text-xs italic text-slate-600 mt-0.5">
                              {shop.invoiceHeader}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-600 mt-1">
                            {shop.address} · {shop.mobile}
                          </div>
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0 space-y-1">
                        <div className="font-serif-classic text-xl font-bold text-slate-900 tracking-wide">
                          {resolvedTitle}
                        </div>
                        <div className="text-xs font-mono font-semibold text-slate-800">
                          {previewSale.invoiceNumber}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {formatBDDate(previewSale.date, invoiceLang)}
                        </div>
                      </div>
                    </div>

                    {/* Ruled Metadata Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 border border-slate-400 divide-y sm:divide-y-0 sm:divide-x divide-slate-400 text-xs">
                      <div className="p-4 space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                          {invoiceLang === 'bn' ? 'ক্রেতার বিবরণ' : 'Billed To'}
                        </div>
                        <div className="font-serif-classic text-base font-bold text-slate-900">
                          {previewSale.customerName}
                          {invCustCode && (
                            <span className="ml-2 font-mono text-[11px] font-normal text-slate-500">
                              #{invCustCode}
                            </span>
                          )}
                        </div>
                        {invCustMobile && (
                          <div className="font-mono text-[11px] text-slate-700">
                            {invoiceLang === 'bn' ? 'ফোন:' : 'Phone:'} {invCustMobile}
                            {invCustWhatsapp && invCustWhatsapp !== invCustMobile
                              ? ` · WA: ${invCustWhatsapp}`
                              : ''}
                          </div>
                        )}
                        {invCustAddress && (
                          <div className="text-[11px] text-slate-600 leading-relaxed">
                            {invCustAddress}
                          </div>
                        )}
                        {invCustomEntries.length > 0 && (
                          <div className="text-[11px] text-slate-600 pt-1 flex flex-wrap gap-x-3">
                            {invCustomEntries.map(([k, v]) => (
                              <span key={k}>
                                {k}: <strong className="text-slate-800">{v}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="p-4 grid grid-cols-2 gap-y-2 gap-x-3 content-start">
                        <div>
                          <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                            {invoiceLang === 'bn' ? 'ইনভয়েস নম্বর' : 'Invoice No.'}
                          </div>
                          <div className="font-mono font-semibold text-slate-900 mt-0.5">
                            {previewSale.invoiceNumber}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                            {invoiceLang === 'bn' ? 'তারিখ' : 'Issue Date'}
                          </div>
                          <div className="font-mono font-semibold text-slate-900 mt-0.5">
                            {formatBDDate(previewSale.date, invoiceLang)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                            {invoiceLang === 'bn' ? 'পেমেন্ট মাধ্যম' : 'Payment Mode'}
                          </div>
                          <div className="font-semibold text-slate-900 mt-0.5">
                            {previewSale.paymentMethod}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                            {invoiceLang === 'bn' ? 'অবস্থা' : 'Status'}
                          </div>
                          <div className="font-semibold text-slate-900 mt-0.5">
                            {paymentBadge.label}
                          </div>
                        </div>
                        <div className="col-span-2 pt-1 border-t border-slate-200 text-[11px] text-slate-600">
                          {invoiceLang === 'bn' ? 'ক্যাশিয়ার:' : 'Prepared By:'}{' '}
                          <span className="font-medium text-slate-900">{previewSale.cashierName}</span>
                        </div>
                      </div>
                    </div>

                    {/* Classic Ruled Items Table */}
                    <div className="overflow-x-auto print:overflow-visible">
                      <table className="w-full text-left text-xs border border-slate-400 border-collapse">
                        <thead>
                          <tr className="bg-slate-100 border-b-2 border-slate-800 text-slate-800">
                            <th className="py-2.5 px-3 font-semibold border-r border-slate-300 w-10 text-center">
                              #
                            </th>
                            <th className="py-2.5 px-3 font-semibold border-r border-slate-300">
                              {invoiceLang === 'bn' ? 'পণ্যের বিবরণ' : 'Description of Goods'}
                            </th>
                            <th className="py-2.5 px-3 font-semibold border-r border-slate-300 text-right w-24">
                              {invoiceLang === 'bn' ? 'পরিমাণ' : 'Qty'}
                            </th>
                            <th className="py-2.5 px-3 font-semibold border-r border-slate-300 text-right w-28">
                              {invoiceLang === 'bn' ? 'একক দর' : 'Unit Rate'}
                            </th>
                            <th className="py-2.5 px-3 font-semibold text-right w-32">
                              {invoiceLang === 'bn' ? 'মোট টাকা' : 'Amount'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-300">
                          {previewSale.items.map((item, i) => (
                            <tr key={i}>
                              <td className="py-2.5 px-3 text-center font-mono text-slate-500 border-r border-slate-200">
                                {i + 1}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-900 border-r border-slate-200">
                                {invoiceLang === 'bn' ? item.productNameBn : item.productNameEn}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num border-r border-slate-200 whitespace-nowrap">
                                {item.qty} {item.unit}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num border-r border-slate-200 whitespace-nowrap">
                                {formatBDT(item.unitPrice, invoiceLang)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                                {formatBDT(item.lineTotal, invoiceLang)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Amount in Words + QR + Totals Ledger */}
                    <div className="flex flex-col sm:flex-row items-start justify-between gap-6 pt-1">
                      <div className="space-y-4 w-full sm:max-w-[340px]">
                        <div className="border-t border-b border-slate-300 py-2.5">
                          <div className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                            {invoiceLang === 'bn' ? 'কথায় মোট পরিমাণ' : 'Amount in Words'}
                          </div>
                          <div className="font-serif-classic italic text-sm text-slate-900 mt-0.5 leading-snug">
                            {totalInWords}
                          </div>
                        </div>

                        {showInvQr && (
                          <InvoiceQrBlock
                            value={encryptedQrCode}
                            lang={invoiceLang}
                            variant="classic"
                          />
                        )}
                      </div>

                      <div className="w-full sm:w-72 space-y-1.5 text-xs sm:ml-auto">
                        <div className="flex justify-between py-0.5">
                          <span className="text-slate-600">{invoiceLang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                          <span className="font-mono-num">{formatBDT(previewSale.subtotal, invoiceLang)}</span>
                        </div>
                        {previewSale.discount > 0 && (
                          <div className="flex justify-between py-0.5">
                            <span className="text-slate-600">{invoiceLang === 'bn' ? 'ছাড়' : 'Less: Discount'}</span>
                            <span className="font-mono-num">-{formatBDT(previewSale.discount, invoiceLang)}</span>
                          </div>
                        )}
                        {previewSale.vatAmount > 0 && (
                          <div className="flex justify-between py-0.5">
                            <span className="text-slate-600">
                              {getShopTaxConfig(activeShopData?.shop).taxLabel} ({previewSale.vatPercent}%)
                            </span>
                            <span className="font-mono-num">
                              {formatShopMoney(previewSale.vatAmount, activeShopData?.shop, invoiceLang)}
                            </span>
                          </div>
                        )}
                        {previewSale.deliveryCharge > 0 && (
                          <div className="flex justify-between py-0.5">
                            <span className="text-slate-600">{invoiceLang === 'bn' ? 'ডেলিভারি' : 'Delivery Charge'}</span>
                            <span className="font-mono-num">{formatBDT(previewSale.deliveryCharge, invoiceLang)}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-bold text-sm py-2 mt-1 border-t border-slate-800 border-b-4 border-double border-b-slate-900 text-slate-900">
                          <span className="font-serif-classic tracking-wide">
                            {invoiceLang === 'bn' ? 'সর্বমোট' : 'Grand Total'}
                          </span>
                          <span className="font-mono-num">{formatBDT(previewSale.totalAmount, invoiceLang)}</span>
                        </div>
                        <div className="flex justify-between pt-1.5 text-slate-700">
                          <span>{invoiceLang === 'bn' ? 'পরিশোধিত' : 'Paid Amount'}</span>
                          <span className="font-mono-num font-semibold">{formatBDT(previewSale.paidAmount, invoiceLang)}</span>
                        </div>
                        <div className="flex justify-between text-slate-500">
                          <span>{invoiceLang === 'bn' ? 'পূর্বের বাকি' : 'Previous Balance'}</span>
                          <span className="font-mono-num">{formatBDT(previewSale.previousDue, invoiceLang)}</span>
                        </div>
                        <div className="flex justify-between font-bold text-slate-900 pt-1.5 border-t border-slate-300">
                          <span>{invoiceLang === 'bn' ? 'বর্তমান বাকি' : 'Balance Due'}</span>
                          <span className="font-mono-num">{formatBDT(previewSale.currentDue, invoiceLang)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Classic Signature Block */}
                    <div className="pt-10 border-t border-slate-300 flex flex-wrap items-end justify-between gap-6 text-xs text-slate-600">
                      <div className="text-center border-t border-slate-700 pt-1.5 min-w-[155px]">
                        <div className="text-[11px] font-medium text-slate-800">
                          {invoiceLang === 'bn' ? 'ক্রেতার স্বাক্ষর' : 'Customer Signature'}
                        </div>
                      </div>
                      <div className="text-center text-[11px] italic text-slate-500 max-w-[260px]">
                        {resolvedFooter}
                      </div>
                      <div className="text-center border-t border-slate-700 pt-1.5 min-w-[165px]">
                        <div className="text-[11px] font-semibold text-slate-900">
                          {resolvedSignatory}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* ───────── MODERN ARCHITECTURAL EXECUTIVE INVOICE ───────── */
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden text-slate-900 print:overflow-visible print:border-none print:rounded-none">
                  {/* Top signature bar */}
                  <div className="h-2 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-700" />

                  <div className="p-5 sm:p-8 space-y-7">
                    {/* Executive Header */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5 pb-6 border-b border-slate-200">
                      <div className="flex items-start gap-3.5 min-w-0">
                        {shop.logoUrl ? (
                          <img
                            src={shop.logoUrl}
                            alt={shop.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center font-display text-lg font-bold shrink-0">
                            {shopInitial}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h2 className="text-xl font-display font-bold tracking-tight text-slate-900 leading-tight">
                            {shop.name}
                          </h2>
                          {shop.invoiceHeader && (
                            <div className="text-xs font-medium text-emerald-800 mt-0.5">
                              {shop.invoiceHeader}
                            </div>
                          )}
                          <div className="text-xs text-slate-500 mt-1">
                            {shop.address} · {shop.mobile}
                          </div>
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0 space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-700">
                          {resolvedTitle}
                        </div>
                        <div className="text-xl font-mono font-semibold tracking-tight text-slate-900">
                          {previewSale.invoiceNumber}
                        </div>
                        <div className="text-xs text-slate-500 font-mono">
                          {formatBDDate(previewSale.date, invoiceLang)}
                        </div>
                      </div>
                    </div>

                    {/* Clean Unboxed Metadata Columns */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pb-6 border-b border-slate-100 text-xs">
                      <div className="sm:col-span-2 space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                          {invoiceLang === 'bn' ? 'ক্রেতার বিবরণ' : 'Bill To'}
                        </div>
                        <div className="text-base font-display font-semibold text-slate-900">
                          {previewSale.customerName}
                          {invCustCode && (
                            <span className="ml-2 font-mono text-xs font-normal text-slate-400">
                              {invCustCode}
                            </span>
                          )}
                        </div>
                        {invCustMobile && (
                          <div className="font-mono text-slate-600">
                            {invCustMobile}
                            {invCustWhatsapp && invCustWhatsapp !== invCustMobile
                              ? ` · WA ${invCustWhatsapp}`
                              : ''}
                          </div>
                        )}
                        {invCustAddress && (
                          <div className="text-slate-500 leading-relaxed max-w-md">
                            {invCustAddress}
                          </div>
                        )}
                        {invCustomEntries.length > 0 && (
                          <div className="text-[11px] text-slate-500 pt-1 flex flex-wrap gap-x-4">
                            {invCustomEntries.map(([k, v]) => (
                              <span key={k}>
                                {k}: <strong className="text-slate-800">{v}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2.5 sm:text-right">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                            {invoiceLang === 'bn' ? 'পেমেন্ট' : 'Payment'}
                          </div>
                          <div className="font-semibold text-slate-900 mt-0.5">
                            {previewSale.paymentMethod} · {paymentBadge.label}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                            {invoiceLang === 'bn' ? 'ক্যাশিয়ার' : 'Issued By'}
                          </div>
                          <div className="font-medium text-slate-700 mt-0.5">
                            {previewSale.cashierName}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Executive Line-Item Table */}
                    <div className="overflow-x-auto rounded-lg border border-slate-200 print:overflow-visible print:rounded-none">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-900 text-white text-[11px] tracking-wide">
                            <th className="py-3 px-3.5 font-semibold w-10">#</th>
                            <th className="py-3 px-3.5 font-semibold">
                              {invoiceLang === 'bn' ? 'পণ্যের বিবরণ' : 'Item Description'}
                            </th>
                            <th className="py-3 px-3.5 font-semibold text-right">
                              {invoiceLang === 'bn' ? 'পরিমাণ' : 'Quantity'}
                            </th>
                            <th className="py-3 px-3.5 font-semibold text-right">
                              {invoiceLang === 'bn' ? 'একক দর' : 'Unit Rate'}
                            </th>
                            <th className="py-3 px-3.5 font-semibold text-right">
                              {invoiceLang === 'bn' ? 'মোট' : 'Line Total'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {previewSale.items.map((item, i) => (
                            <tr key={i} className="even:bg-slate-50/60">
                              <td className="py-3 px-3.5 font-mono text-slate-400">
                                {String(i + 1).padStart(2, '0')}
                              </td>
                              <td className="py-3 px-3.5 font-medium text-slate-900">
                                {invoiceLang === 'bn' ? item.productNameBn : item.productNameEn}
                              </td>
                              <td className="py-3 px-3.5 text-right font-mono-num text-slate-700 whitespace-nowrap">
                                {item.qty} {item.unit}
                              </td>
                              <td className="py-3 px-3.5 text-right font-mono-num text-slate-600 whitespace-nowrap">
                                {formatBDT(item.unitPrice, invoiceLang)}
                              </td>
                              <td className="py-3 px-3.5 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                                {formatBDT(item.lineTotal, invoiceLang)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* QR Verification + Totals Ledger */}
                    <div className="flex flex-col sm:flex-row items-start justify-between gap-6 pt-1">
                      <div className="space-y-4 w-full sm:max-w-[340px]">
                        {showInvQr && (
                          <InvoiceQrBlock
                            value={encryptedQrCode}
                            lang={invoiceLang}
                            variant="modern"
                          />
                        )}
                        <div className="space-y-0.5">
                          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                            {invoiceLang === 'bn' ? 'কথায় মোট পরিমাণ' : 'Amount in Words'}
                          </div>
                          <div className="text-xs italic text-slate-600 leading-relaxed">
                            {totalInWords}
                          </div>
                        </div>
                      </div>

                      <div className="w-full sm:w-80 space-y-2 text-xs sm:ml-auto">
                        <div className="flex justify-between px-1">
                          <span className="text-slate-500">{invoiceLang === 'bn' ? 'সাবটোটাল' : 'Subtotal'}</span>
                          <span className="font-mono-num text-slate-800">{formatBDT(previewSale.subtotal, invoiceLang)}</span>
                        </div>
                        {previewSale.discount > 0 && (
                          <div className="flex justify-between px-1">
                            <span className="text-slate-500">{invoiceLang === 'bn' ? 'ছাড়' : 'Discount'}</span>
                            <span className="font-mono-num text-slate-800">-{formatBDT(previewSale.discount, invoiceLang)}</span>
                          </div>
                        )}
                        {previewSale.vatAmount > 0 && (
                          <div className="flex justify-between px-1">
                            <span className="text-slate-500">
                              {getShopTaxConfig(activeShopData?.shop).taxLabel} ({previewSale.vatPercent}%)
                            </span>
                            <span className="font-mono-num text-slate-800">
                              {formatShopMoney(previewSale.vatAmount, activeShopData?.shop, invoiceLang)}
                            </span>
                          </div>
                        )}
                        {previewSale.deliveryCharge > 0 && (
                          <div className="flex justify-between px-1">
                            <span className="text-slate-500">{invoiceLang === 'bn' ? 'ডেলিভারি' : 'Delivery'}</span>
                            <span className="font-mono-num text-slate-800">{formatBDT(previewSale.deliveryCharge, invoiceLang)}</span>
                          </div>
                        )}

                        <div className="flex items-center justify-between bg-slate-900 text-white px-3.5 py-2.5 rounded-lg font-semibold text-sm">
                          <span>{invoiceLang === 'bn' ? 'সর্বমোট' : 'Total Amount'}</span>
                          <span className="font-mono-num">{formatBDT(previewSale.totalAmount, invoiceLang)}</span>
                        </div>

                        <div className="flex justify-between px-1 text-emerald-700 font-medium">
                          <span>{invoiceLang === 'bn' ? 'পরিশোধিত' : 'Paid Amount'}</span>
                          <span className="font-mono-num">{formatBDT(previewSale.paidAmount, invoiceLang)}</span>
                        </div>
                        <div className="flex justify-between px-1 text-slate-500">
                          <span>{invoiceLang === 'bn' ? 'পূর্বের বাকি' : 'Previous Due'}</span>
                          <span className="font-mono-num">{formatBDT(previewSale.previousDue, invoiceLang)}</span>
                        </div>
                        <div className="flex justify-between px-3.5 py-2 rounded-lg bg-slate-50 border border-slate-200 font-semibold text-slate-900">
                          <span>{invoiceLang === 'bn' ? 'বর্তমান বাকি' : 'Balance Due'}</span>
                          <span
                            className={`font-mono-num ${
                              previewSale.currentDue > 0 ? 'text-amber-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatBDT(previewSale.currentDue, invoiceLang)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Footer */}
                    <div className="pt-8 border-t border-slate-200 flex flex-wrap items-end justify-between gap-6 text-xs text-slate-500">
                      <div className="max-w-sm leading-relaxed">{resolvedFooter}</div>
                      <div className="text-center min-w-[170px] ml-auto">
                        <div className="border-b border-slate-400 h-8 mb-1.5" />
                        <div className="text-[11px] font-semibold text-slate-800">
                          {resolvedSignatory}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          </PrintPortal>
        );
      })()}

      <BarcodeCameraModal
        open={showCameraScanner}
        language={language}
        onClose={() => setShowCameraScanner(false)}
        onDetected={(code) => processBarcodeScan(code)}
      />
    </div>
  );
};
