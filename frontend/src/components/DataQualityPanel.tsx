import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type { CompanySummary, DataQualityIssue, Severity } from '../types/mca';
import { SeverityBadge } from './ProvenanceBadge';

export const DataQualityPanel: React.FC<{
  issues: DataQualityIssue[];
  score: number;
  summary?: CompanySummary;
}> = ({ issues, score, summary }) => {
  const [filter, setFilter] = useState<'all' | 'resolved' | 'unresolved' | Severity>('all');

  const resolvedCount = issues.filter((i) => i.resolution_status === 'resolved').length;
  const unresolvedCount = issues.filter((i) => i.resolution_status !== 'resolved').length;
  const countBy = (s: Severity) => issues.filter((i) => i.severity === s).length;

  const filtered = issues.filter((i) => {
    if (filter === 'all') return true;
    if (filter === 'resolved') return i.resolution_status === 'resolved';
    if (filter === 'unresolved') return i.resolution_status !== 'resolved';
    return i.severity === filter;
  });

  const breakdown = summary?.score_breakdown ?? [];
  const totalDeduction = summary?.score_deduction_total ?? Math.max(0, 100 - score);
  const scoreBase = summary?.score_base ?? 100;

  return (
    <section id="data-audit" className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <ShieldAlert className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Forensic Data Quality &amp; Anomaly Audit</h2>
              <p className="text-xs text-slate-500">
                Clear separation between automatically resolved normalization steps and unresolved warnings requiring source-PDF checks.
              </p>
            </div>
          </div>
          <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-left sm:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Reliability Score</p>
            <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">{score}/100</p>
          </div>
        </div>

        {/* Detected / Resolved / Unresolved counters */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total Detected</p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">{issues.length}</p>
            <p className="text-[11px] text-slate-500">Checks flagged across raw JSON</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">Automatically Resolved</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">{resolvedCount}</p>
            <p className="text-[11px] text-emerald-800/80">Deduplicated, normalized, revised applied</p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-800">Unresolved Warnings</p>
            <p className="mt-1 font-mono text-2xl font-bold text-rose-700 tabular-nums">{unresolvedCount}</p>
            <p className="text-[11px] text-rose-800/80">Require source MCA PDF/XBRL review</p>
          </div>
        </div>

        {/* Transparent Score Calculation Formula */}
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">
              <Info className="h-3.5 w-3.5 text-brand-600" />
              How the Data Quality Score Is Calculated
            </div>
            <span className="font-mono text-xs font-semibold text-slate-700">
              max(15, {scoreBase} − {totalDeduction}) = {score}/100
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Starts at <strong>100</strong>. Deductions: Critical (−22), High (−14), Medium (−8), Low (−4), Info (0), Missing CIN (−6), Missing Address (−4). Floored at <strong>15</strong> so unreliable extracts are never hidden.
          </p>

          {breakdown.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[460px] text-left text-xs">
                <thead className="border-b border-slate-200 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-1.5 pr-3">Deduction Reason</th>
                    <th className="py-1.5 px-2">Status</th>
                    <th className="py-1.5 pl-3 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  {breakdown.map((b, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5 pr-3 text-slate-700">{b.label}</td>
                      <td className="py-1.5 px-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            b.resolution_status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {b.resolution_status === 'resolved' ? 'Resolved' : 'Unresolved'}
                        </span>
                      </td>
                      <td className="py-1.5 pl-3 text-right font-mono font-semibold text-rose-700 tabular-nums">{b.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Filter pills */}
        <div className="mt-5 flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${issues.length})` },
              { id: 'unresolved', label: `Unresolved (${unresolvedCount})` },
              { id: 'resolved', label: `Resolved (${resolvedCount})` },
              { id: 'critical', label: `Critical (${countBy('critical')})` },
              { id: 'high', label: `High (${countBy('high')})` },
              { id: 'medium', label: `Medium (${countBy('medium')})` },
              { id: 'low', label: `Low (${countBy('low')})` },
              { id: 'info', label: `Info (${countBy('info')})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                filter === pill.id
                  ? 'border-brand-500 bg-brand-500 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {/* Issues list */}
        <div className="mt-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 py-8 text-xs text-slate-500">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              No issues in this category.
            </div>
          ) : (
            filtered.map((issue) => {
              const isResolved = issue.resolution_status === 'resolved';
              return (
                <article
                  key={issue.id}
                  className={`rounded-xl border p-4 transition ${
                    issue.severity === 'critical'
                      ? 'border-rose-300 bg-rose-50/60'
                      : issue.severity === 'high'
                      ? 'border-rose-200 bg-rose-50/30'
                      : isResolved
                      ? 'border-emerald-200/80 bg-emerald-50/30'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={issue.severity} />
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          isResolved
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {isResolved ? <CheckCircle2 className="h-2.5 w-2.5" /> : <AlertTriangle className="h-2.5 w-2.5" />}
                        {isResolved ? 'Auto-Resolved' : 'Unresolved Warning'}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900">{issue.title}</h3>
                    </div>
                    {issue.filing_ids.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {issue.filing_ids.map((fid) => (
                          <span
                            key={fid}
                            className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700"
                          >
                            {fid}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700 sm:text-sm">{issue.summary}</p>
                  {issue.financial_impact && (
                    <p className="mt-2 rounded-lg border border-slate-200/70 bg-white/80 px-2.5 py-1.5 text-[11px] text-slate-700">
                      <strong className="text-slate-900">Financial Calculation Impact:</strong> {issue.financial_impact}
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    <strong className="text-slate-700">Dashboard Handling:</strong> {issue.action}
                  </p>
                </article>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
