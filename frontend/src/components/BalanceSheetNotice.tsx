import React from 'react';
import { FileQuestion, Info } from 'lucide-react';
import type { MissingFieldItem } from '../types/mca';
import { ProvenanceBadge } from './ProvenanceBadge';

export const BalanceSheetNotice: React.FC<{ items: MissingFieldItem[] }> = ({ items }) => {
  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-card sm:p-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-50 text-navy-700 ring-1 ring-navy-100">
            <FileQuestion className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-navy-900">Data Coverage &amp; Unavailable MCA Fields</h3>
            <p className="text-xs text-slate-600">
              We never fabricate missing balance sheet or registration figures. Here is exactly what is absent from this extract.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div
            key={item.field}
            className="rounded-xl border border-dashed border-slate-300 bg-navy-50/40 p-3.5 transition hover:border-brand-200 hover:bg-white"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-navy-900">{item.field}</span>
              <ProvenanceBadge type={item.status} compact />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.reason}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-xl border border-brand-100 bg-brand-50/70 px-3.5 py-2.5 text-xs text-navy-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
        <span>
          <strong>Why this matters:</strong> Showing explicit gaps builds higher investor trust than filling empty cards with
          &ldquo;Unavailable&rdquo; or guessing Assets/Liabilities/PBT/Tax. Upload a richer MCA XBRL/AOC-4 JSON extract anytime to populate these fields automatically.
        </span>
      </div>
    </section>
  );
};
