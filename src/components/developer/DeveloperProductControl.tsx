import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Languages,
  Lock,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { suggestBengaliProductName } from '../../lib/api';
import { compressImageFileToDataUrl } from '../../lib/exportUtils';
import {
  deleteShopSubdoc,
  loadFullShopSnapshot,
  logShopActivity,
  makeId,
  recordPlatformAuditNotification,
  updateShopFields,
  upsertShopSubdoc,
} from '../../lib/firestoreService';
import { formatBDT, lookupLocalBengaliDictionary } from '../../lib/i18n';
import { normalizeProductKey } from '../../lib/inventoryCatalog';
import { getProductLocationStocks, sumLocationStocks } from '../../lib/locationStock';
import {
  ALL_SHOP_CATALOG_KEYS,
  buildTemplateCatalogProducts,
  doesProductBelongToCatalog,
  formatProductNumber,
  getCatalogItemCount,
  getCatalogTemplateMeta,
  getNextProductNumber,
  inferShopCatalogKey,
  mergeTemplateCatalogWithoutDuplicates,
  resolveProductCatalogKey,
} from '../../lib/shopCatalogTemplates';
import {
  getEffectiveEnabledModules,
  getEffectiveProductPermissions,
  hasPlatformPermission,
  isRootDeveloperSession,
  PRODUCT_MODULE_RULES,
} from '../../lib/shopModules';
import {
  calculatePriceForUnit,
  formatStockSummary,
  getDefaultConversionsForBase,
  STANDARD_UNITS,
} from '../../lib/units';
import { useBackLayer } from '../../lib/usePortalHistory';
import { Product, ProductPermissions, Shop, ShopCatalogKey } from '../../types';

interface Props {
  shops: Shop[];
  initialShopId?: string;
}

export const DeveloperProductControl: React.FC<Props> = ({ shops, initialShopId }) => {
  const { session, language, refreshDeveloperWorkspace } = useApp();
  const realShops = useMemo(() => shops.filter((s) => !s.isDemo), [shops]);
  const [selectedShopId, setSelectedShopId] = useState<string>(
    () => initialShopId || realShops[0]?.id || ''
  );
  const [selectedTemplate, setSelectedTemplate] = useState<ShopCatalogKey>('mudi_dokan');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [confirmReplace, setConfirmReplace] = useState(false);

  // Add/Edit Product Modal
  const [showModal, setShowModal] = useState(false);
  useBackLayer(showModal, () => setShowModal(false));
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
    warehouse: 'Main Store',
    imageUrl: '',
    unitConversions: { PCS: 1, Box: 12 } as Record<string, number>,
    allowedModules: ['pos', 'inventory', 'purchases', 'barcodes'] as ('pos' | 'inventory' | 'purchases' | 'barcodes')[],
  });
  const [newConvUnit, setNewConvUnit] = useState('Box');
  const [newConvFactor, setNewConvFactor] = useState(12);

  useEffect(() => {
    if (initialShopId && realShops.some((s) => s.id === initialShopId)) {
      setSelectedShopId(initialShopId);
    } else if (!selectedShopId && realShops[0]) {
      setSelectedShopId(realShops[0].id);
    }
  }, [initialShopId, realShops, selectedShopId]);

  const selectedShop = realShops.find((s) => s.id === selectedShopId) || null;
  const shopPerms = getEffectiveProductPermissions(selectedShop);
  const enabledShopModules = getEffectiveEnabledModules(selectedShop);
  const canManageProducts = hasPlatformPermission(session, 'products.manage_any');
  const canToggleShopPerms = hasPlatformPermission(session, 'products.permissions');
  const isRootDev = isRootDeveloperSession(session);
  const templateMeta = getCatalogTemplateMeta(selectedTemplate);

  useEffect(() => {
    if (selectedShop) {
      setSelectedTemplate(inferShopCatalogKey(selectedShop));
      setCategoryFilter('all');
      setConfirmReplace(false);
    }
  }, [selectedShop?.id, selectedShop?.businessType]);

  const loadProducts = async (shopId: string) => {
    if (!shopId) {
      setProducts([]);
      return;
    }
    setLoading(true);
    try {
      const snap = await loadFullShopSnapshot(shopId);
      setProducts(snap.products || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedShopId) {
      loadProducts(selectedShopId);
    }
  }, [selectedShopId]);

  const systemProducts = useMemo(
    () => products.filter((p) => doesProductBelongToCatalog(p, selectedTemplate)),
    [products, selectedTemplate]
  );

  const availableCategories = useMemo(() => {
    const set = new Set<string>(systemProducts.map((p) => p.category).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [systemProducts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return systemProducts.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      const numQuery = q.replace(/^#/, '');
      return (
        p.nameEn.toLowerCase().includes(q) ||
        p.nameBn.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        (p.productNumber || '').toLowerCase().includes(numQuery) ||
        p.category.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q)
      );
    });
  }, [systemProducts, search, categoryFilter]);

  const otherSystemProducts = useMemo(
    () => products.filter((p) => !doesProductBelongToCatalog(p, selectedTemplate)),
    [products, selectedTemplate]
  );

  const defaultAllowedModulesForShop = useMemo(() => {
    return PRODUCT_MODULE_RULES.filter((r) => enabledShopModules.includes(r.shopModule)).map(
      (r) => r.key
    );
  }, [enabledShopModules]);

  const allUnits = useMemo(
    () => Array.from(new Set([...STANDARD_UNITS, ...(selectedShop?.customUnits || [])])),
    [selectedShop?.customUnits]
  );

  const notifyAudit = async (
    action: string,
    details: string,
    changes?: string[],
    severity: 'info' | 'warning' = 'info'
  ) => {
    if (!session || !selectedShop) return;
    await logShopActivity(
      selectedShop.id,
      action,
      'Developer Product Control',
      session.actorName,
      session.role,
      details
    );
    if (!isRootDev) {
      await recordPlatformAuditNotification({
        actorName: session.actorName,
        actorUsername: session.actorUsername,
        actorRole: session.role,
        shopId: selectedShop.id,
        shopCode: selectedShop.shopCode,
        shopName: selectedShop.name,
        module: 'Managed Catalog',
        action,
        details,
        changes,
        severity,
      });
      await refreshDeveloperWorkspace();
    }
  };

  const handleAssignBusinessType = async (nextType: ShopCatalogKey) => {
    setSelectedTemplate(nextType);
    setConfirmReplace(false);
    setCategoryFilter('all');
    setSearch('');
    if (!selectedShop || !canManageProducts) return;
    setBusy(true);
    setNotice('');
    try {
      const nextMeta = getCatalogTemplateMeta(nextType);
      if (selectedShop.businessType !== nextType) {
        await updateShopFields(selectedShop.id, { businessType: nextType });
      }
      const hasSystemItems = products.some((p) => doesProductBelongToCatalog(p, nextType));
      let seededCount = 0;
      if (!hasSystemItems) {
        const rules =
          defaultAllowedModulesForShop.length > 0
            ? defaultAllowedModulesForShop
            : (['pos', 'inventory', 'purchases', 'barcodes'] as ('pos' | 'inventory' | 'purchases' | 'barcodes')[]);
        const freshItems = buildTemplateCatalogProducts(
          nextType,
          selectedShop.id,
          selectedShop.shopCode,
          undefined,
          rules,
          `${session?.actorName || 'Developer'} (${session?.role || 'Developer'})`,
          selectedShop.warehouses?.[0] || 'Main Store'
        );
        for (const item of freshItems) {
          await upsertShopSubdoc(selectedShop.id, 'products', item);
        }
        seededCount = freshItems.length;
        await loadProducts(selectedShop.id);
      }
      await refreshDeveloperWorkspace();
      setNotice(
        seededCount > 0
          ? language === 'bn'
            ? `${nextMeta.labelBn} সিস্টেমে পরিবর্তন হয়েছে এবং ${seededCount}টি পণ্য লোড হয়েছে। অন্য সিস্টেমের পণ্য আলাদা ও লুকানো থাকবে।`
            : `Switched to ${nextMeta.labelEn} (${seededCount} items loaded). Items from other systems stay isolated.`
          : language === 'bn'
            ? `${nextMeta.labelBn} সিস্টেম চালু হয়েছে — এখন শুধু এই সিস্টেমের পণ্য দেখাচ্ছে।`
            : `Active system: ${nextMeta.labelEn} — showing only items belonging to this system.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleShopProductPerm = async (key: keyof ProductPermissions) => {
    if (!selectedShop || !canToggleShopPerms) return;
    setBusy(true);
    setNotice('');
    try {
      const next: ProductPermissions = {
        ...shopPerms,
        [key]: !shopPerms[key],
      };
      await updateShopFields(selectedShop.id, { productPermissions: next });
      await notifyAudit(
        'SHOP_PRODUCT_PERMISSION_CHANGED',
        `Updated product permissions for ${selectedShop.name} (${selectedShop.shopCode})`,
        [
          `Add Product: ${next.canAdd ? 'Allowed' : 'Locked'}`,
          `Edit Product: ${next.canEdit ? 'Allowed' : 'Locked'}`,
          `Delete Product: ${next.canDelete ? 'Allowed' : 'Locked'}`,
        ],
        'warning'
      );
      await refreshDeveloperWorkspace();
      setNotice(
        `Updated product permission (${key}: ${next[key] ? 'Allowed for Shop' : 'Locked'}) for ${selectedShop.name}.`
      );
    } finally {
      setBusy(false);
    }
  };

  const openNewProduct = () => {
    if (!selectedShop) return;
    const defaultBase = templateMeta.defaultBaseUnit || 'PCS';
    const nextCode = `${selectedTemplate.slice(0, 2).toUpperCase()}-${String(systemProducts.length + 101)}`;
    const barcode = `894${String(Date.now()).slice(-10)}`;
    setEditing(null);
    setForm({
      productNumber: getNextProductNumber(systemProducts),
      nameEn: '',
      nameBn: '',
      code: nextCode,
      barcode,
      category: templateMeta.suggestedCategories[0] || 'General',
      brand: '',
      description: '',
      purchasePrice: 0,
      sellingPrice: 0,
      wholesalePrice: 0,
      openingStock: 0,
      currentStock: 0,
      minStock: selectedShop.lowStockThresholdDefault || 10,
      baseUnit: defaultBase,
      warehouse: selectedShop.warehouses?.[0] || 'Main Store',
      imageUrl: '',
      unitConversions: getDefaultConversionsForBase(defaultBase),
      allowedModules:
        defaultAllowedModulesForShop.length > 0
          ? defaultAllowedModulesForShop
          : ['pos', 'inventory', 'purchases', 'barcodes'],
    });
    setNewConvUnit(defaultBase === 'KG' ? 'Bag' : 'Box');
    setNewConvFactor(defaultBase === 'KG' ? 50 : 12);
    setShowModal(true);
  };

  const openEditProduct = (p: Product) => {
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
      warehouse: p.warehouse || 'Main Store',
      imageUrl: p.imageUrl || '',
      unitConversions: { ...(p.unitConversions || { [p.baseUnit]: 1 }) },
      allowedModules:
        p.allowedModules && p.allowedModules.length > 0
          ? p.allowedModules
          : ['pos', 'inventory', 'purchases', 'barcodes'],
    });
    setShowModal(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShop || !session) return;
    setBusy(true);
    setNotice('');
    try {
      const id = editing ? editing.id : makeId('prod');
      const now = new Date().toISOString();
      const conversions = {
        ...form.unitConversions,
        [form.baseUnit]: 1,
      };
      const resolvedNameEn = form.nameEn.trim() || form.nameBn.trim() || `Product ${systemProducts.length + 1}`;
      const resolvedNameBn = form.nameBn.trim() || resolvedNameEn;
      const resolvedCode = form.code.trim() || `PRD-${String(systemProducts.length + 1001)}`;
      const resolvedBarcode = form.barcode.trim() || resolvedCode;

      const duplicate = systemProducts.find(
        (p) =>
          p.id !== editing?.id &&
          (normalizeProductKey(p.nameEn) === normalizeProductKey(resolvedNameEn) ||
            (resolvedCode && p.code.toLowerCase() === resolvedCode.toLowerCase()))
      );
      if (duplicate) {
        setNotice(`"${duplicate.nameEn}" (${duplicate.code}) already exists in ${templateMeta.labelEn}.`);
        setBusy(false);
        return;
      }

      const targetWarehouse = form.warehouse || selectedShop.warehouses?.[0] || 'Main Store';
      const openingQty = Math.max(0, Number(form.openingStock) || 0);
      const nextLocationStocks: Record<string, number> = editing
        ? (() => {
            const baseMap = getProductLocationStocks(editing);
            const prevTotal = sumLocationStocks(baseMap);
            const nextTotal = Math.max(0, Number(form.currentStock) || 0);
            const delta = nextTotal - prevTotal;
            return {
              ...baseMap,
              [targetWarehouse]: Math.max(0, (baseMap[targetWarehouse] || 0) + delta),
            };
          })()
        : { [targetWarehouse]: openingQty };
      const resolvedStock = sumLocationStocks(nextLocationStocks);
      const targetCatalogKey: ShopCatalogKey = editing
        ? resolveProductCatalogKey(editing) || selectedTemplate
        : selectedTemplate;
      const resolvedProductNumber =
        form.productNumber.trim().replace(/^#/, '') ||
        editing?.productNumber ||
        getNextProductNumber(systemProducts);

      const record: Product = {
        id,
        shopId: selectedShop.id,
        catalogKey: targetCatalogKey,
        productNumber: resolvedProductNumber,
        nameEn: resolvedNameEn,
        nameBn: resolvedNameBn,
        code: resolvedCode,
        barcode: resolvedBarcode,
        qrData: `${selectedShop.shopCode}:${resolvedCode}`,
        imageUrl: form.imageUrl,
        category: form.category.trim() || 'General',
        brand: form.brand.trim(),
        description: form.description.trim(),
        purchasePrice: Number(form.purchasePrice) || 0,
        sellingPrice: Number(form.sellingPrice) || 0,
        wholesalePrice: Number(form.wholesalePrice) || 0,
        openingStock: openingQty,
        currentStock: resolvedStock,
        minStock: Number(form.minStock) || 0,
        baseUnit: form.baseUnit,
        unitConversions: conversions,
        warehouse: targetWarehouse,
        locationStocks: nextLocationStocks,
        damagedQty: editing?.damagedQty || 0,
        expiredQty: editing?.expiredQty || 0,
        returnedQty: editing?.returnedQty || 0,
        allowedModules: form.allowedModules,
        managedBy: `${session.actorName} (${session.role})`,
        createdAt: editing?.createdAt || now,
        updatedAt: now,
      };

      await upsertShopSubdoc(selectedShop.id, 'products', record);
      await notifyAudit(
        editing ? 'PRODUCT_UPDATED_BY_CONTROL_PLANE' : 'PRODUCT_ADDED_BY_CONTROL_PLANE',
        `${editing ? 'Updated' : 'Added'} product ${record.nameEn} (${record.code}) in ${selectedShop.name}`,
        [
          `Category: ${record.category}`,
          `Price: ৳${record.sellingPrice} / ${record.baseUnit}`,
          `Stock: ${record.currentStock} ${record.baseUnit}`,
          `Module Rules: ${form.allowedModules.join(', ') || 'None'}`,
        ]
      );
      await loadProducts(selectedShop.id);
      setShowModal(false);
      setNotice(`Saved "${record.nameEn}" in ${selectedShop.name}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteProduct = async (p: Product) => {
    if (!selectedShop) return;
    setBusy(true);
    try {
      await deleteShopSubdoc(selectedShop.id, 'products', p.id);
      await notifyAudit(
        'PRODUCT_DELETED_BY_CONTROL_PLANE',
        `Deleted product ${p.nameEn} (${p.code}) from ${selectedShop.name}`,
        [`Deleted SKU: ${p.code}`],
        'warning'
      );
      await loadProducts(selectedShop.id);
      setNotice(`Deleted "${p.nameEn}" from ${selectedShop.name}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleLoadShopTypeCatalog = async (replaceExisting: boolean) => {
    if (!selectedShop) return;
    setBusy(true);
    setNotice('');
    try {
      const rules =
        defaultAllowedModulesForShop.length > 0
          ? defaultAllowedModulesForShop
          : (['pos', 'inventory', 'purchases', 'barcodes'] as ('pos' | 'inventory' | 'purchases' | 'barcodes')[]);
      const managerLabel = `${session?.actorName || 'Developer'} (${session?.role || 'Developer'})`;
      const meta = getCatalogTemplateMeta(selectedTemplate);
      const primaryWarehouse = selectedShop.warehouses?.[0] || 'Main Store';

      if (selectedShop.businessType !== selectedTemplate) {
        await updateShopFields(selectedShop.id, { businessType: selectedTemplate });
      }

      if (replaceExisting) {
        for (const oldProd of systemProducts) {
          await deleteShopSubdoc(selectedShop.id, 'products', oldProd.id);
        }
        const freshItems = buildTemplateCatalogProducts(
          selectedTemplate,
          selectedShop.id,
          selectedShop.shopCode,
          undefined,
          rules,
          managerLabel,
          primaryWarehouse
        );
        for (const item of freshItems) {
          await upsertShopSubdoc(selectedShop.id, 'products', item);
        }
        await notifyAudit(
          'SHOP_CATALOG_REPLACED',
          `Reset ${selectedShop.name} (${meta.labelEn}) catalog to ${freshItems.length} default products`,
          [`Catalog Type: ${meta.labelEn}`, `Reset Products: ${freshItems.length}`],
          'warning'
        );
        setConfirmReplace(false);
        setCategoryFilter('all');
        setSearch('');
        if (selectedShop) {
          localStorage.setItem(`dokanos_catalog_clean_v4_${selectedShop.id}`, '1');
        }
        await refreshDeveloperWorkspace();
        await loadProducts(selectedShop.id);
        setNotice(
          `Reset ${meta.labelEn} catalog with ${freshItems.length} default product(s). Other systems remain isolated.`
        );
        return;
      }

      const { added } = mergeTemplateCatalogWithoutDuplicates(
        products,
        selectedTemplate,
        selectedShop.id,
        selectedShop.shopCode,
        undefined,
        rules,
        managerLabel,
        primaryWarehouse
      );
      for (const item of added) {
        await upsertShopSubdoc(selectedShop.id, 'products', item);
      }
      if (added.length > 0) {
        setCategoryFilter('all');
        setSearch('');
        await notifyAudit(
          'CATALOG_IMPORTED_BY_CONTROL_PLANE',
          `Loaded ${added.length} ${meta.labelEn} items into ${selectedShop.name}`,
          [`Shop Type: ${meta.labelEn}`, `Items added: ${added.length}`]
        );
      }
      await refreshDeveloperWorkspace();
      await loadProducts(selectedShop.id);
      setNotice(
        added.length > 0
          ? `Added ${added.length} ${meta.labelEn} product(s) to ${selectedShop.name}.`
          : `All ${meta.labelEn} items already exist in ${selectedShop.name}.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCleanOtherCatalogItems = async () => {
    if (!selectedShop || !canManageProducts) return;
    setBusy(true);
    setNotice('');
    try {
      const meta = getCatalogTemplateMeta(selectedTemplate);
      if (selectedShop.businessType !== selectedTemplate) {
        await updateShopFields(selectedShop.id, { businessType: selectedTemplate });
      }
      const removedCount = otherSystemProducts.length;
      for (const otherItem of otherSystemProducts) {
        await deleteShopSubdoc(selectedShop.id, 'products', otherItem.id);
      }
      localStorage.setItem(`dokanos_catalog_clean_v4_${selectedShop.id}`, '1');
      setCategoryFilter('all');
      setSearch('');
      await notifyAudit(
        'SHOP_CATALOG_CLEANED',
        `Purged ${removedCount} hidden other-system product(s) from ${selectedShop.name}`,
        [`Removed: ${removedCount}`, `Active System: ${meta.labelEn}`],
        'warning'
      );
      await refreshDeveloperWorkspace();
      await loadProducts(selectedShop.id);
      setNotice(
        `Removed ${removedCount} stored item(s) from other systems. Only ${meta.labelEn} items exist now.`
      );
    } finally {
      setBusy(false);
    }
  };

  const samplePlaceholder =
    selectedTemplate === 'cosmetics'
      ? 'e.g. Velvet Matte Lipstick'
      : selectedTemplate === 'garments'
        ? 'e.g. Premium Cotton Panjabi'
        : selectedTemplate === 'mobile_shop'
          ? 'e.g. 33W Fast Type-C Charger'
          : selectedTemplate === 'electric_shop'
            ? 'e.g. LED Bulb 15W Daylight'
            : selectedTemplate === 'pharmacy'
              ? 'e.g. Paracetamol 500mg'
              : 'e.g. Miniket Rice Premium';

  return (
    <div className="space-y-5">
      {/* Shop Selector, Business Catalog Type Picker & Permissions */}
      <div className="erp-card p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {language === 'bn' ? 'শপ নির্বাচন করুন (Managed Catalog)' : 'Select Target Shop (Managed Catalog)'}
            </label>
            <select
              value={selectedShopId}
              onChange={(e) => setSelectedShopId(e.target.value)}
              className="erp-select"
            >
              {realShops.length === 0 ? (
                <option value="">No registered shops available</option>
              ) : (
                realShops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.shopCode}) · {getCatalogTemplateMeta(inferShopCatalogKey(s)).labelEn}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="lg:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {language === 'bn' ? 'শপের ধরন (ক্যাটালগ টেমপ্লেট)' : 'Shop Business Catalog Type'}
            </label>
            <select
              value={selectedTemplate}
              disabled={!selectedShop || !canManageProducts}
              onChange={(e) => handleAssignBusinessType(e.target.value as ShopCatalogKey)}
              className="erp-select"
            >
              {ALL_SHOP_CATALOG_KEYS.map((key) => {
                const meta = getCatalogTemplateMeta(key);
                const count = getCatalogItemCount(key);
                return (
                  <option key={key} value={key}>
                    {language === 'bn'
                      ? `${meta.labelBn} (${count}টি পণ্য)`
                      : `${meta.labelEn} (${count} items)`}
                  </option>
                );
              })}
            </select>
          </div>

          {selectedShop && canManageProducts && (
            <div className="lg:col-span-3 flex flex-wrap lg:justify-end gap-2">
              <button
                type="button"
                onClick={openNewProduct}
                className="erp-btn-primary w-full lg:w-auto justify-center"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{language === 'bn' ? 'নতুন পণ্য যোগ' : 'Add Product'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Dedicated Shop-Category Catalog Presets Strip */}
        {selectedShop && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Store className="w-4 h-4 text-emerald-700" />
                  <span>
                    {language === 'bn'
                      ? `ক্যাটাগরি অনুযায়ী ক্যাটালগ: ${templateMeta.labelBn} (${getCatalogItemCount(selectedTemplate)}টি পণ্য)`
                      : `Shop-Specific Catalog: ${templateMeta.labelEn} · ${getCatalogItemCount(selectedTemplate)} items`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {language === 'bn' ? templateMeta.descriptionBn : templateMeta.descriptionEn}
                </p>
              </div>

              {canManageProducts && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleLoadShopTypeCatalog(false)}
                    className="erp-btn-secondary"
                  >
                    <Package className="w-3.5 h-3.5 text-emerald-700" />
                    <span>
                      {language === 'bn'
                        ? `${templateMeta.labelBn} ডিফল্ট পণ্য সিঙ্ক`
                        : `Sync ${templateMeta.labelEn.split(' (')[0]} Defaults`}
                    </span>
                  </button>

                  {!confirmReplace ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmReplace(true)}
                      className="erp-btn-dark"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{language === 'bn' ? 'এই সিস্টেম রিসেট' : 'Reset This System'}</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleLoadShopTypeCatalog(true)}
                        className="px-3 py-1.5 text-xs font-semibold bg-rose-600 text-white rounded-lg hover:bg-rose-700 whitespace-nowrap"
                      >
                        Confirm Reset ({templateMeta.labelEn.split(' (')[0]})
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReplace(false)}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 bg-white rounded-lg hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Interactive Shop Type Selector Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {ALL_SHOP_CATALOG_KEYS.map((key) => {
                const meta = getCatalogTemplateMeta(key);
                const count = getCatalogItemCount(key);
                const active = selectedTemplate === key;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!canManageProducts || busy}
                    onClick={() => handleAssignBusinessType(key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {language === 'bn'
                      ? `${meta.labelBn.split(' ও ')[0]} (${count})`
                      : `${meta.labelEn.split(' & ')[0].split(' (')[0]} (${count})`}
                  </button>
                );
              })}
            </div>

            {otherSystemProducts.length > 0 && canManageProducts && (
              <div className="mt-2 p-3 rounded-lg bg-slate-100 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-700 font-medium">
                  {language === 'bn'
                    ? `অন্য সিস্টেমের ${otherSystemProducts.length}টি পণ্য আলাদা রাখা হয়েছে এবং "${templateMeta.labelBn}" সিস্টেমে দেখানো হচ্ছে না।`
                    : `${otherSystemProducts.length} item(s) saved under other business systems are strictly isolated & hidden here.`}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCleanOtherCatalogItems}
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-800 text-white rounded-lg hover:bg-slate-900 whitespace-nowrap"
                >
                  {language === 'bn'
                    ? 'অন্য সিস্টেমের পণ্য মুছুন'
                    : 'Purge Other-System Data'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Per-Shop Product Catalog Permissions */}
        {selectedShop && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>Shop Owner Product Catalog Permissions</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                By default, shop owners cannot add, edit, or delete products. Grant explicit permission here only if needed.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: 'canAdd', label: 'Allow Shop Add' },
                  { key: 'canEdit', label: 'Allow Shop Edit' },
                  { key: 'canDelete', label: 'Allow Shop Delete' },
                ] as { key: keyof ProductPermissions; label: string }[]
              ).map((item) => {
                const enabled = shopPerms[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={busy || !canToggleShopPerms}
                    onClick={() => handleToggleShopProductPerm(item.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      enabled
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    } disabled:opacity-60`}
                  >
                    {enabled ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Search + Category Filter + Product Table */}
      <div className="erp-card overflow-hidden">
        <div className="erp-card-header flex-wrap gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {selectedShop
                ? `${selectedShop.name} · ${templateMeta.labelEn} (${filteredProducts.length}/${systemProducts.length})`
                : 'Products'}
            </h3>
            <p className="text-[11px] text-slate-500">
              Isolated System: {templateMeta.labelEn} · Active Module Rules: {defaultAllowedModulesForShop.join(', ') || 'None'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="erp-select w-full sm:w-48 text-xs py-1.5"
            >
              <option value="all">All Categories ({systemProducts.length})</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2 w-full sm:w-64 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, code, brand..."
                className="w-full text-xs bg-transparent focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="erp-thead">
              <tr>
                <th className="erp-th w-20"># No.</th>
                <th className="erp-th">Product (EN / বাংলা)</th>
                <th className="erp-th">Category & Brand</th>
                <th className="erp-th">Code</th>
                <th className="erp-th text-right">Purchase / Sell</th>
                <th className="erp-th">Stock & Units</th>
                <th className="erp-th">Module Rules</th>
                <th className="erp-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-xs text-slate-500">
                    Loading shop product catalog...
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-xs text-slate-500">
                    No matching products in this shop. Click &ldquo;Merge / Switch Catalog&rdquo; or &ldquo;Add Product&rdquo; above.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p, idx) => {
                  const rules = p.allowedModules?.length
                    ? p.allowedModules
                    : (['pos', 'inventory', 'purchases', 'barcodes'] as const);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="erp-td font-mono-num text-xs font-semibold text-emerald-700">
                        {formatProductNumber(p, idx)}
                      </td>
                      <td className="erp-td">
                        <div className="font-semibold text-slate-900 text-xs">{p.nameEn}</div>
                        <div className="text-[11px] text-slate-500">{p.nameBn}</div>
                      </td>
                      <td className="erp-td text-xs text-slate-600">
                        <div className="font-medium text-slate-800">{p.category}</div>
                        {p.brand && <div className="text-[11px] text-slate-500">{p.brand}</div>}
                      </td>
                      <td className="erp-td font-mono-num text-xs text-slate-700">{p.code}</td>
                      <td className="erp-td text-right font-mono-num text-xs">
                        <div className="text-slate-500">{formatBDT(p.purchasePrice, language)}</div>
                        <div className="font-semibold text-emerald-700">
                          {formatBDT(p.sellingPrice, language)} / {p.baseUnit}
                        </div>
                      </td>
                      <td className="erp-td font-mono-num text-xs text-slate-800">
                        {formatStockSummary(p.currentStock, p.baseUnit, p.unitConversions)}
                      </td>
                      <td className="erp-td text-[11px] font-mono text-slate-600">
                        {rules.map((r) => r.toUpperCase()).join(' · ')}
                      </td>
                      <td className="erp-td">
                        <div className="flex justify-end gap-1.5">
                          {canManageProducts && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditProduct(p)}
                                className="p-1.5 border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
                                title="Edit Product"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(p)}
                                className="p-1.5 border border-slate-200 rounded-md hover:bg-rose-50 text-rose-600"
                                title="Delete Product"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ADD / EDIT PRODUCT MODAL */}
      {showModal && selectedShop && (
        <div className="erp-modal-overlay">
          <div className="erp-modal-panel max-w-3xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {editing ? `Edit Product · ${editing.nameEn}` : `Add ${templateMeta.labelEn} Product to ${selectedShop.name}`}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Managed Catalog · Business Type: {templateMeta.labelEn} · Model: {selectedShop.shopModel || 'Full ERP'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">English Name</label>
                  <input
                    type="text"
                    value={form.nameEn}
                    onChange={(e) => {
                      const val = e.target.value;
                      const dict = !form.nameBn ? lookupLocalBengaliDictionary(val) : null;
                      setForm((prev) => ({
                        ...prev,
                        nameEn: val,
                        nameBn: dict && !prev.nameBn ? dict : prev.nameBn,
                      }));
                    }}
                    placeholder={samplePlaceholder}
                    className="erp-input"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-700">Bengali Name (বাংলা)</label>
                    <button
                      type="button"
                      disabled={translating || !form.nameEn.trim()}
                      onClick={async () => {
                        setTranslating(true);
                        try {
                          const res = await suggestBengaliProductName(form.nameEn, form.category);
                          if (res.nameBn) setForm((prev) => ({ ...prev, nameBn: res.nameBn }));
                        } finally {
                          setTranslating(false);
                        }
                      }}
                      className="text-[11px] font-medium text-emerald-700 hover:underline flex items-center gap-1"
                    >
                      <Languages className="w-3 h-3" />
                      <span>{translating ? 'Translating...' : 'Suggest Bengali'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={form.nameBn}
                    onChange={(e) => setForm({ ...form, nameBn: e.target.value })}
                    className="erp-input"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Product #, Code & Barcode
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={form.productNumber}
                      onChange={(e) => setForm({ ...form, productNumber: e.target.value })}
                      className="erp-input font-mono-num"
                      placeholder="#001"
                    />
                    <input
                      type="text"
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value })}
                      className="erp-input font-mono-num"
                      placeholder="PRD-1001"
                    />
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={form.barcode}
                        onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                        className="erp-input font-mono-num flex-1 min-w-0"
                        placeholder="Barcode"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            barcode: `894${String(Date.now()).slice(-10)}`,
                          }))
                        }
                        className="px-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 shrink-0"
                        title="Generate Barcode"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Brand & Base Unit</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={form.brand}
                      onChange={(e) => setForm({ ...form, brand: e.target.value })}
                      placeholder="Brand (optional)"
                      className="erp-input"
                    />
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
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category ({templateMeta.labelEn})
                  </label>
                  <input
                    type="text"
                    list="shop-type-category-options"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="erp-input"
                  />
                  <datalist id="shop-type-category-options">
                    {templateMeta.suggestedCategories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {templateMeta.suggestedCategories.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, category: c }))}
                        className={`px-2 py-0.5 text-[11px] rounded border transition-colors ${
                          form.category === c
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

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
                    className="text-xs text-slate-600"
                  />
                </div>
              </div>

              {/* Unit Conversions */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="text-xs font-semibold text-slate-900">
                  Unit Matrix (Base: 1 {form.baseUnit} = ৳{form.sellingPrice})
                </div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(form.unitConversions).map(([u, factor]) => (
                    <div
                      key={u}
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded text-xs font-mono-num flex items-center gap-1.5"
                    >
                      <span>
                        1 {u} = {factor} {form.baseUnit} (৳
                        {calculatePriceForUnit(form.sellingPrice, u, form.baseUnit, form.unitConversions)})
                      </span>
                      {u !== form.baseUnit && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...form.unitConversions };
                            delete next[u];
                            setForm({ ...form, unitConversions: next });
                          }}
                          className="text-rose-600 font-bold"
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
                    className="erp-input w-20 text-xs font-mono-num"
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
                    className="erp-btn-dark py-1 px-2.5 text-xs"
                  >
                    Add Unit Rule
                  </button>
                </div>
              </div>

              {/* Module Rules */}
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                <div className="text-xs font-semibold text-emerald-950 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>Module Access Rules (Based on Shop Model: {selectedShop.shopModel || 'Full ERP'})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PRODUCT_MODULE_RULES.map((rule) => {
                    const shopAllowsModule = enabledShopModules.includes(rule.shopModule);
                    const checked = form.allowedModules.includes(rule.key) && shopAllowsModule;
                    return (
                      <label
                        key={rule.key}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs ${
                          shopAllowsModule
                            ? 'bg-white border-slate-200 cursor-pointer'
                            : 'bg-slate-100 border-slate-200 opacity-50 cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!shopAllowsModule}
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
                        <span>
                          {rule.labelEn} {!shopAllowsModule && '(Module Disabled for Shop)'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowModal(false)} className="erp-btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="erp-btn-primary">
                  {busy ? 'Saving...' : editing ? 'Update Product' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
