import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Download,
  Edit3,
  Languages,
  Lock,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { suggestBengaliProductName } from '../../lib/api';
import { compressImageFileToDataUrl, exportRowsToExcel } from '../../lib/exportUtils';
import {
  completePendingPutawayTransaction,
  deleteShopSubdoc,
  executePurchaseTransaction,
  logShopActivity,
  makeId,
  recordPlatformAuditNotification,
  upsertShopSubdoc,
} from '../../lib/firestoreService';
import { formatBDDate, formatBDT, lookupLocalBengaliDictionary, todayISO } from '../../lib/i18n';
import { classifyProductExpiry, getExpiryLabel } from '../../lib/inventoryAlerts';
import { normalizeProductKey } from '../../lib/inventoryCatalog';
import { maskLocationForNonTransferViews } from '../../lib/tenantSecurity';
import {
  adjustLocationStockMap,
  deductStockAcrossLocations,
  formatLocationStockBreakdown,
  getProductLocationStocks,
  sumLocationStocks,
} from '../../lib/locationStock';
import { hasPermission } from '../../lib/permissions';
import {
  doesProductBelongToCatalog,
  findProductByScanQuery,
  formatProductNumber,
  getCatalogTemplateMeta,
  getNextProductNumber,
  inferShopCatalogKey,
  mergeTemplateCatalogWithoutDuplicates,
  resolveProductCatalogKey,
} from '../../lib/shopCatalogTemplates';
import {
  getEffectiveEnabledModules,
  getEffectiveProductPermissions,
  isProductAllowedInModule,
  isShopModuleEnabled,
  PRODUCT_MODULE_RULES,
} from '../../lib/shopModules';
import {
  calculatePriceForUnit,
  convertToBaseQty,
  formatStockSummary,
  getDefaultConversionsForBase,
  STANDARD_UNITS,
} from '../../lib/units';
import { triggerPrint } from '../../lib/printUtils';
import { useBackLayer } from '../../lib/usePortalHistory';
import { InventoryLog, Product, Purchase } from '../../types';
import { BarcodeCameraModal, BarcodeSvg, QrCodeImg } from '../BarcodeQr';
import { CustomDocumentInvoice } from './CustomDocumentInvoice';
import { LocationTransfersPanel } from './LocationTransfersPanel';

type SubTab = 'products' | 'inventory' | 'transfers' | 'barcodes';

export const ProductsAndInventory: React.FC<{ initialSubTab?: SubTab }> = ({
  initialSubTab = 'products',
}) => {
  const { activeShopData, session, language, refreshActiveShop } = useApp();
  const [subTab, setSubTab] = useState<SubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Product Form Modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [translating, setTranslating] = useState(false);
  const [form, setForm] = useState({
    productNumber: '',
    nameEn: '',
    nameBn: '',
    code: '',
    barcode: '',
    category: 'General',
    brand: '',
    description: '',
    purchasePrice: 0,
    sellingPrice: 0,
    wholesalePrice: 0,
    openingStock: 0,
    currentStock: 0,
    minStock: 10,
    baseUnit: 'PCS',
    mfgDate: '',
    expiryDate: '',
    supplierId: '',
    warehouse: 'Main Store',
    imageUrl: '',
    unitConversions: { PCS: 1, CTN: 24, Dozen: 12 } as Record<string, number>,
    customFields: {} as Record<string, string>,
    allowedModules: ['pos', 'inventory', 'purchases', 'barcodes'] as ('pos' | 'inventory' | 'purchases' | 'barcodes')[],
  });
  const [newConvUnit, setNewConvUnit] = useState('Bag');
  const [newConvFactor, setNewConvFactor] = useState(50);

  // Inventory Adjustment Modal
  const [adjForm, setAdjForm] = useState({
    productId: '',
    type: 'stock_in' as InventoryLog['type'],
    qty: 1,
    unit: 'PCS',
    warehouseTo: 'Main Store',
    note: '',
  });

  // Barcode Scanner Lookup & Label Print State
  const [productScanInput, setProductScanInput] = useState('');
  const [scannedProductId, setScannedProductId] = useState<string>('');
  const [scanError, setScanError] = useState<string>('');
  const [showCameraScanner, setShowCameraScanner] = useState(false);

  const [selectedBarcodeProduct, setSelectedBarcodeProduct] = useState<string>('');
  const [labelCopies, setLabelCopies] = useState<number>(6);
  const [barcodePrintMode, setBarcodePrintMode] = useState<'single' | 'batch'>('single');
  const [batchProductIds, setBatchProductIds] = useState<string[]>([]);
  const [batchCopiesPerProduct, setBatchCopiesPerProduct] = useState<number>(2);
  const [barcodeLabelLayout, setBarcodeLabelLayout] = useState<'grid' | 'thermal'>('grid');
  const [showQrOnLabel, setShowQrOnLabel] = useState<boolean>(true);
  const [showPriceOnLabel, setShowPriceOnLabel] = useState<boolean>(true);
  const [previewPutawayDoc, setPreviewPutawayDoc] = useState<Purchase | null>(null);

  useBackLayer(showModal, () => setShowModal(false));
  useBackLayer(showCameraScanner, () => setShowCameraScanner(false));
  useBackLayer(Boolean(previewPutawayDoc), () => setPreviewPutawayDoc(null));

  const shop = activeShopData?.shop;
  const shopCatalogKey = inferShopCatalogKey(shop);
  const shopCatalogMeta = getCatalogTemplateMeta(shopCatalogKey);
  const rawProducts = activeShopData?.products || [];
  const products = useMemo(
    () => rawProducts.filter((p) => doesProductBelongToCatalog(p, shopCatalogKey)),
    [rawProducts, shopCatalogKey]
  );
  const suppliers = activeShopData?.suppliers || [];
  const purchases = activeShopData?.purchases || [];
  const inventoryLogs = activeShopData?.inventoryLogs || [];
  const locationTransfers = activeShopData?.locationTransfers || [];

  const canManageProducts = session ? hasPermission(session.permissions, 'products.manage') : false;
  const canViewCost = session ? hasPermission(session.permissions, 'products.view_cost') : false;
  const canManageInventory = session ? hasPermission(session.permissions, 'inventory.manage') : false;

  const shopProdPerms = getEffectiveProductPermissions(shop);
  const canAddProducts = canManageProducts && shopProdPerms.canAdd && isShopModuleEnabled(shop, 'products');
  const canEditProducts = canManageProducts && shopProdPerms.canEdit && isShopModuleEnabled(shop, 'products');
  const canDeleteProducts = canManageProducts && shopProdPerms.canDelete && isShopModuleEnabled(shop, 'products');
  const enabledShopModules = getEffectiveEnabledModules(shop);
  const inventoryEligibleProducts = useMemo(
    () => products.filter((p) => isProductAllowedInModule(p, shop, 'inventory')),
    [products, shop]
  );
  const barcodeEligibleProducts = useMemo(
    () => products.filter((p) => isProductAllowedInModule(p, shop, 'barcodes')),
    [products, shop]
  );

  const pendingPutaways = useMemo(
    () => purchases.filter((p) => p.status === 'pending_putaway'),
    [purchases]
  );

  const pendingTransferCount = useMemo(
    () =>
      locationTransfers.filter(
        (tr) => tr.status === 'in_transit' || tr.status === 'partially_received'
      ).length,
    [locationTransfers]
  );

  const allUnits = useMemo(
    () => Array.from(new Set([...STANDARD_UNITS, ...(shop?.customUnits || [])])),
    [shop?.customUnits]
  );

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      const cleanQ = q.replace(/^#/, '');
      return (
        p.nameEn.toLowerCase().includes(q) ||
        p.nameBn.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        (p.productNumber || '').toLowerCase().includes(cleanQ) ||
        p.brand.toLowerCase().includes(q)
      );
    });
  }, [products, search, categoryFilter]);

  const liveScannedMatch = useMemo(() => {
    if (productScanInput.trim()) {
      const hit = findProductByScanQuery(products, productScanInput);
      if (hit) return hit;
    }
    if (scannedProductId) {
      return products.find((p) => p.id === scannedProductId) || null;
    }
    return null;
  }, [products, productScanInput, scannedProductId]);

  const categoryStockSummary = useMemo(() => {
    const map = new Map<string, { category: string; count: number; totalUnits: number; value: number }>();
    for (const p of products) {
      const cat = p.category || 'Uncategorized';
      const prev = map.get(cat) || { category: cat, count: 0, totalUnits: 0, value: 0 };
      prev.count += 1;
      prev.totalUnits += Math.max(0, p.currentStock);
      prev.value += Math.max(0, p.currentStock) * p.sellingPrice;
      map.set(cat, prev);
    }
    return Array.from(map.values());
  }, [products]);

  if (!activeShopData || !session || !shop) return null;

  const openNewProduct = () => {
    if (!canAddProducts) return;
    const defaultBase = shopCatalogMeta.defaultBaseUnit || 'PCS';
    const nextNum = getNextProductNumber(products);
    const nextCode = `${shopCatalogKey.slice(0, 2).toUpperCase()}-${String(products.length + 101)}`;
    const barcode = `894${String(Date.now()).slice(-10)}`;
    const defaultRules = PRODUCT_MODULE_RULES.filter((r) => enabledShopModules.includes(r.shopModule)).map(
      (r) => r.key
    );
    setEditing(null);
    setForm({
      productNumber: nextNum,
      nameEn: '',
      nameBn: '',
      code: nextCode,
      barcode,
      category: shopCatalogMeta.suggestedCategories[0] || 'General',
      brand: '',
      description: '',
      purchasePrice: 0,
      sellingPrice: 0,
      wholesalePrice: 0,
      openingStock: 0,
      currentStock: 0,
      minStock: shop.lowStockThresholdDefault || 10,
      baseUnit: defaultBase,
      mfgDate: '',
      expiryDate: '',
      supplierId: suppliers[0]?.id || '',
      warehouse: shop.warehouses[0] || 'Main Store',
      imageUrl: '',
      unitConversions: getDefaultConversionsForBase(defaultBase),
      customFields: {},
      allowedModules: defaultRules.length > 0 ? defaultRules : ['pos', 'inventory', 'purchases', 'barcodes'],
    });
    setShowModal(true);
  };

  const openEditProduct = (p: Product) => {
    if (!canEditProducts) return;
    setEditing(p);
    setForm({
      productNumber: p.productNumber || '',
      nameEn: p.nameEn,
      nameBn: p.nameBn,
      code: p.code,
      barcode: p.barcode,
      category: p.category,
      brand: p.brand,
      description: p.description,
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
      wholesalePrice: p.wholesalePrice,
      openingStock: p.openingStock,
      currentStock: p.currentStock,
      minStock: p.minStock,
      baseUnit: p.baseUnit,
      mfgDate: p.mfgDate || '',
      expiryDate: p.expiryDate || '',
      supplierId: p.supplierId || '',
      warehouse: p.warehouse || 'Main Store',
      imageUrl: p.imageUrl || '',
      unitConversions: { ...(p.unitConversions || { [p.baseUnit]: 1 }) },
      customFields: { ...(p.customFields || {}) },
      allowedModules:
        p.allowedModules && p.allowedModules.length > 0
          ? p.allowedModules
          : ['pos', 'inventory', 'purchases', 'barcodes'],
    });
    setShowModal(true);
  };

  const handleEnglishNameChange = (val: string) => {
    const dictHit = !form.nameBn ? lookupLocalBengaliDictionary(val) : null;
    setForm((prev) => ({
      ...prev,
      nameEn: val,
      nameBn: dictHit && !prev.nameBn ? dictHit : prev.nameBn,
    }));
  };

  const handleSuggestBengali = async () => {
    if (!form.nameEn.trim()) return;
    setTranslating(true);
    setNotice('');
    try {
      const res = await suggestBengaliProductName(form.nameEn, form.category);
      if (res.nameBn) {
        setForm((prev) => ({ ...prev, nameBn: res.nameBn }));
      }
    } catch (err: unknown) {
      const local = lookupLocalBengaliDictionary(form.nameEn);
      if (local) {
        setForm((prev) => ({ ...prev, nameBn: local }));
      } else {
        setNotice(err instanceof Error ? err.message : 'Translation suggestion unavailable.');
      }
    } finally {
      setTranslating(false);
    }
  };

  const mismatchedProducts = useMemo(
    () => rawProducts.filter((p) => !doesProductBelongToCatalog(p, shopCatalogKey)),
    [rawProducts, shopCatalogKey]
  );

  const handleCleanOffCategoryItems = async () => {
    if (!canDeleteProducts || mismatchedProducts.length === 0) return;
    setBusy(true);
    setNotice('');
    try {
      for (const item of mismatchedProducts) {
        await deleteShopSubdoc(shop.id, 'products', item.id);
      }
      localStorage.setItem(`dokanos_catalog_clean_v4_${shop.id}`, '1');
      await refreshActiveShop();
      setNotice(
        language === 'bn'
          ? `অন্য ক্যাটাগরির ${mismatchedProducts.length}টি পণ্য সরানো হয়েছে।`
          : `Removed ${mismatchedProducts.length} off-category item(s) from ${shop.name}.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleImportPdfCatalog = async () => {
    if (!canAddProducts) return;
    setBusy(true);
    setNotice('');
    try {
      const primaryWarehouse = shop.warehouses?.[0] || 'Main Store';
      const { added } = mergeTemplateCatalogWithoutDuplicates(
        products,
        shopCatalogKey,
        shop.id,
        shop.shopCode,
        undefined,
        ['pos', 'inventory', 'purchases', 'barcodes'],
        `${session.actorName} (${session.role})`,
        primaryWarehouse
      );
      for (const item of added) {
        await upsertShopSubdoc(shop.id, 'products', item);
      }
      if (added.length > 0) {
        setCategoryFilter('all');
        await logShopActivity(
          shop.id,
          'PDF_CATALOG_IMPORTED',
          'Products',
          session.actorName,
          session.role,
          `Added ${added.length} unique items from ${shopCatalogMeta.labelEn} catalog`
        );
        await recordPlatformAuditNotification({
          actorName: session.actorName,
          actorUsername: session.actorUsername,
          actorRole: session.role,
          shopId: shop.id,
          shopCode: shop.shopCode,
          shopName: shop.name,
          module: 'Shop Products',
          action: 'SHOP_CATALOG_IMPORTED',
          details: `Permitted shop loaded ${added.length} ${shopCatalogMeta.labelEn} item(s) in ${shop.name}`,
          changes: [`Added items: ${added.length}`],
          severity: 'info',
        });
      }
      await refreshActiveShop();
      setNotice(
        added.length > 0
          ? language === 'bn'
            ? `${shopCatalogMeta.labelBn} ক্যাটালগের ${added.length}টি নতুন পণ্য যোগ করা হয়েছে।`
            : `Added ${added.length} unique items from the ${shopCatalogMeta.labelEn} catalog.`
          : language === 'bn'
            ? 'তালিকার সব পণ্য ইতিমধ্যে যোগ করা আছে।'
            : 'All report items are already in the catalog.'
      );
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Failed to import catalog items.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearAllProducts = async () => {
    if (!canDeleteProducts || products.length === 0) return;
    setBusy(true);
    setNotice('');
    try {
      const count = products.length;
      for (const p of products) {
        await deleteShopSubdoc(shop.id, 'products', p.id);
      }
      await logShopActivity(
        shop.id,
        'PRODUCTS_CLEARED_ALL',
        'Products',
        session.actorName,
        session.role,
        `Deleted all ${count} products from catalog`
      );
      await recordPlatformAuditNotification({
        actorName: session.actorName,
        actorUsername: session.actorUsername,
        actorRole: session.role,
        shopId: shop.id,
        shopCode: shop.shopCode,
        shopName: shop.name,
        module: 'Shop Products',
        action: 'SHOP_CLEARED_PRODUCTS',
        details: `Permitted shop deleted all ${count} products from ${shop.name}`,
        changes: [`Removed count: ${count}`],
        severity: 'warning',
      });
      await refreshActiveShop();
      setConfirmClearAll(false);
      setNotice(`Deleted all ${count} products.`);
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Failed to delete products.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing && !canEditProducts) return;
    if (!editing && !canAddProducts) return;
    setBusy(true);
    setNotice('');
    try {
      const id = editing ? editing.id : makeId('prod');
      const now = new Date().toISOString();
      const supplier = suppliers.find((s) => s.id === form.supplierId);
      const conversions = {
        ...form.unitConversions,
        [form.baseUnit]: 1,
      };
      const resolvedNameEn = form.nameEn.trim() || form.nameBn.trim() || `Grocery Item ${products.length + 1}`;
      const resolvedNameBn = form.nameBn.trim() || form.nameEn.trim() || resolvedNameEn;
      const resolvedCode = form.code.trim() || `PRD-${String(products.length + 1001)}`;
      const resolvedBarcode = form.barcode.trim() || resolvedCode;

      const normalizedNewName = normalizeProductKey(resolvedNameEn);
      const normalizedNewCode = resolvedCode.trim().toLowerCase();
      const duplicateMatch = products.find(
        (p) =>
          p.id !== editing?.id &&
          (normalizeProductKey(p.nameEn) === normalizedNewName ||
            (normalizedNewCode && p.code.trim().toLowerCase() === normalizedNewCode))
      );
      if (duplicateMatch) {
        setNotice(
          language === 'bn'
            ? `"${duplicateMatch.nameEn}" (${duplicateMatch.code}) ইতিমধ্যে তালিকায় আছে — একই পণ্য দুইবার যোগ করা যাবে না।`
            : `"${duplicateMatch.nameEn}" (${duplicateMatch.code}) already exists in your catalog.`
        );
        setBusy(false);
        return;
      }
      const allowedModuleRules = form.allowedModules.filter((ruleKey) => {
        const meta = PRODUCT_MODULE_RULES.find((r) => r.key === ruleKey);
        return meta ? enabledShopModules.includes(meta.shopModule) : false;
      });
      const targetWarehouse = form.warehouse || 'Main Store';
      const nextCurrentStock = editing
        ? Number(form.currentStock) || 0
        : Number(form.openingStock) || 0;
      const nextLocationStocks = (() => {
        if (!editing) {
          return { [targetWarehouse]: nextCurrentStock };
        }
        const existingMap = getProductLocationStocks(editing, targetWarehouse);
        const existingTotal = sumLocationStocks(existingMap);
        const delta = Number((nextCurrentStock - existingTotal).toFixed(4));
        if (Math.abs(delta) < 0.0001) {
          return existingMap;
        }
        const atTarget = existingMap[targetWarehouse] || 0;
        const updatedAtTarget = Math.max(0, Number((atTarget + delta).toFixed(4)));
        return {
          ...existingMap,
          [targetWarehouse]: updatedAtTarget,
        };
      })();

      const targetCatalogKey = editing
        ? resolveProductCatalogKey(editing) || shopCatalogKey
        : shopCatalogKey;

      const resolvedProductNumber =
        form.productNumber.trim().replace(/^#/, '') ||
        editing?.productNumber ||
        getNextProductNumber(products);

      const record: Product = {
        id,
        shopId: shop.id,
        catalogKey: targetCatalogKey,
        productNumber: resolvedProductNumber,
        nameEn: resolvedNameEn,
        nameBn: resolvedNameBn,
        code: resolvedCode,
        barcode: resolvedBarcode,
        qrData: `${shop.shopCode}:${resolvedCode}`,
        imageUrl: form.imageUrl,
        category: form.category.trim() || 'General',
        brand: form.brand.trim(),
        description: form.description.trim(),
        purchasePrice: Number(form.purchasePrice) || 0,
        sellingPrice: Number(form.sellingPrice) || 0,
        wholesalePrice: Number(form.wholesalePrice) || 0,
        openingStock: Number(form.openingStock) || 0,
        currentStock: sumLocationStocks(nextLocationStocks),
        minStock: Number(form.minStock) || 0,
        baseUnit: form.baseUnit,
        unitConversions: conversions,
        mfgDate: form.mfgDate,
        expiryDate: form.expiryDate,
        supplierId: supplier?.id || '',
        supplierName: supplier?.company || supplier?.name || '',
        warehouse: targetWarehouse,
        locationStocks: nextLocationStocks,
        damagedQty: editing?.damagedQty || 0,
        expiredQty: editing?.expiredQty || 0,
        returnedQty: editing?.returnedQty || 0,
        allowedModules: allowedModuleRules.length ? allowedModuleRules : ['pos', 'inventory'],
        managedBy: `${session.actorName} (${session.role})`,
        customFields: form.customFields,
        createdAt: editing?.createdAt || now,
        updatedAt: now,
      };

      await upsertShopSubdoc(shop.id, 'products', record);
      await logShopActivity(
        shop.id,
        editing ? 'PRODUCT_UPDATED' : 'PRODUCT_CREATED',
        'Products',
        session.actorName,
        session.role,
        `${record.code} · ${record.nameEn} (${record.currentStock} ${record.baseUnit})`,
        id
      );
      await recordPlatformAuditNotification({
        actorName: session.actorName,
        actorUsername: session.actorUsername,
        actorRole: session.role,
        shopId: shop.id,
        shopCode: shop.shopCode,
        shopName: shop.name,
        module: 'Shop Products',
        action: editing ? 'SHOP_PRODUCT_UPDATED' : 'SHOP_PRODUCT_ADDED',
        details: `Permitted shop ${editing ? 'updated' : 'added'} product "${record.nameEn}" (${record.code})`,
        changes: [`Selling Price: ৳${record.sellingPrice}`, `Rules: ${(record.allowedModules || []).join(', ')}`],
        severity: 'info',
      });
      await refreshActiveShop();
      setShowModal(false);
      setNotice(`Saved product "${record.nameEn}".`);
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    if (!canDeleteProducts) return;
    setBusy(true);
    try {
      await deleteShopSubdoc(shop.id, 'products', p.id);
      await logShopActivity(
        shop.id,
        'PRODUCT_DELETED',
        'Products',
        session.actorName,
        session.role,
        `Deleted ${p.code} (${p.nameEn})`,
        p.id
      );
      await recordPlatformAuditNotification({
        actorName: session.actorName,
        actorUsername: session.actorUsername,
        actorRole: session.role,
        shopId: shop.id,
        shopCode: shop.shopCode,
        shopName: shop.name,
        module: 'Shop Products',
        action: 'SHOP_PRODUCT_DELETED',
        details: `Permitted shop deleted product "${p.nameEn}" (${p.code})`,
        changes: [`SKU: ${p.code}`],
        severity: 'warning',
      });
      await refreshActiveShop();
      setNotice(`Deleted "${p.nameEn}".`);
    } finally {
      setBusy(false);
    }
  };

  const handleInventoryMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const product = products.find((p) => p.id === adjForm.productId);
    if (!product) return;
    setBusy(true);
    setNotice('');
    try {
      const baseQty = convertToBaseQty(
        Number(adjForm.qty) || 0,
        adjForm.unit,
        product.baseUnit,
        product.unitConversions
      );

      if (
        adjForm.type === 'pending_putaway' ||
        adjForm.type === 'requisition' ||
        adjForm.type === 'pr_cash'
      ) {
        const docType =
          adjForm.type === 'pending_putaway'
            ? 'PENDING_PUTAWAY'
            : adjForm.type === 'pr_cash'
              ? 'PR_CASH'
              : 'PR';
        const refNo = `${shop.shopCode}-${docType}-${String(purchases.length + 1).padStart(4, '0')}`;
        const lineTotal = Number((baseQty * (product.purchasePrice || 0)).toFixed(2));
        const createdDoc = await executePurchaseTransaction(
          shop.id,
          {
            shopId: shop.id,
            referenceNo: refNo,
            type: docType,
            supplierId: '',
            supplierName:
              adjForm.type === 'pending_putaway'
                ? `Receiving Bay → ${adjForm.warehouseTo || product.warehouse}`
                : adjForm.type === 'pr_cash'
                  ? 'Cash Requisition'
                  : 'Internal Requisition',
            items: [
              {
                productId: product.id,
                productName: product.nameEn,
                qty: Number(adjForm.qty) || 0,
                unit: adjForm.unit,
                baseQty,
                unitPrice: product.purchasePrice || 0,
                total: lineTotal,
              },
            ],
            subtotal: lineTotal,
            discount: 0,
            charges: 0,
            totalAmount: lineTotal,
            paidAmount: adjForm.type === 'pr_cash' ? lineTotal : 0,
            dueAmount: 0,
            paymentMethod: 'Cash',
            status: adjForm.type === 'pending_putaway' ? 'pending_putaway' : 'requisition',
            warehouseFrom: adjForm.type === 'pending_putaway' ? 'Receiving Bay' : undefined,
            warehouseTo: adjForm.type === 'pending_putaway' ? adjForm.warehouseTo || product.warehouse : undefined,
            date: todayISO(),
            note: adjForm.note.trim() || adjForm.type.replace(/_/g, ' '),
            createdAt: new Date().toISOString(),
          },
          session.actorName,
          session.role
        );
        await refreshActiveShop();
        setNotice(`Created ${adjForm.type.replace(/_/g, ' ')} (${refNo}) for ${product.nameEn}.`);
        setAdjForm((prev) => ({ ...prev, note: '' }));
        setPreviewPutawayDoc(createdDoc);
        return;
      }

      let nextStock = product.currentStock;
      let nextLocationStocks = getProductLocationStocks(product, shop.warehouses?.[0] || 'Main Store');
      let damagedQty = product.damagedQty || 0;
      let expiredQty = product.expiredQty || 0;
      let returnedQty = product.returnedQty || 0;
      let nextWarehouse = product.warehouse;

      if (
        adjForm.type === 'stock_in' ||
        adjForm.type === 'grn' ||
        adjForm.type === 'transfer_inbound'
      ) {
        const targetWh = adjForm.warehouseTo || product.warehouse || 'Main Store';
        const state = adjustLocationStockMap(product, targetWh, baseQty);
        nextStock = state.currentStock;
        nextLocationStocks = state.locationStocks;
        nextWarehouse = targetWh;
      } else if (adjForm.type === 'returned' || adjForm.type === 'return_inward') {
        const state = adjustLocationStockMap(product, product.warehouse || 'Main Store', baseQty);
        nextStock = state.currentStock;
        nextLocationStocks = state.locationStocks;
        returnedQty += baseQty;
      } else if (
        adjForm.type === 'stock_out' ||
        adjForm.type === 'adjustment' ||
        adjForm.type === 'return_outward' ||
        adjForm.type === 'transfer_outbound'
      ) {
        const state = deductStockAcrossLocations(
          product,
          baseQty,
          adjForm.warehouseTo || product.warehouse || 'Main Store'
        );
        nextStock = state.currentStock;
        nextLocationStocks = state.locationStocks;
      } else if (adjForm.type === 'damaged') {
        const state = deductStockAcrossLocations(product, baseQty, product.warehouse || 'Main Store');
        nextStock = state.currentStock;
        nextLocationStocks = state.locationStocks;
        damagedQty += baseQty;
      } else if (adjForm.type === 'expired') {
        const state = deductStockAcrossLocations(product, baseQty, product.warehouse || 'Main Store');
        nextStock = state.currentStock;
        nextLocationStocks = state.locationStocks;
        expiredQty += baseQty;
      } else if (adjForm.type === 'transfer') {
        const fromWh = product.warehouse || 'Main Store';
        const toWh = adjForm.warehouseTo || fromWh;
        if (fromWh !== toWh && baseQty > 0) {
          const outState = adjustLocationStockMap(product, fromWh, -baseQty);
          const inState = adjustLocationStockMap(
            { ...product, locationStocks: outState.locationStocks, currentStock: outState.currentStock },
            toWh,
            baseQty
          );
          nextStock = inState.currentStock;
          nextLocationStocks = inState.locationStocks;
        }
        nextWarehouse = toWh;
      }

      await upsertShopSubdoc(shop.id, 'products', {
        ...product,
        currentStock: Number(nextStock.toFixed(4)),
        locationStocks: nextLocationStocks,
        damagedQty,
        expiredQty,
        returnedQty,
        warehouse: nextWarehouse,
        updatedAt: new Date().toISOString(),
      });

      const log: InventoryLog = {
        id: makeId('inv'),
        shopId: shop.id,
        type: adjForm.type,
        productId: product.id,
        productName: product.nameEn,
        qty: Number(adjForm.qty) || 0,
        unit: adjForm.unit,
        baseQty,
        warehouseFrom: product.warehouse,
        warehouseTo:
          adjForm.type === 'transfer' ||
          adjForm.type === 'transfer_inbound' ||
          adjForm.type === 'transfer_outbound'
            ? adjForm.warehouseTo
            : undefined,
        note: adjForm.note.trim() || adjForm.type.replace(/_/g, ' '),
        actorName: session.actorName,
        date: todayISO(),
        createdAt: new Date().toISOString(),
      };
      await upsertShopSubdoc(shop.id, 'inventoryLogs', log);
      await refreshActiveShop();
      setNotice(`Recorded ${adjForm.type.replace(/_/g, ' ')} for ${product.nameEn}.`);
      setAdjForm((prev) => ({ ...prev, note: '' }));
    } finally {
      setBusy(false);
    }
  };

  const handleCompletePutaway = async (purchaseId: string, refNo: string, targetWh?: string) => {
    setBusy(true);
    try {
      await completePendingPutawayTransaction(
        shop.id,
        purchaseId,
        session.actorName,
        session.role,
        targetWh
      );
      await refreshActiveShop();
      setNotice(`Completed putaway for ${refNo}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleLookupByBarcode = (rawCode: string) => {
    const queryStr = rawCode.trim();
    if (!queryStr) return;
    const match = findProductByScanQuery(products, queryStr);
    if (match) {
      setScannedProductId(match.id);
      setScanError('');
      setProductScanInput(queryStr);
    } else {
      setScannedProductId('');
      setScanError(
        language === 'bn'
          ? `"${queryStr}" বারকোড বা প্রোডাক্ট নম্বরের কোনো পণ্য পাওয়া যায়নি।`
          : `No product matched barcode / product # "${queryStr}".`
      );
    }
  };

  const barcodeProd =
    barcodeEligibleProducts.find((p) => p.id === selectedBarcodeProduct) || barcodeEligibleProducts[0];

  const batchSelectedProducts = useMemo(() => {
    if (batchProductIds.length === 0) return barcodeEligibleProducts.slice(0, 12);
    const idSet = new Set(batchProductIds);
    return barcodeEligibleProducts.filter((p) => idSet.has(p.id));
  }, [barcodeEligibleProducts, batchProductIds]);

  const printableLabels = useMemo(() => {
    if (barcodePrintMode === 'single') {
      if (!barcodeProd) return [];
      return Array.from({ length: labelCopies }).map((_, copyIdx) => ({
        key: `${barcodeProd.id}_${copyIdx}`,
        product: barcodeProd,
      }));
    }
    const items: { key: string; product: Product }[] = [];
    batchSelectedProducts.forEach((prod) => {
      for (let i = 0; i < batchCopiesPerProduct; i++) {
        items.push({ key: `${prod.id}_${i}`, product: prod });
      }
    });
    return items;
  }, [barcodePrintMode, barcodeProd, labelCopies, batchSelectedProducts, batchCopiesPerProduct]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="erp-segmented">
          {isShopModuleEnabled(shop, 'products') && (
            <button
              type="button"
              onClick={() => setSubTab('products')}
              className={`erp-segment-btn ${subTab === 'products' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              Products ({products.length})
            </button>
          )}
          {isShopModuleEnabled(shop, 'inventory') && (
            <button
              type="button"
              onClick={() => setSubTab('inventory')}
              className={`erp-segment-btn ${subTab === 'inventory' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              Inventory & Stock
            </button>
          )}
          {isShopModuleEnabled(shop, 'inventory') && (
            <button
              type="button"
              onClick={() => setSubTab('transfers')}
              className={`erp-segment-btn inline-flex items-center gap-1.5 ${
                subTab === 'transfers' ? 'erp-segment-active' : 'erp-segment-idle'
              }`}
            >
              <span>{language === 'bn' ? 'লোকেশন ট্রান্সফার' : 'Location Transfers'}</span>
              {pendingTransferCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono-num font-bold rounded-full bg-amber-100 text-amber-800">
                  {pendingTransferCount}
                </span>
              )}
            </button>
          )}
          {isShopModuleEnabled(shop, 'products') && (
            <button
              type="button"
              onClick={() => setSubTab('barcodes')}
              className={`erp-segment-btn ${subTab === 'barcodes' ? 'erp-segment-active' : 'erp-segment-idle'}`}
            >
              Barcode & QR Labels
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportRowsToExcel(
                products.map((p, idx) => ({
                  ProductNumber: formatProductNumber(p, idx),
                  Code: p.code,
                  Barcode: p.barcode,
                  NameEn: p.nameEn,
                  NameBn: p.nameBn,
                  Category: p.category,
                  BaseUnit: p.baseUnit,
                  CurrentStock: p.currentStock,
                  MinStock: p.minStock,
                  SellingPrice: p.sellingPrice,
                  ...(canViewCost ? { PurchasePrice: p.purchasePrice } : {}),
                })),
                'Products',
                `${shop.shopCode}-products-${todayISO()}`
              )
            }
            className="erp-btn-secondary"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>

          {canAddProducts && (
            <button
              type="button"
              disabled={busy}
              onClick={handleImportPdfCatalog}
              className="erp-btn-secondary text-emerald-800 border-emerald-200 hover:bg-emerald-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {language === 'bn'
                  ? `${shopCatalogMeta.labelBn.split(' ও ')[0]} ক্যাটালগ যোগ করুন`
                  : `Load ${shopCatalogMeta.labelEn.split(' (')[0]} Catalog`}
              </span>
            </button>
          )}
          {canDeleteProducts && products.length > 0 && (
            confirmClearAll ? (
              <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                <span className="text-xs text-rose-700 font-medium whitespace-nowrap">
                  {language === 'bn' ? 'সব ডিলিট করবেন?' : 'Delete all?'}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleClearAllProducts}
                  className="px-2 py-0.5 text-[11px] font-semibold bg-rose-600 text-white rounded hover:bg-rose-700"
                >
                  {language === 'bn' ? 'হ্যাঁ' : 'Yes'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-0.5 text-[11px] font-medium bg-white border border-slate-200 text-slate-700 rounded hover:bg-slate-50"
                >
                  {language === 'bn' ? 'না' : 'No'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmClearAll(true)}
                className="erp-btn-danger"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'সব পণ্য ডিলিট' : 'Delete All'}</span>
              </button>
            )
          )}
          {canAddProducts && (
            <button
              type="button"
              onClick={openNewProduct}
              className="erp-btn-primary"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product</span>
            </button>
          )}
        </div>
      </div>

      {(!canAddProducts || !canEditProducts || !canDeleteProducts) && (
        <div className="px-4 py-3 rounded-xl bg-slate-900 text-slate-100 text-xs flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {language === 'bn'
                ? 'ডেভেলপার নিয়ন্ত্রিত পণ্য তালিকা — ডেভেলপার অনুমতি না দিলে পণ্য যোগ, এডিট বা ডিলিট করা যাবে না।'
                : 'Developer-Managed Product Catalog — Products are controlled by the Platform Developer unless permission is granted.'}
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-300">
            Add: {canAddProducts ? 'Allowed' : 'Locked'} · Edit: {canEditProducts ? 'Allowed' : 'Locked'} · Delete:{' '}
            {canDeleteProducts ? 'Allowed' : 'Locked'}
          </div>
        </div>
      )}

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 no-print">
          {notice}
        </div>
      )}

      {mismatchedProducts.length > 0 && canDeleteProducts && (
        <div className="px-4 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 flex flex-wrap items-center justify-between gap-2 no-print">
          <span>
            {language === 'bn'
              ? `অন্য দোকানের ক্যাটাগরির ${mismatchedProducts.length}টি পণ্য পাওয়া গেছে।`
              : `${mismatchedProducts.length} item(s) from another shop type detected in this catalog.`}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={handleCleanOffCategoryItems}
            className="px-3 py-1 text-xs font-semibold bg-amber-600 text-white rounded-md hover:bg-amber-700 whitespace-nowrap"
          >
            {language === 'bn' ? 'অন্য পণ্য সরান' : 'Remove Other-Shop Items'}
          </button>
        </div>
      )}

      {/* PRODUCTS CATALOG */}
      {subTab === 'products' && (
        <div className="space-y-4">
          {/* Quick Barcode Scan & Auto Name Lookup Bar */}
          <div className="erp-card p-3.5 space-y-3 bg-emerald-50/40 border-emerald-200/80 no-print">
            <div className="flex flex-wrap items-center gap-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleLookupByBarcode(productScanInput);
                }}
                className="flex items-center gap-2 flex-1 min-w-[240px] bg-white border border-emerald-300 rounded-lg px-3 py-2 focus-within:ring-2 focus-within:ring-emerald-600/20"
              >
                <QrCode className="w-4 h-4 text-emerald-700 shrink-0" />
                <input
                  type="text"
                  value={productScanInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setProductScanInput(val);
                    setScanError('');
                    if (!val.trim()) {
                      setScannedProductId('');
                    }
                  }}
                  placeholder={
                    language === 'bn'
                      ? 'বারকোড স্ক্যান করুন বা প্রোডাক্ট নম্বর (#001) লিখুন — নাম অটো চলে আসবে...'
                      : 'Scan Barcode / QR or type Product # (#001) — auto-fills product name...'
                  }
                  className="w-full text-sm font-mono bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
                />
                {productScanInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setProductScanInput('');
                      setScannedProductId('');
                      setScanError('');
                    }}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              <button
                type="button"
                onClick={() => handleLookupByBarcode(productScanInput)}
                className="erp-btn-primary"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'স্ক্যান / খুঁজুন' : 'Scan Lookup'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCameraScanner(true)}
                className="erp-btn-dark"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'ক্যামেরা স্ক্যান' : 'Camera Scan'}</span>
              </button>
            </div>

            {scanError && (
              <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {scanError}
              </div>
            )}

            {liveScannedMatch && (
              <div className="p-3 rounded-xl bg-white border border-emerald-300 flex flex-wrap items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-xs font-mono-num font-bold shrink-0">
                    {formatProductNumber(liveScannedMatch)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {liveScannedMatch.nameEn}{' '}
                      {liveScannedMatch.nameBn && (
                        <span className="text-emerald-800 font-semibold">· {liveScannedMatch.nameBn}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono-num flex flex-wrap gap-3 mt-0.5">
                      <span>Code: {liveScannedMatch.code}</span>
                      <span>Barcode: {liveScannedMatch.barcode}</span>
                      <span>Price: {formatBDT(liveScannedMatch.sellingPrice, language)} / {liveScannedMatch.baseUnit}</span>
                      <span>Stock: {formatStockSummary(liveScannedMatch.currentStock, liveScannedMatch.baseUnit, liveScannedMatch.unitConversions)}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBarcodeProduct(liveScannedMatch.id);
                      setBarcodePrintMode('single');
                      setSubTab('barcodes');
                    }}
                    className="erp-btn-secondary py-1.5 px-3 text-xs"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{language === 'bn' ? 'বারকোড প্রিন্ট' : 'Print Barcode'}</span>
                  </button>
                  {canEditProducts && (
                    <button
                      type="button"
                      onClick={() => openEditProduct(liveScannedMatch)}
                      className="erp-btn-dark py-1.5 px-3 text-xs"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'এডিট' : 'Edit'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md bg-white border border-slate-200 rounded-lg px-3 py-2 focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-600/15 transition-colors">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search #, EN/BN name, code, barcode, brand..."
                className="w-full text-sm bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="erp-select w-auto min-w-[180px]"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="erp-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="erp-thead">
                  <tr>
                    <th className="erp-th w-16"># No.</th>
                    <th className="erp-th">Product (EN / বাংলা)</th>
                    <th className="erp-th">Code & Barcode</th>
                    <th className="erp-th">Category & Store</th>
                    {canViewCost && <th className="erp-th text-right">Purchase</th>}
                    <th className="erp-th text-right">Selling</th>
                    <th className="erp-th">Stock & Units</th>
                    <th className="erp-th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={canViewCost ? 8 : 7} className="px-4 py-12 text-center text-sm text-slate-500">
                        No products added yet. Click &ldquo;Add Product&rdquo; to start building your catalog.
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p, idx) => (
                      <tr
                        key={p.id}
                        className={`hover:bg-slate-50/70 transition-colors ${
                          liveScannedMatch?.id === p.id ? 'bg-emerald-50/70' : ''
                        }`}
                      >
                        <td className="erp-td font-mono-num">
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[11px]">
                            {formatProductNumber(p, idx)}
                          </span>
                        </td>
                        <td className="erp-td">
                          <div className="flex items-center gap-2.5">
                            {p.imageUrl && (
                              <img
                                src={p.imageUrl}
                                alt={p.nameEn}
                                className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                            )}
                            <div>
                              <div className="font-semibold text-slate-900 text-xs">{p.nameEn}</div>
                              <div className="text-[11px] text-slate-500">{p.nameBn}</div>
                            </div>
                          </div>
                        </td>
                        <td className="erp-td font-mono-num text-slate-700">
                          <div>{p.code}</div>
                          <div className="text-[11px] text-slate-400">{p.barcode}</div>
                        </td>
                        <td className="erp-td text-slate-700">
                          <div className="font-medium text-slate-800">{p.category}</div>
                          <div className="text-[11px] text-slate-400">{p.warehouse}</div>
                        </td>
                        {canViewCost && (
                          <td className="erp-td text-right font-mono-num text-slate-700">
                            {formatBDT(p.purchasePrice, language)}
                          </td>
                        )}
                        <td className="erp-td text-right font-mono-num font-semibold text-emerald-700">
                          {formatBDT(p.sellingPrice, language)} / {p.baseUnit}
                        </td>
                        <td className="erp-td">
                          <div
                            className={`font-mono-num flex items-center gap-1.5 ${
                              p.currentStock <= 0
                                ? 'text-rose-700 font-bold'
                                : p.currentStock <= p.minStock
                                  ? 'text-amber-700 font-semibold'
                                  : 'text-slate-800'
                            }`}
                          >
                            <span>
                              {formatStockSummary(p.currentStock, p.baseUnit, p.unitConversions)}
                            </span>
                            {p.currentStock <= 0 && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-rose-100 text-rose-700">
                                {language === 'bn' ? 'স্টক শেষ' : 'OUT'}
                              </span>
                            )}
                            {p.currentStock > 0 && p.currentStock <= p.minStock && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-800">
                                {language === 'bn' ? 'শর্ট' : 'LOW'}
                              </span>
                            )}
                          </div>
                          {(() => {
                            const ownLocs = shop.warehouses?.length ? shop.warehouses : ['Main Store'];
                            const breakdown = formatLocationStockBreakdown(p, ownLocs[0]);
                            if (breakdown.length <= 1) return null;
                            return (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {breakdown.map((entry) => (
                                  <span
                                    key={entry.location}
                                    className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-slate-100 text-slate-600"
                                  >
                                    {maskLocationForNonTransferViews(entry.location, ownLocs)}: {entry.qty}
                                  </span>
                                ))}
                              </div>
                            );
                          })()}
                          {p.expiryDate &&
                            (() => {
                              const exp = classifyProductExpiry(p.expiryDate, todayISO());
                              return (
                                <div
                                  className={`text-[11px] font-medium mt-0.5 ${
                                    exp.level === 'expired'
                                      ? 'text-rose-700 font-bold'
                                      : exp.level === 'critical'
                                        ? 'text-rose-600 font-semibold'
                                        : exp.level === 'expiring_soon'
                                          ? 'text-amber-700'
                                          : 'text-slate-400'
                                  }`}
                                >
                                  Exp: {formatBDDate(p.expiryDate, language)}
                                  {exp.daysLeft !== null &&
                                    exp.level !== 'ok' &&
                                    exp.level !== 'none' && (
                                      <span className="ml-1">
                                        ({getExpiryLabel(exp.daysLeft, language)})
                                      </span>
                                    )}
                                </div>
                              );
                            })()}
                        </td>
                        <td className="erp-td">
                          <div className="flex justify-end gap-1.5">
                            {isProductAllowedInModule(p, shop, 'barcodes') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedBarcodeProduct(p.id);
                                  setBarcodePrintMode('single');
                                  setSubTab('barcodes');
                                }}
                                className="p-1.5 border border-slate-200 rounded-md hover:bg-emerald-50 text-emerald-700"
                                title="Print Barcode Label"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canEditProducts && (
                              <button
                                type="button"
                                onClick={() => openEditProduct(p)}
                                className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50 text-slate-600"
                                title="Edit Product"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDeleteProducts && (
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(p)}
                                className="p-1.5 border border-slate-200 rounded-md hover:bg-rose-50 text-rose-600"
                                title="Delete Product"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!canEditProducts && !canDeleteProducts && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                                <Lock className="w-3 h-3" />
                                Locked
                              </span>
                            )}
                          </div>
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

      {/* INVENTORY MANAGEMENT */}
      {subTab === 'inventory' && (
        <div className={`space-y-5 ${previewPutawayDoc ? 'no-print' : ''}`}>
          {canManageInventory && (
            <form
              onSubmit={handleInventoryMovement}
              className="erp-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
            >
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Product</label>
                <select
                  value={adjForm.productId}
                  onChange={(e) => {
                    const prod = inventoryEligibleProducts.find((p) => p.id === e.target.value);
                    setAdjForm({
                      ...adjForm,
                      productId: e.target.value,
                      unit: prod?.baseUnit || 'PCS',
                    });
                  }}
                  className="erp-select"
                  required
                >
                  <option value="">Select product...</option>
                  {inventoryEligibleProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nameEn} ({p.currentStock} {p.baseUnit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Movement Type</label>
                <select
                  value={adjForm.type}
                  onChange={(e) =>
                    setAdjForm({ ...adjForm, type: e.target.value as InventoryLog['type'] })
                  }
                  className="erp-select"
                >
                  <optgroup label="Inbound & Requisitions">
                    <option value="pending_putaway">Pending Putaway</option>
                    <option value="grn">Goods Receipts GRN (+)</option>
                    <option value="requisition">Purchase Requisition</option>
                    <option value="pr_cash">Purchase Requisition Cash</option>
                  </optgroup>
                  <optgroup label="Returns & Transfers">
                    <option value="transfer_inbound">Transfer Inbound (+)</option>
                    <option value="transfer_outbound">Transfer Outbound (-)</option>
                    <option value="return_inward">Return Inward (+)</option>
                    <option value="return_outward">Return Outward (-)</option>
                  </optgroup>
                  <optgroup label="Standard Stock Adjustments">
                    <option value="stock_in">Stock In (+)</option>
                    <option value="stock_out">Stock Out (-)</option>
                    <option value="adjustment">Stock Adjustment (-)</option>
                    <option value="damaged">Damaged Product (-)</option>
                    <option value="expired">Expired Product (-)</option>
                    <option value="returned">Returned Product (+)</option>
                    <option value="transfer">Warehouse Transfer</option>
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Qty & Unit</label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step="any"
                    min={0.01}
                    value={adjForm.qty}
                    onChange={(e) => setAdjForm({ ...adjForm, qty: Number(e.target.value) })}
                    className="erp-input w-20 font-mono-num"
                    required
                  />
                  <select
                    value={adjForm.unit}
                    onChange={(e) => setAdjForm({ ...adjForm, unit: e.target.value })}
                    className="erp-select flex-1 text-xs"
                  >
                    {(
                      Object.keys(
                        products.find((p) => p.id === adjForm.productId)?.unitConversions || {
                          [adjForm.unit]: 1,
                        }
                      )
                    ).map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {adjForm.type === 'transfer' ||
                  adjForm.type === 'transfer_inbound' ||
                  adjForm.type === 'transfer_outbound' ||
                  adjForm.type === 'pending_putaway'
                    ? 'Target Warehouse'
                    : 'Reason / Note'}
                </label>
                {adjForm.type === 'transfer' ||
                adjForm.type === 'transfer_inbound' ||
                adjForm.type === 'transfer_outbound' ||
                adjForm.type === 'pending_putaway' ? (
                  <select
                    value={adjForm.warehouseTo}
                    onChange={(e) => setAdjForm({ ...adjForm, warehouseTo: e.target.value })}
                    className="erp-select"
                  >
                    {(shop.warehouses || ['Main Store']).map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={adjForm.note}
                    onChange={(e) => setAdjForm({ ...adjForm, note: e.target.value })}
                    placeholder="Audit note..."
                    className="erp-input"
                  />
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="erp-btn-primary h-[38px]"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Apply Stock</span>
              </button>
            </form>
          )}

          {pendingPutaways.length > 0 && (
            <div className="erp-card overflow-hidden">
              <div className="erp-card-header">
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-semibold text-slate-900">
                    Pending Putaway Queue ({pendingPutaways.length})
                  </span>
                  <span className="text-[11px] font-semibold text-amber-700">
                    Awaiting shelf placement
                  </span>
                </div>
                <span className="text-xs text-slate-500">
                  Confirm putaway to move received items into shelf stock
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="erp-thead">
                    <tr>
                      <th className="erp-th">Reference</th>
                      <th className="erp-th">Date</th>
                      <th className="erp-th">Source / Party</th>
                      <th className="erp-th">Target Warehouse</th>
                      <th className="erp-th text-right">Items</th>
                      <th className="erp-th text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pendingPutaways.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="erp-td font-mono-num font-semibold text-slate-900">{p.referenceNo}</td>
                        <td className="erp-td font-mono-num text-slate-600">{formatBDDate(p.date, language)}</td>
                        <td className="erp-td text-slate-800">{p.supplierName}</td>
                        <td className="erp-td text-slate-700">{p.warehouseTo || 'Main Store'}</td>
                        <td className="erp-td text-right font-mono-num">{p.items.length}</td>
                        <td className="erp-td text-right">
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPreviewPutawayDoc(p)}
                              className="erp-btn-secondary py-1 px-2.5 text-[11px]"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Putaway Slip</span>
                            </button>
                            {session.portal === 'developer' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleCompletePutaway(p.id, p.referenceNo, p.warehouseTo)}
                                className="erp-btn-primary py-1 px-3 text-[11px]"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Complete Putaway</span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center px-2 py-1 rounded bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-600 whitespace-nowrap">
                                {language === 'bn' ? 'Putaway অপেক্ষমাণ' : 'Pending Putaway'}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Category-wise Stock Summary & Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 erp-card overflow-hidden">
              <div className="erp-card-header">
                <h3 className="text-sm font-semibold text-slate-900">Category-wise Stock Report</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="erp-thead">
                    <tr>
                      <th className="erp-th">Category</th>
                      <th className="erp-th text-right">SKUs</th>
                      <th className="erp-th text-right">Stock Units</th>
                      <th className="erp-th text-right">Retail Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {categoryStockSummary.map((row) => (
                      <tr key={row.category} className="hover:bg-slate-50/70 transition-colors">
                        <td className="erp-td font-medium text-slate-800">{row.category}</td>
                        <td className="erp-td text-right font-mono-num text-slate-600">{row.count}</td>
                        <td className="erp-td text-right font-mono-num text-slate-700">
                          {Number(row.totalUnits.toFixed(1))}
                        </td>
                        <td className="erp-td text-right font-mono-num font-semibold text-slate-900">
                          {formatBDT(row.value, language)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-7 erp-card overflow-hidden">
              <div className="erp-card-header">
                <h3 className="text-sm font-semibold text-slate-900">Inventory Movement History</h3>
              </div>
              <div className="max-h-80 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="erp-thead">
                    <tr>
                      <th className="erp-th">Date</th>
                      <th className="erp-th">Type</th>
                      <th className="erp-th">Product</th>
                      <th className="erp-th text-right">Qty</th>
                      <th className="erp-th">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...inventoryLogs]
                      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
                      .slice(0, 60)
                      .map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="erp-td font-mono-num text-slate-500">
                            {formatBDDate(log.date, language)}
                          </td>
                          <td className="erp-td font-medium capitalize text-slate-800">
                            {log.type.replace(/_/g, ' ')}
                          </td>
                          <td className="erp-td text-slate-800">{log.productName}</td>
                          <td className="erp-td text-right font-mono-num text-slate-700">
                            {log.qty} {log.unit}
                          </td>
                          <td className="erp-td text-slate-500">{log.note}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LOCATION TRANSFERS */}
      {subTab === 'transfers' && <LocationTransfersPanel />}

      {/* BARCODE & QR LABEL PRINTER */}
      {subTab === 'barcodes' && (
        <div className="space-y-5">
          <div className="erp-card p-5 space-y-4 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="erp-segmented">
                <button
                  type="button"
                  onClick={() => setBarcodePrintMode('single')}
                  className={`erp-segment-btn ${
                    barcodePrintMode === 'single' ? 'erp-segment-active' : 'erp-segment-idle'
                  }`}
                >
                  {language === 'bn' ? 'একটি পণ্য প্রিন্ট' : 'Single Product Labels'}
                </button>
                <button
                  type="button"
                  onClick={() => setBarcodePrintMode('batch')}
                  className={`erp-segment-btn ${
                    barcodePrintMode === 'batch' ? 'erp-segment-active' : 'erp-segment-idle'
                  }`}
                >
                  {language === 'bn'
                    ? `একাধিক পণ্য ব্যাচ প্রিন্ট (${batchSelectedProducts.length})`
                    : `Multi-Product Batch (${batchSelectedProducts.length})`}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={barcodeLabelLayout}
                  onChange={(e) => setBarcodeLabelLayout(e.target.value as 'grid' | 'thermal')}
                  className="erp-select w-auto text-xs py-1.5"
                >
                  <option value="grid">
                    {language === 'bn' ? 'স্টিকার গ্রিড (A4 Sheet)' : 'A4 Sticker Sheet (3 Columns)'}
                  </option>
                  <option value="thermal">
                    {language === 'bn' ? 'থার্মাল স্টিকার (Compact 50×30mm)' : 'Thermal Barcode Sticker (Compact)'}
                  </option>
                </select>

                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPriceOnLabel}
                    onChange={(e) => setShowPriceOnLabel(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  <span>{language === 'bn' ? 'দাম দেখাও' : 'Show Price'}</span>
                </label>

                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showQrOnLabel}
                    onChange={(e) => setShowQrOnLabel(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  <span>{language === 'bn' ? 'QR কোড' : 'Include QR'}</span>
                </label>

                <button
                  type="button"
                  onClick={() =>
                    triggerPrint({
                      mode: barcodeLabelLayout === 'thermal' ? 'barcode-thermal' : 'portrait',
                    })
                  }
                  disabled={printableLabels.length === 0}
                  className="erp-btn-dark"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>
                    {language === 'bn'
                      ? `বারকোড প্রিন্ট করুন (${printableLabels.length})`
                      : `Print Barcode Labels (${printableLabels.length})`}
                  </span>
                </button>
              </div>
            </div>

            {barcodePrintMode === 'single' ? (
              <div className="flex flex-wrap items-end gap-4 pt-2 border-t border-slate-100">
                <div className="flex-1 min-w-[240px]">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'bn' ? 'পণ্য নির্বাচন করুন' : 'Select Product'}
                  </label>
                  <select
                    value={barcodeProd?.id || ''}
                    onChange={(e) => setSelectedBarcodeProduct(e.target.value)}
                    className="erp-select"
                  >
                    {barcodeEligibleProducts.map((p, idx) => (
                      <option key={p.id} value={p.id}>
                        {formatProductNumber(p, idx)} · {p.nameEn} ({p.barcode || p.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {language === 'bn' ? 'স্টিকার সংখ্যা' : 'Label Copies'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={labelCopies}
                    onChange={(e) => setLabelCopies(Math.min(60, Math.max(1, Number(e.target.value) || 1)))}
                    className="erp-input w-28 font-mono-num"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowCameraScanner(true)}
                  className="erp-btn-secondary"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{language === 'bn' ? 'স্ক্যান করে বাছাই' : 'Scan to Select'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-700">
                      {language === 'bn' ? 'প্রতি পণ্যের স্টিকার:' : 'Copies per product:'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={batchCopiesPerProduct}
                      onChange={(e) =>
                        setBatchCopiesPerProduct(Math.min(20, Math.max(1, Number(e.target.value) || 1)))
                      }
                      className="erp-input w-20 py-1 font-mono-num text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBatchProductIds(barcodeEligibleProducts.map((p) => p.id))}
                      className="px-2.5 py-1 text-xs rounded border border-slate-200 hover:bg-slate-50"
                    >
                      {language === 'bn' ? `সব বাছাই (${barcodeEligibleProducts.length})` : 'Select All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBatchProductIds([])}
                      className="px-2.5 py-1 text-xs rounded border border-slate-200 hover:bg-slate-50"
                    >
                      {language === 'bn' ? 'রিসেট (প্রথম ১২টি)' : 'Reset'}
                    </button>
                  </div>
                </div>
                <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200">
                  {barcodeEligibleProducts.map((p, idx) => {
                    const checked =
                      batchProductIds.length === 0 ? idx < 12 : batchProductIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer ${
                          checked
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const base =
                              batchProductIds.length === 0
                                ? barcodeEligibleProducts.slice(0, 12).map((x) => x.id)
                                : batchProductIds;
                            if (e.target.checked) {
                              setBatchProductIds(Array.from(new Set([...base, p.id])));
                            } else {
                              setBatchProductIds(base.filter((id) => id !== p.id));
                            }
                          }}
                          className="rounded border-slate-300 text-emerald-700"
                        />
                        <span className="font-mono-num text-[11px] font-bold text-slate-500">
                          {formatProductNumber(p, idx)}
                        </span>
                        <span className="truncate">{p.nameEn}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {printableLabels.length > 0 ? (
            <div
              className={
                barcodeLabelLayout === 'thermal'
                  ? 'flex flex-wrap gap-3 print:gap-2'
                  : 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 print:grid-cols-3 gap-3 print:gap-2'
              }
            >
              {printableLabels.map(({ key, product: labelProd }) => (
                <div
                  key={key}
                  className={`erp-card barcode-label-item break-inside-avoid flex items-center justify-between gap-2.5 print:border-slate-400 print:shadow-none ${
                    barcodeLabelLayout === 'thermal' ? 'w-[240px] p-2.5' : 'p-3.5 print:p-2.5'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-slate-500">
                      <span className="truncate">{shop.name}</span>
                      <span className="font-mono-num text-slate-800 shrink-0">
                        {formatProductNumber(labelProd)} · {labelProd.code}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-900 truncate mt-0.5">
                      {language === 'bn' && labelProd.nameBn ? labelProd.nameBn : labelProd.nameEn}
                    </div>
                    {showPriceOnLabel && (
                      <div className="text-xs font-mono-num font-bold text-emerald-700 mb-0.5">
                        {formatBDT(labelProd.sellingPrice, language)} / {labelProd.baseUnit}
                      </div>
                    )}
                    <BarcodeSvg
                      value={labelProd.barcode || labelProd.code}
                      height={barcodeLabelLayout === 'thermal' ? 30 : 36}
                      width={barcodeLabelLayout === 'thermal' ? 1.35 : 1.5}
                      fontSize={10}
                    />
                  </div>
                  {showQrOnLabel && (
                    <div className="shrink-0">
                      <QrCodeImg
                        value={labelProd.qrData || labelProd.barcode || labelProd.code}
                        size={barcodeLabelLayout === 'thermal' ? 48 : 60}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="erp-card p-10 text-center text-sm text-slate-500">
              <QrCode className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              Add products to generate printable Barcodes and QR codes.
            </div>
          )}
        </div>
      )}

      {/* ADD / EDIT PRODUCT MODAL */}
      {showModal && (
        <div className="erp-modal-overlay no-print">
          <div className="erp-modal-panel max-w-3xl space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? `Edit Product · ${editing.nameEn}` : 'Add New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    English Product Name
                  </label>
                  <input
                    type="text"
                    value={form.nameEn}
                    onChange={(e) => handleEnglishNameChange(e.target.value)}
                    placeholder="e.g. Miniket Rice 1KG (Optional)"
                    className="erp-input"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-700">
                      Bengali Product Name (বাংলা নাম)
                    </label>
                    <button
                      type="button"
                      disabled={translating || !form.nameEn.trim()}
                      onClick={handleSuggestBengali}
                      className="text-[11px] font-medium text-emerald-700 hover:underline flex items-center gap-1 disabled:opacity-50"
                    >
                      <Languages className="w-3 h-3" />
                      <span>{translating ? 'Translating...' : 'Suggest Bengali'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={form.nameBn}
                    onChange={(e) => setForm({ ...form, nameBn: e.target.value })}
                    placeholder="e.g. মিনিকেট চাল ১ কেজি"
                    className="erp-input"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Product Number (#) & Code
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={form.productNumber}
                      onChange={(e) => setForm({ ...form, productNumber: e.target.value })}
                      placeholder="001"
                      className="erp-input font-mono-num"
                    />
                    <input
                      type="text"
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value })}
                      placeholder="SKU Code"
                      className="erp-input font-mono-num"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-700">Barcode</label>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          barcode: `894${String(Date.now()).slice(-10)}`,
                        }))
                      }
                      className="text-[11px] font-medium text-emerald-700 hover:underline inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Auto Barcode</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                    className="erp-input font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="erp-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Brand</label>
                  <input
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    className="erp-input"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Base Unit</label>
                  <select
                    value={form.baseUnit}
                    onChange={(e) => {
                      const nextBase = e.target.value;
                      setForm({
                        ...form,
                        baseUnit: nextBase,
                        unitConversions: getDefaultConversionsForBase(nextBase),
                      });
                    }}
                    className="erp-select"
                  >
                    {allUnits.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Warehouse</label>
                  <select
                    value={form.warehouse}
                    onChange={(e) => setForm({ ...form, warehouse: e.target.value })}
                    className="erp-select"
                  >
                    {(shop.warehouses || ['Main Store']).map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                </div>

                {canViewCost && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Purchase Price (per {form.baseUnit}, ৳)
                    </label>
                    <input
                      type="number"
                      step="any"
                      min={0}
                      value={form.purchasePrice}
                      onChange={(e) => setForm({ ...form, purchasePrice: Number(e.target.value) })}
                      className="erp-input font-mono-num"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Selling Price (per {form.baseUnit}, ৳)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={form.sellingPrice}
                    onChange={(e) => setForm({ ...form, sellingPrice: Number(e.target.value) })}
                    className="erp-input font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Wholesale Price (per {form.baseUnit}, ৳)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={form.wholesalePrice}
                    onChange={(e) => setForm({ ...form, wholesalePrice: Number(e.target.value) })}
                    className="erp-input font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {editing ? `Current Stock (${form.baseUnit})` : `Opening Stock (${form.baseUnit})`}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={editing ? form.currentStock : form.openingStock}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setForm((prev) =>
                        editing ? { ...prev, currentStock: val } : { ...prev, openingStock: val, currentStock: val }
                      );
                    }}
                    className="erp-input font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Minimum Stock Alert ({form.baseUnit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={form.minStock}
                    onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
                    className="erp-input font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
                  <select
                    value={form.supplierId}
                    onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                    className="erp-select"
                  >
                    <option value="">None</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.company || s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mfg Date</label>
                  <input
                    type="date"
                    value={form.mfgDate}
                    onChange={(e) => setForm({ ...form, mfgDate: e.target.value })}
                    className="erp-input"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={form.expiryDate}
                    onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                    className="erp-input"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Product Image</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await compressImageFileToDataUrl(f, 320, 0.72);
                      setForm((prev) => ({ ...prev, imageUrl: url }));
                    }}
                    className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-200 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                  />
                </div>
              </div>

              {/* Unit Conversion Matrix */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/90 space-y-3">
                <div className="text-xs font-semibold text-slate-900">
                  Automatic Unit Conversions & Price Calculation (Base: 1 {form.baseUnit} = ৳{form.sellingPrice})
                </div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(form.unitConversions).map(([unit, factor]) => (
                    <div
                      key={unit}
                      className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono-num flex items-center gap-2"
                    >
                      <span>
                        1 {unit} = {factor} {form.baseUnit} (৳
                        {calculatePriceForUnit(form.sellingPrice, unit, form.baseUnit, form.unitConversions)})
                      </span>
                      {unit !== form.baseUnit && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...form.unitConversions };
                            delete next[unit];
                            setForm({ ...form, unitConversions: next });
                          }}
                          className="text-rose-600 hover:underline font-bold"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={newConvUnit}
                    onChange={(e) => setNewConvUnit(e.target.value)}
                    className="erp-select w-auto text-xs"
                  >
                    {allUnits.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs text-slate-500">=</span>
                  <input
                    type="number"
                    step="any"
                    min={0.0001}
                    value={newConvFactor}
                    onChange={(e) => setNewConvFactor(Number(e.target.value))}
                    className="erp-input w-24 text-xs font-mono-num"
                  />
                  <span className="text-xs text-slate-500">{form.baseUnit}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        unitConversions: {
                          ...form.unitConversions,
                          [newConvUnit]: Math.max(0.0001, Number(newConvFactor) || 1),
                        },
                      })
                    }
                    className="erp-btn-dark py-1.5 px-3"
                  >
                    Add Unit Rule
                  </button>
                </div>
              </div>

              {/* Custom Product Fields */}
              {(shop.customProductFields || []).length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {shop.customProductFields.map((field) => (
                    <div key={field}>
                      <label className="block text-xs font-medium text-slate-700 mb-1">{field}</label>
                      <input
                        type="text"
                        value={form.customFields[field] || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            customFields: { ...form.customFields, [field]: e.target.value },
                          })
                        }
                        className="erp-input"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Module Rules (Governed by Shop Model) */}
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                <div className="text-xs font-semibold text-emerald-950">
                  Product Module Rules (Constrained to Shop Model: {shop.shopModel || 'Full ERP'})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PRODUCT_MODULE_RULES.map((rule) => {
                    const allowedByShopModel = enabledShopModules.includes(rule.shopModule);
                    const checked = form.allowedModules.includes(rule.key) && allowedByShopModel;
                    return (
                      <label
                        key={rule.key}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${
                          allowedByShopModel
                            ? 'bg-white border-slate-200 cursor-pointer'
                            : 'bg-slate-100 border-slate-200 opacity-50 cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!allowedByShopModel}
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setForm((prev) => ({
                                ...prev,
                                allowedModules: Array.from(new Set([...prev.allowedModules, rule.key])),
                              }));
                            } else {
                              setForm((prev) => ({
                                ...prev,
                                allowedModules: prev.allowedModules.filter((k) => k !== rule.key),
                              }));
                            }
                          }}
                          className="rounded border-slate-300 text-emerald-700"
                        />
                        <span>{rule.labelEn}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="erp-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="erp-btn-primary"
                >
                  {busy ? 'Saving...' : editing ? 'Update Product' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewPutawayDoc && (
        <CustomDocumentInvoice
          doc={previewPutawayDoc}
          shop={shop}
          supplier={suppliers.find((s) => s.id === previewPutawayDoc.supplierId)}
          products={products}
          initialLang={language}
          onClose={() => setPreviewPutawayDoc(null)}
        />
      )}

      <BarcodeCameraModal
        open={showCameraScanner}
        language={language}
        onClose={() => setShowCameraScanner(false)}
        onDetected={(code) => {
          handleLookupByBarcode(code);
          if (subTab === 'barcodes') {
            const match = findProductByScanQuery(barcodeEligibleProducts, code) || findProductByScanQuery(products, code);
            if (match) {
              setSelectedBarcodeProduct(match.id);
              setBarcodePrintMode('single');
            }
          }
        }}
      />
    </div>
  );
};
