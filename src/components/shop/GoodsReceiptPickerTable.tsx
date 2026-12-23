import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Database, Search } from 'lucide-react';
import { formatDDMMYYYY } from '../../lib/erpViews';
import { formatPoDisplayNo, getGrSourceStatusLabel } from '../../lib/grWorkflow';
import { AppLanguage, Purchase } from '../../types';

export interface GoodsReceiptPickerTableProps {
  eligibleDocs: Purchase[];
  defaultWarehouse: string;
  language: AppLanguage;
  demoBusy: boolean;
  onSelectDoc: (doc: Purchase) => void;
  onBack: () => void;
  onLoadDemo: () => void;
}

export const GoodsReceiptPickerTable: React.FC<GoodsReceiptPickerTableProps> = ({
  eligibleDocs,
  defaultWarehouse,
  language,
  demoBusy,
  onSelectDoc,
  onBack,
  onLoadDemo,
}) => {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return eligibleDocs;
    return eligibleDocs.filter(
      (doc) =>
        doc.referenceNo.toLowerCase().includes(q) ||
        (doc.linkedPoRef || '').toLowerCase().includes(q) ||
        (doc.supplierName || '').toLowerCase().includes(q) ||
        (doc.department || '').toLowerCase().includes(q) ||
        (doc.warehouseTo || defaultWarehouse).toLowerCase().includes(q)
    );
  }, [eligibleDocs, search, defaultWarehouse]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{language === 'bn' ? 'GRN তালিকায় ফিরুন' : 'Back to GRN'}</span>
          </button>
          <div>
            <h1 className="text-lg font-display font-bold text-slate-900 leading-tight">
              {language === 'bn' ? 'নতুন GR এর জন্য নিশ্চিত PO নির্বাচন করুন' : 'Select Confirmed PO for New GR'}
            </h1>
            <p className="text-[11px] text-slate-500">
              {language === 'bn'
                ? 'যেকোনো নিশ্চিত PO-এর ডানদিকের চেক বাটনে ক্লিক করে Goods Receipt Note খুলুন।'
                : 'Click the green check action on any confirmed order to open its Goods Receipt Note.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-md px-2.5 py-1.5 focus-within:border-[#214B33]">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={language === 'bn' ? 'PO / সাপ্লায়ার খুঁজুন...' : 'Search PO, supplier...'}
              className="w-44 sm:w-56 text-xs bg-transparent focus:outline-none text-slate-900 placeholder:text-slate-400"
              aria-label="Search confirmed purchase orders"
            />
          </div>
          <span className="text-xs font-mono-num font-semibold text-slate-600 whitespace-nowrap">
            {filtered.length} {language === 'bn' ? 'টি অর্ডার' : 'orders'}
          </span>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="px-3.5 py-3 font-semibold text-center w-12 border-r border-slate-200/70">#</th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap border-r border-slate-200/70">
                  PO No
                </th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap border-r border-slate-200/70">
                  PO Date
                </th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap border-r border-slate-200/70">
                  Department Name
                </th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap border-r border-slate-200/70">
                  Location Name
                </th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap border-r border-slate-200/70">
                  Supplier Name
                </th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap border-r border-slate-200/70">
                  Status
                </th>
                <th className="px-3.5 py-3 font-semibold text-center whitespace-nowrap w-24">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center gap-3">
                      <span>
                        {language === 'bn'
                          ? 'GRN করার জন্য কোনো অপেক্ষমাণ PO পাওয়া যায়নি।'
                          : 'No confirmed purchase orders are waiting for goods receipt.'}
                      </span>
                      {eligibleDocs.length === 0 && (
                        <button
                          type="button"
                          onClick={onLoadDemo}
                          disabled={demoBusy}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#214B33] hover:bg-[#173624] text-white transition-colors"
                        >
                          <Database className="w-3.5 h-3.5" />
                          <span>{demoBusy ? 'Loading Demo POs...' : 'Load Demo Confirmed POs'}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filtered.map((doc, idx) => {
                  const poNo = formatPoDisplayNo(doc.linkedPoRef || doc.referenceNo, 'picker');
                  const statusLabel = getGrSourceStatusLabel(doc, language);
                  const isPartial = doc.status === 'partially_received';
                  return (
                    <tr
                      key={doc.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="px-3.5 py-2.5 text-center font-mono-num text-slate-600 border-r border-slate-200/60">
                        {idx + 1}
                      </td>
                      <td className="px-3.5 py-2.5 text-center font-mono-num font-semibold text-slate-900 whitespace-nowrap border-r border-slate-200/60">
                        {poNo}
                      </td>
                      <td className="px-3.5 py-2.5 text-center font-mono-num text-slate-700 whitespace-nowrap border-r border-slate-200/60">
                        {formatDDMMYYYY(doc.date)}
                      </td>
                      <td className="px-3.5 py-2.5 text-center text-slate-700 whitespace-nowrap border-r border-slate-200/60">
                        {doc.department || 'Operation'}
                      </td>
                      <td className="px-3.5 py-2.5 text-center text-slate-700 whitespace-nowrap border-r border-slate-200/60">
                        {doc.warehouseTo || defaultWarehouse}
                      </td>
                      <td
                        className="px-3.5 py-2.5 text-center font-medium text-slate-800 max-w-[260px] truncate border-r border-slate-200/60"
                        title={doc.supplierName || 'Assigned Supplier'}
                      >
                        {doc.supplierName || 'Assigned Supplier'}
                      </td>
                      <td className="px-3.5 py-2.5 text-center whitespace-nowrap border-r border-slate-200/60">
                        <span
                          className={`text-xs font-medium ${
                            isPartial ? 'text-amber-700' : 'text-slate-700'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="px-3.5 py-2 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectDoc(doc)}
                          aria-label={`Select ${poNo} for New Goods Receipt Note`}
                          title={language === 'bn' ? 'Goods Receipt Note খুলুন' : 'Create Goods Receipt Note'}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-[#214B33] hover:bg-[#173624] active:scale-95 text-white transition-all shadow-xs"
                        >
                          <CheckCircle2 className="w-4 h-4 stroke-[2.2]" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
