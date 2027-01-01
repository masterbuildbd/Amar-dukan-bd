import React, { useMemo, useState } from 'react';
import { FilterX, LogOut, Save, Search } from 'lucide-react';
import {
  buildInboundGridRows,
  formatQtyTwoDecimals,
  groupAcceptedInboundByTransfer,
  InboundReceiveBatch,
} from '../../lib/transferWorkflow';
import { LocationTransfer, Product } from '../../types';

export interface TransferInboundNewFormProps {
  transfers: LocationTransfer[];
  products: Product[];
  busy: boolean;
  onSave: (batches: InboundReceiveBatch[]) => Promise<void>;
  onExit: () => void;
}

export const TransferInboundNewForm: React.FC<TransferInboundNewFormProps> = ({
  transfers,
  products,
  busy,
  onSave,
  onExit,
}) => {
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [fetchOnlyFilled, setFetchOnlyFilled] = useState(false);
  const [acceptedMap, setAcceptedMap] = useState<Record<string, boolean>>({});
  const [expiryDateMap, setExpiryDateMap] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState('');

  const allPendingRows = useMemo(
    () => buildInboundGridRows(transfers, products, '', acceptedMap, false),
    [transfers, products, acceptedMap]
  );

  const visibleRows = useMemo(
    () =>
      buildInboundGridRows(
        transfers,
        products,
        appliedSearch,
        acceptedMap,
        fetchOnlyFilled
      ),
    [transfers, products, appliedSearch, acceptedMap, fetchOnlyFilled]
  );

  const toggleAccepted = (key: string) => {
    setErrorMsg('');
    setAcceptedMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setExpiryDate = (key: string, value: string) => {
    setErrorMsg('');
    setExpiryDateMap((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setErrorMsg('');
    const batches = groupAcceptedInboundByTransfer(allPendingRows, acceptedMap, expiryDateMap);
    if (batches.length === 0) {
      setErrorMsg('Please check "Accepted" for at least one incoming transfer item.');
      return;
    }
    const missingExpiryRows = allPendingRows.filter(
      (row) => acceptedMap[row.key] && !(expiryDateMap[row.key] || row.item.expiryDate || '').trim()
    );
    if (missingExpiryRows.length > 0) {
      setErrorMsg(
        `Expiry Date is required before receiving: ${missingExpiryRows
          .map((r) => r.itemName)
          .join(', ')}`
      );
      return;
    }
    try {
      await onSave(batches);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to accept inbound transfers.');
    }
  };

  return (
    <div className="bg-[#f1f3f5] border border-slate-300 rounded-md p-4 sm:p-5 space-y-4">
      {/* Exact Title */}
      <h2 className="text-[19px] font-bold text-[#1f2937] tracking-tight">
        Transfer Inbound - New
      </h2>

      {errorMsg && (
        <div className="px-4 py-2 bg-rose-50 border border-rose-300 text-rose-800 text-xs font-medium rounded-sm">
          {errorMsg}
        </div>
      )}

      {/* Exact Filter Bar: Search + SEARCH + SHOW ALL + Fetch all filled values */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              setAppliedSearch(search);
            }
          }}
          placeholder="Search"
          aria-label="Search incoming transfer items"
          className="w-full sm:w-[360px] h-9 px-3 text-[13px] text-slate-800 bg-transparent border border-slate-400 rounded-sm placeholder:text-slate-500 focus:outline-none focus:border-[#1B3252] focus:bg-white"
        />
        <button
          type="button"
          onClick={() => setAppliedSearch(search)}
          className="inline-flex items-center gap-1.5 h-9 px-4 text-[11px] font-bold uppercase tracking-wide rounded-sm bg-[#1B3252] hover:bg-[#132540] text-white transition-colors whitespace-nowrap"
        >
          <Search className="w-3.5 h-3.5" />
          <span>SEARCH</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setSearch('');
            setAppliedSearch('');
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

      {/* Excel-Style 14-Column Grid with Mandatory Expiry Date */}
      <div className="overflow-x-auto border border-[#b8c2cc] bg-white">
        <table className="w-full min-w-[980px] table-fixed border-collapse text-[11px] leading-tight text-slate-800">
          <thead>
            <tr className="bg-[#eef1f4] text-[#1f2937]">
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[3%]">#</th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[7.5%]">
                Item Receipt Id
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[8.5%]">
                Transferred From
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[8%]">
                Category Name
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[5.5%]">
                Item No
              </th>
              <th className="border border-[#c5ced6] px-1.5 py-2 font-bold text-center w-[12%]">
                Item Name
              </th>
              <th className="border border-[#c5ced6] px-1.5 py-2 font-bold text-center w-[8.5%]">
                Item Name (Other Lang.)
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[6.5%]">
                Brand Name
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[6.5%]">
                Packing Size
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[4.5%]">
                UOM
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[7%]">
                Receipt Date
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[5.5%]">
                Qty
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[11%] text-rose-700">
                Expiry Date *
              </th>
              <th className="border border-[#c5ced6] px-1 py-2 font-bold text-center w-[6%]">
                Accepted
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={14} className="px-4 py-8 text-center text-slate-500">
                  {fetchOnlyFilled
                    ? 'No incoming items checked yet.'
                    : 'No pending incoming transfer items.'}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, idx) => {
                const expVal = expiryDateMap[row.key] ?? row.item.expiryDate ?? '';
                const missingExp = row.accepted && !expVal.trim();
                return (
                  <tr
                    key={row.key}
                    className={
                      missingExp
                        ? 'bg-rose-50/70'
                        : idx % 2 === 1
                          ? 'bg-[#f4f6f8]'
                          : 'bg-white'
                    }
                  >
                    <td className="border border-[#c5ced6] px-1 py-1.5 text-center font-mono-num">
                      {idx + 1}
                    </td>
                    <td className="border border-[#c5ced6] px-1 py-1.5 text-center font-mono-num break-words">
                      {row.receiptId}
                    </td>
                    <td className="border border-[#c5ced6] px-1 py-1.5 text-center break-words">
                      {row.transferredFrom}
                    </td>
                    <td className="border border-[#c5ced6] px-1 py-1.5 text-center break-words">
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
                    <td className="border border-[#c5ced6] px-1 py-1.5 text-center break-words">
                      {row.brandName}
                    </td>
                    <td className="border border-[#c5ced6] px-1 py-1.5 text-center break-words">
                      {row.packingSize}
                    </td>
                    <td className="border border-[#c5ced6] px-1 py-1.5 text-center break-words">
                      {row.uom}
                    </td>
                    <td className="border border-[#c5ced6] px-1 py-1.5 text-center font-mono-num break-words">
                      {row.receiptDate}
                    </td>
                    <td className="border border-[#c5ced6] px-1 py-1.5 text-center font-mono-num">
                      {formatQtyTwoDecimals(row.pendingQty)}
                    </td>
                    <td className="border border-[#c5ced6] px-1 py-1 text-center">
                      <input
                        type="date"
                        value={expVal}
                        onChange={(e) => setExpiryDate(row.key, e.target.value)}
                        aria-label={`Expiry date for ${row.itemName}`}
                        required={row.accepted}
                        className={`w-full h-7 px-1 text-[10px] font-mono-num rounded-sm border focus:outline-none ${
                          missingExp
                            ? 'border-rose-500 bg-rose-50 text-rose-900 ring-1 ring-rose-300'
                            : 'border-slate-300 bg-white text-slate-800 focus:border-[#1B3252]'
                        }`}
                      />
                    </td>
                    <td className="border border-[#c5ced6] px-1 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={row.accepted}
                        onChange={() => toggleAccepted(row.key)}
                        aria-label={`Accept ${row.itemName} from ${row.transferredFrom}`}
                        className="w-4 h-4 accent-[#2D6A4F] cursor-pointer"
                      />
                    </td>
                  </tr>
                );
              })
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
