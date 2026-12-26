import React, { useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import type { DataQualityIssue, Severity } from '../types/mca';
import { SeverityBadge } from './ProvenanceBadge';

export const DataQualityPanel: React.FC<{ issues: DataQualityIssue[]; score: number }> = ({ issues, score }) => {
  const [filter, setFilter] = useState<'all' | Severity>('all');
  const filtered = filter === 'all' ? issues : issues.filter((i) => i.severity === filter);

  const countBy = (s: Severity) => issues.filter((i) => i.severity === s).length;

  return (
    <section id="data-audit" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Forensic Data Quality &amp; Anomaly Audit</h2>
            <p className="text-xs text-slate-500">
              Every filing is checked for duplicates, mixed date formats, unit inconsistencies, revisions, missing FY gaps, and impossible timelines.
            </p>
          </div>
        </div>
        <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-right">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Reliability Score</p>
          <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">{score}/100</p>
        </div>
      </div>

      {/* Filter pills */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {(
          [
            { id: 'all', label: `All (${issues.length})` },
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
          filtered.map((issue) => (
            <article
              key={issue.id}
              className={`rounded-xl border p-4 transition ${
                issue.severity === 'critical'
                  ? 'border-rose-300 bg-rose-50/60'
                  : issue.severity === 'high'
                  ? 'border-rose-200 bg-rose-50/30'
                  : issue.severity === 'medium'
                  ? 'border-amber-200 bg-amber-50/40'
                  : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge severity={issue.severity} />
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
              <p className="mt-2 text-[11px] text-slate-500">
                <strong className="text-slate-700">Dashboard Handling:</strong> {issue.action}
              </p>
            </article>
          ))
        )}
      </div>
    </section>
  );
};
