import React, { useMemo, useState } from 'react';
import { FilterX, Info, LogOut, Save, X } from 'lucide-react';
import {
  buildOutboundGridRows,
  formatQtyTwoDecimals,
  OutboundGridRow,
  validateOutboundSelections,
} from '../../lib/transferWorkflow';
import { Product } from '../../types';

export interface TransferOutboundNewFormProps {
  products: Product[];
  locations: string[];
  peerShopNames?: string[];
  defaultFromLocation: string;
  busy: boolean;
  onSave: (payload: {
    fromLocation: string;
    toLocation: string;
    selectedRows: OutboundGridRow[];
  }) => Promise<void>;
  onExit: () => void;
  onRequestAddLocation?: () => void;
}

export const TransferOutboundNewForm: React.FC<TransferOutboundNewFormProps> = ({
  products,
  locations,
  peerShopNames = [],
  defaultFromLocation,
  busy,
  onSave,
  onExit,
  onRequestAddLocation,
}) => {
  const primaryLocation = locations[0] || 'Main Store';
  const [fromLocation, setFromLocation] = useState<string>(defaultFromLocation || primaryLocation);
  const [toLocation, setToLocation] = useState<string>('');
  const [showInfoBanner, setShowInfoBanner] = useState(true);
  const [search, setSearch] = useState('');
  const [fetchOnlyFilled, setFetchOnlyFilled] = useState(false);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, number>>({});
  const [errorMsg, setErrorMsg] = useState('');

  const destinationOptions = useMemo(
    () => locations.filter((loc) => loc !== fromLocation),
    [locations, fromLocation]
  );

  const peerDestinationOptions = useMemo(() => {
    const ownSet = new Set(locations.map((l) => l.trim().toLowerCase()));
    const fromLower = fromLocation.trim().toLowerCase();
    return peerShopNames
      .map((name) => name.trim())
      .filter((name) => name && name.toLowerCase() !== fromLower && !ownSet.has(name.toLowerCase()));
  }, [peerShopNames, locations, fromLocation]);

  const visibleRows = useMemo(
    () =>
      buildOutboundGridRows(
        products,
        fromLocation,
        primaryLocation,
        search,
        qtyDrafts,
        fetchOnlyFilled
      ),
    [products, fromLocation, primaryLocation, search, qtyDrafts, fetchOnlyFilled]
  );

  const allRowsForValidation = useMemo(
    () => buildOutboundGridRows(products, fromLocation, primaryLocation, '', qtyDrafts, false),
    [products, fromLocation, primaryLocation, qtyDrafts]
  );

  const handleQtyChange = (productId: string, rawVal: string) => {
    setErrorMsg('');
    if (rawVal === '') {
      setQtyDrafts((prev) => ({ ...prev, [productId]: 0 }));
      return;
    }
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setQtyDrafts((prev) => ({ ...prev, [productId]: parsed }));
  };

  const handleSave = async () => {
    setErrorMsg('');
    const result = validateOutboundSelections(allRowsForValidation, fromLocation, toLocation);
    if (!result.valid) {
      setErrorMsg(result.error || 'Please check your transfer quantities and destination.');
      return;
    }
    try {
      await onSave({
        fromLocation,
        toLocation,
        selectedRows: result.selectedRows,
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save outbound transfer.');
    }
  };

  return (
    <div className="bg-[#f1f3f5] border border-slate-300 rounded-md p-4 sm:p-5 space-y-4">
      {/* Exact Title */}
      <h2 className="text-[19px] font-bold text-[#1f2937] tracking-tight">
        Transfer Outbound - New
      </h2>

      {/* Transferred To dropdown (+ compact From selector for multi-location control) */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <div className="w-full sm:w-[360px]">
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Transferred To
          </label>
          <select
            value={toLocation}
            onChange={(e) => {
              setToLocation(e.target.value);
              setErrorMsg('');
            }}
            aria-label="Transferred To"
            className="w-full h-10 px-3 text-[13px] text-slate-800 bg-transparent border border-slate-400 rounded focus:outline-none focus:border-[#1B3252] focus:bg-white"
          >
            <option value="">Transferred To</option>
            {destinationOptions.length > 0 && (
              <optgroup label="Own Locations">
                {destinationOptions.map((loc) => (
                  <option key={`own-${loc}`} value={loc}>
                    {loc}
                  </option>
                ))}
              </optgroup>
            )}
            {peerDestinationOptions.length > 0 && (
              <optgroup label="Other Shops">
                {peerDestinationOptions.map((shopName) => (
                  <option key={`peer-${shopName}`} value={shopName}>
                    {shopName}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {locations.length > 1 && (
          <div className="w-full sm:w-[220px]">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              From Location
            </label>
            <select
              value={fromLocation}
              onChange={(e) => {
                const nextFrom = e.target.value;
                setFromLocation(nextFrom);
                if (toLocation === nextFrom) setToLocation('');
                setErrorMsg('');
              }}
              aria-label="From Location"
              className="w-full h-10 px-3 text-[13px] text-slate-800 bg-transparent border border-slate-400 rounded focus:outline-none focus:border-[#1B3252] focus:bg-white"
            >
              {locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
        )}

        {destinationOptions.length === 0 && peerDestinationOptions.length === 0 && onRequestAddLocation && (
          <button
            type="button"
            onClick={onRequestAddLocation}
            className="mt-4 px-3 py-2 text-xs font-semibold rounded border border-slate-400 bg-white hover:bg-slate-50 text-slate-800"
          >
            + Add Location
          </button>
        )}
      </div>

      {/* Exact Reservation Info Banner */}
      {showInfoBanner && (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#cbe3f3] border border-[#9cc5e3] text-[#154360] text-[12.5px] rounded-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <Info className="w-4 h-4 shrink-0 text-[#1b6ca8]" />
            <span>
              If you select your location, it means you reserve items, you can&apos;t use reserved
              items till you transfer them in.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowInfoBanner(false)}
            aria-label="Dismiss info banner"
            className="p-0.5 text-[#154360] hover:opacity-70 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-2 bg-rose-50 border border-rose-300 text-rose-800 text-xs font-medium rounded-sm">
          {errorMsg}
        </div>
      )}

      {/* Search / SHOW ALL / Fetch all filled values */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search"
          aria-label="Search items"
          className="w-full sm:w-[360px] h-9 px-3 text-[13px] text-slate-800 bg-transparent border border-slate-400 rounded-sm placeholder:text-slate-500 focus:outline-none focus:border-[#1B3252] focus:bg-white"
        />
        <button
          type="button"
          onClick={() => {
            setSearch('');
            setFetchOnlyFilled(false);
          }}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 text-[11px] font-bold uppercase tracking-wide rounded-sm bg-[#8a96a8] hover:bg-[#738096] text-white transition-colors whitespace-nowrap"
        >
          <FilterX className="w-3.5 h-3.5" />
          <span>SHOW ALL</span>
        </button>
        <label className="inline-flex items-center gap-2 text-[13px] text-slate-800 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={fetchOnlyFilled}
            onChange={(e) => setFetchOnlyFilled(e.target.checked)}
            className="w-4 h-4 accent-[#1B3252] border-slate-500 rounded-sm"
          />
          <span>Fetch all filled values</span>
        </label>
      </div>

      {/* Exact Excel-Style 12-Column Grid */}
      <div className="overflow-x-auto border border-[#b8c2cc] bg-white">
        <table className="w-full min-w-[820px] table-fixed border-collapse text-[11px] leading-tight text-slate-800">
          <thead>
            <tr className="bg-[#eef1f4] text-[#1f2937]">
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[3%]">#</th>
              <th className="border border-[#c5ced6] px-1.5 py-2 font-bold text-center w-[9%]">
                Item Receipt Id
              </th>
              <th className="border border-[#c5ced6] px-1.5 py-2 font-bold text-center w-[10%]">
                Category Name
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[7%]">
                Item No
              </th>
              <th className="border border-[#c5ced6] px-1.5 py-2 font-bold text-center w-[15%]">
                Item Name
              </th>
              <th className="border border-[#c5ced6] px-1.5 py-2 font-bold text-center w-[12%]">
                Item Name (Other Lang.)
              </th>
              <th className="border border-[#c5ced6] px-1.5 py-2 font-bold text-center w-[8%]">
                Brand Name
              </th>
              <th className="border border-[#c5ced6] px-1.5 py-2 font-bold text-center w-[8%]">
                Packing Size
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[6%]">
                UOM
              </th>
              <th className="border border-[#c5ced6] px-1.5 py-2 font-bold text-center w-[8%]">
                Receipt Date
              </th>
              <th className="border border-[#c5ced6] px-1.5 py-2 font-bold text-center w-[7%]">
                On Hand
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[7%]">
                Qty
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={12} className="px-4 py-8 text-center text-slate-500">
                  {fetchOnlyFilled
                    ? 'No items have a Qty filled yet.'
                    : 'No items match your search.'}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, idx) => (
                <tr
                  key={row.product.id}
                  className={idx % 2 === 1 ? 'bg-[#f4f6f8]' : 'bg-white'}
                >
                  <td className="border border-[#c5ced6] px-1 py-1.5 text-center font-mono-num">
                    {idx + 1}
                  </td>
                  <td className="border border-[#c5ced6] px-1.5 py-1.5 text-center font-mono-num break-words">
                    {row.receiptId}
                  </td>
                  <td className="border border-[#c5ced6] px-1.5 py-1.5 text-center break-words">
                    {row.categoryName}
                  </td>
                  <td className="border border-[#c5ced6] px-1 py-1.5 text-center font-mono-num break-words">
                    {row.itemNo}
                  </td>
                  <td className="border border-[#c5ced6] px-1.5 py-1.5 text-center break-words">
                    {row.itemName}
                  </td>
                  <td className="border border-[#c5ced6] px-1.5 py-1.5 text-center break-words">
                    {row.itemNameOtherLang}
                  </td>
                  <td className="border border-[#c5ced6] px-1.5 py-1.5 text-center break-words">
                    {row.brandName}
                  </td>
                  <td className="border border-[#c5ced6] px-1.5 py-1.5 text-center break-words">
                    {row.packingSize}
                  </td>
                  <td className="border border-[#c5ced6] px-1 py-1.5 text-center break-words">
                    {row.uom}
                  </td>
                  <td className="border border-[#c5ced6] px-1.5 py-1.5 text-center font-mono-num break-words">
                    {row.receiptDate}
                  </td>
                  <td className="border border-[#c5ced6] px-1.5 py-1.5 text-center font-mono-num">
                    {formatQtyTwoDecimals(row.onHand)}
                  </td>
                  <td className="border border-[#c5ced6] px-1 py-1 text-center">
                    <input
                      type="number"
                      min={0}
                      max={row.onHand}
                      step="any"
                      value={row.qty === 0 ? '0' : String(row.qty)}
                      onChange={(e) => handleQtyChange(row.product.id, e.target.value)}
                      aria-label={`Qty for ${row.itemName}`}
                      className="w-full h-7 px-1 text-center text-[11px] font-mono-num bg-white border border-slate-400 rounded-[2px] focus:outline-none focus:border-[#1B3252]"
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Exact Bottom-Left SAVE & EXIT Buttons */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleSave}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-bold uppercase tracking-wide rounded-sm bg-[#2D6A4F] hover:bg-[#24563f] text-white disabled:opacity-50 transition-colors"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{busy ? 'SAVING...' : 'SAVE'}</span>
        </button>
        <button
          type="button"
          onClick={onExit}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-[12px] font-bold uppercase tracking-wide rounded-sm bg-[#8B2635] hover:bg-[#701e2b] text-white disabled:opacity-50 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>EXIT</span>
        </button>
      </div>
    </div>
  );
};
