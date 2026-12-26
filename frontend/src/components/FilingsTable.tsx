import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, FileText, Search } from 'lucide-react';
import type { CompanyAnalysis, DisplayUnit } from '../types/mca';
import { formatDisplayDate, formatMoneyFromLakhs } from '../lib/format';
import { ProvenanceBadge } from './ProvenanceBadge';

export const FilingsTable: React.FC<{ data: CompanyAnalysis; unit: DisplayUnit }> = ({ data, unit }) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'flagged' | 'excluded'>('all');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 50;

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(data.filings.map((f) => f.category)))],
    [data.filings]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filings.filter((f) => {
      if (category !== 'All' && f.category !== category) return false;
      if (statusFilter === 'active' && f.status !== 'active') return false;
      if (statusFilter === 'excluded' && f.status === 'active') return false;
      if (statusFilter === 'flagged' && f.flags.length === 0) return false;
      if (q) {
        const hay = `${f.id} ${f.form} ${f.financial_year ?? ''} ${f.filed_iso ?? ''} ${f.filed_raw ?? ''} ${f.note ?? ''} ${f.flags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.filings, search, category, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleRows = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-card">
      <div className="border-b border-slate-100 bg-navy-50/35 p-5 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <FileText className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-navy-900">Complete Filing History Ledger</h2>
              <p className="text-xs text-slate-600">
                Showing {filtered.length} of {data.filings.length} raw filing rows (includes duplicates &amp; superseded versions for full auditability).
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter ID, form, FY..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs text-navy-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
            />
          </div>
        </div>

        {/* Filter bar */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setPage(1);
                }}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  category === cat
                    ? 'border-navy-900 bg-navy-900 text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-navy-200 hover:bg-navy-50 hover:text-navy-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-0.5 text-[11px] font-semibold sm:ml-auto">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Canonical' },
                { id: 'flagged', label: 'Flagged' },
                { id: 'excluded', label: 'Dup / Old' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setStatusFilter(s.id);
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1 transition ${
                  statusFilter === s.id ? 'bg-brand-500 text-white shadow-sm' : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Responsive table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-navy-50/70 text-[11px] font-bold uppercase tracking-wider text-navy-800">
            <tr>
              <th className="px-5 py-3">ID</th>
              <th className="px-3 py-3">Form / Type</th>
              <th className="px-3 py-3">Filed Date</th>
              <th className="px-3 py-3">FY</th>
              <th className="px-3 py-3 text-right">Key Value</th>
              <th className="px-3 py-3">Status &amp; Audit Flags</th>
              <th className="px-4 py-3 text-right">Raw</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-xs text-slate-500">
                  No filings match the current filters.
                </td>
              </tr>
            ) : (
              visibleRows.map((f) => {
                const rowKey = `${f.id}-${f.row_index}`;
                const expanded = expandedKey === rowKey;
                const isMuted = f.status !== 'active';

                let summaryValue = '—';
                if (f.revenue_lakhs !== null) {
                  summaryValue = `${formatMoneyFromLakhs(f.revenue_lakhs, unit)} rev`;
                } else if (typeof f.raw.amount_inr === 'number') {
                  summaryValue = formatMoneyFromLakhs(f.raw.amount_inr * 1e-5, unit);
                } else if (typeof f.raw.raised_inr === 'number') {
                  summaryValue = `${formatMoneyFromLakhs(f.raw.raised_inr * 1e-5, unit)} raised`;
                } else if (typeof f.raw.capital_inr === 'number') {
                  summaryValue = `${formatMoneyFromLakhs(f.raw.capital_inr * 1e-5, unit)} cap.`;
                } else if (typeof f.raw.shareholders === 'number') {
                  summaryValue = `${f.raw.shareholders} shareholders`;
                } else if (typeof f.raw.name === 'string') {
                  summaryValue = f.raw.name;
                }

                return (
                  <React.Fragment key={rowKey}>
                    <tr
                      className={`transition hover:bg-slate-50/90 ${
                        isMuted ? 'bg-slate-50/60 text-slate-400' : ''
                      }`}
                    >
                      <td className="px-5 py-3">
                        <span className="rounded bg-navy-50 px-1.5 py-0.5 font-mono text-xs font-bold text-navy-900">{f.id}</span>
                      </td>
                      <td className="px-3 py-3">
                        <div className={`font-medium ${isMuted ? 'line-through' : 'text-slate-900'}`}>{f.form}</div>
                        <div className="text-[11px] text-slate-400">{f.category}</div>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <div className="font-medium text-slate-700">{formatDisplayDate(f.filed_iso)}</div>
                        {f.date_format_normalized && (
                          <div className="font-mono text-[10px] text-amber-700">raw: {f.filed_raw}</div>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-600">{f.financial_year ?? '—'}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs font-medium text-slate-800 tabular-nums">
                        {summaryValue}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {f.status === 'duplicate' && <ProvenanceBadge type="anomaly" label="Duplicate (excluded)" compact />}
                          {f.status === 'superseded' && <ProvenanceBadge type="unavailable" label="Superseded" compact />}
                          {f.flags
                            .filter((fl) => !fl.toLowerCase().startsWith('duplicate') && !fl.toLowerCase().startsWith('superseded'))
                            .map((fl) => (
                              <ProvenanceBadge
                                key={fl}
                                type={
                                  fl.includes('anomaly') || fl.includes('unit error')
                                    ? 'anomaly'
                                    : fl.includes('Revised')
                                    ? 'revised'
                                    : 'inferred'
                                }
                                label={fl}
                                compact
                              />
                            ))}
                          {f.status === 'active' && f.flags.length === 0 && <ProvenanceBadge type="actual" compact />}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setExpandedKey(expanded ? null : rowKey)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          JSON {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        </button>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="bg-navy-950 text-slate-100">
                        <td colSpan={7} className="px-5 py-3.5">
                          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            <span>Original Raw Filing JSON ({f.id})</span>
                            <span>Never modified during analysis</span>
                          </div>
                          <pre className="mt-2 overflow-x-auto font-mono text-xs leading-relaxed text-accent-200">
                            {JSON.stringify(f.raw, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-col items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-xs text-slate-600 sm:flex-row sm:px-6">
          <span>
            Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} filings
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="font-mono text-[11px] font-semibold text-slate-700">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
