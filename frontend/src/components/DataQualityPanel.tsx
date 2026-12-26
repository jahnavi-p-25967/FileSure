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
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-200">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-navy-900">Forensic Data Quality &amp; Anomaly Audit</h2>
              <p className="text-xs text-slate-600">
                Clear separation between automatically resolved normalization steps and unresolved warnings requiring source-PDF checks.
              </p>
            </div>
          </div>
          <div className="shrink-0 rounded-xl border border-navy-100 bg-navy-50 px-4 py-2.5 text-left sm:text-right">
            <p className="text-[10px] font-bold uppercase tracking-wider text-navy-700">Reliability Score</p>
            <p className="font-mono text-2xl font-bold text-navy-900 tabular-nums">{score}/100</p>
          </div>
        </div>

        {/* Detected / Resolved / Unresolved counters */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-navy-100 border-l-4 border-l-navy-800 bg-navy-50/50 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-navy-700">Total Detected</p>
            <p className="mt-1 font-mono text-2xl font-bold text-navy-900 tabular-nums">{issues.length}</p>
            <p className="text-[11px] text-slate-600">Checks flagged across raw JSON</p>
          </div>
          <div className="rounded-xl border border-accent-200 border-l-4 border-l-accent-500 bg-accent-50/60 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-accent-700">Automatically Resolved</p>
            <p className="mt-1 font-mono text-2xl font-bold text-accent-700 tabular-nums">{resolvedCount}</p>
            <p className="text-[11px] text-accent-700/80">Deduplicated, normalized, revised applied</p>
          </div>
          <div className="rounded-xl border border-rose-200 border-l-4 border-l-rose-500 bg-rose-50/60 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-800">Unresolved Warnings</p>
            <p className="mt-1 font-mono text-2xl font-bold text-rose-700 tabular-nums">{unresolvedCount}</p>
            <p className="text-[11px] text-rose-800/80">Require source MCA PDF/XBRL review</p>
          </div>
        </div>

        {/* Transparent Score Calculation Formula */}
        <div className="mt-5 rounded-xl border border-navy-100 bg-navy-50/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-navy-800">
              <Info className="h-3.5 w-3.5 text-brand-600" />
              How the Data Quality Score Is Calculated
            </div>
            <span className="rounded-md border border-navy-100 bg-white px-2 py-0.5 font-mono text-xs font-bold text-navy-900">
              max(15, {scoreBase} − {totalDeduction}) = {score}/100
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600">
            Starts at <strong>100</strong>. Deductions: Critical (−22), High (−14), Medium (−8), Low (−4), Info (0), Missing CIN (−6), Missing Address (−4). Floored at <strong>15</strong> so unreliable extracts are never hidden.
          </p>

          {breakdown.length > 0 && (
            <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200/80 bg-white">
              <table className="w-full min-w-[460px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-navy-50/70 text-[10px] font-bold uppercase tracking-wider text-navy-800">
                  <tr>
                    <th className="py-2 pl-3 pr-3">Deduction Reason</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 pl-3 pr-3 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {breakdown.map((b, idx) => (
                    <tr key={idx} className="transition hover:bg-navy-50/30">
                      <td className="py-2 pl-3 pr-3 text-slate-700">{b.label}</td>
                      <td className="py-2 px-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            b.resolution_status === 'resolved'
                              ? 'border-accent-200 bg-accent-50 text-accent-700'
                              : 'border-rose-200 bg-rose-50 text-rose-700'
                          }`}
                        >
                          {b.resolution_status === 'resolved' ? 'Resolved' : 'Unresolved'}
                        </span>
                      </td>
                      <td className="py-2 pl-3 pr-3 text-right font-mono font-bold text-rose-700 tabular-nums">{b.points}</td>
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
                  ? 'border-navy-900 bg-navy-900 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-navy-200 hover:bg-navy-50 hover:text-navy-900'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {/* Issues list */}
        <div className="mt-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 py-8 text-xs text-slate-500">
              <CheckCircle2 className="h-4 w-4 text-accent-600" />
              No issues in this category.
            </div>
          ) : (
            filtered.map((issue) => {
              const isResolved = issue.resolution_status === 'resolved';
              return (
                <article
                  key={issue.id}
                  className={`rounded-xl border p-4 transition hover:shadow-card ${
                    issue.severity === 'critical'
                      ? 'border-rose-300 bg-rose-50/55'
                      : issue.severity === 'high'
                      ? 'border-rose-200 bg-rose-50/30'
                      : isResolved
                      ? 'border-accent-200 bg-accent-50/35'
                      : 'border-slate-200 bg-navy-50/30'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={issue.severity} />
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          isResolved
                            ? 'border-accent-200 bg-accent-50 text-accent-700'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {isResolved ? <CheckCircle2 className="h-2.5 w-2.5" /> : <AlertTriangle className="h-2.5 w-2.5" />}
                        {isResolved ? 'Auto-Resolved' : 'Unresolved Warning'}
                      </span>
                      <h3 className="text-sm font-bold text-navy-900">{issue.title}</h3>
                    </div>
                    {issue.filing_ids.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {issue.filing_ids.map((fid) => (
                          <span
                            key={fid}
                            className="rounded border border-navy-100 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-navy-800"
                          >
                            {fid}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700 sm:text-sm">{issue.summary}</p>
                  {issue.financial_impact && (
                    <p className="mt-2.5 rounded-lg border border-slate-200/80 bg-white/90 px-3 py-2 text-[11px] text-slate-700">
                      <strong className="text-navy-900">Financial Calculation Impact:</strong> {issue.financial_impact}
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    <strong className="text-navy-800">Dashboard Handling:</strong> {issue.action}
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
