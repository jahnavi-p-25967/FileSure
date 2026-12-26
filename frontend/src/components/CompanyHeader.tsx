import React from 'react';
import { AlertCircle, Building2, Calendar, Factory, FileSpreadsheet, FlaskConical, MapPin, ShieldAlert } from 'lucide-react';
import type { CompanyAnalysis } from '../types/mca';
import { formatDisplayDate, formatINR } from '../lib/format';
import { ProvenanceBadge } from './ProvenanceBadge';

export const CompanyHeader: React.FC<{ data: CompanyAnalysis; onJumpToAudit: () => void }> = ({ data, onJumpToAudit }) => {
  const { profile, summary } = data;
  const criticalCount = summary.critical_issues_count;

  const healthColor =
    summary.health_status.startsWith('Strong Growth')
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : summary.health_status === 'Profitable'
      ? 'bg-sky-50 text-sky-800 border-sky-200'
      : 'bg-rose-50 text-rose-800 border-rose-200';

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
      {/* Synthetic dataset banner when applicable */}
      {profile.is_synthetic && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs text-amber-900">
          <FlaskConical className="h-4 w-4 shrink-0 text-amber-600" />
          <span className="font-semibold">Synthetic Sample Dataset:</span>
          <span>{profile.dataset_note ?? 'Figures in this sample file are fictional for demonstration.'}</span>
        </div>
      )}

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        {/* Left Identity */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${healthColor}`}>
              {summary.health_status}
            </span>
            {criticalCount > 0 && (
              <button
                type="button"
                onClick={onJumpToAudit}
                className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                {criticalCount} critical/high data issue{criticalCount > 1 ? 's' : ''}
              </button>
            )}
          </div>

          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{profile.name}</h1>

          {/* Structured metadata grid */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5" /> CIN / LLPIN
                </span>
                <ProvenanceBadge type={profile.cin.provenance} compact />
              </div>
              <p className={`mt-1 text-sm font-semibold ${profile.cin.value ? 'font-mono text-slate-900' : 'text-slate-500'}`}>
                {profile.cin.value ?? 'Not provided in extract'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" /> Incorporated
                </span>
                <ProvenanceBadge type={profile.incorporation_date.provenance} compact />
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {formatDisplayDate(profile.incorporation_date.value)}
                {profile.initial_capital_inr.value !== null && (
                  <span className="ml-1.5 text-xs font-normal text-slate-500">
                    ({formatINR(profile.initial_capital_inr.value)} init.)
                  </span>
                )}
              </p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Factory className="h-3.5 w-3.5" /> Industry
                </span>
                <ProvenanceBadge
                  type={profile.industry.provenance}
                  label={profile.industry.provenance === 'inferred' ? 'Inferred (name)' : undefined}
                  compact
                  title={profile.industry.evidence}
                />
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-900">{profile.industry.value ?? 'Insufficient evidence'}</p>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> Registered Office
                </span>
                <ProvenanceBadge type={profile.registered_address.provenance} compact />
              </div>
              <p className={`mt-1 text-sm font-semibold ${profile.registered_address.value ? 'text-slate-900' : 'text-slate-500'}`}>
                {profile.registered_address.value ?? 'Not provided in extract'}
              </p>
            </div>
          </div>

          {profile.industry.provenance === 'inferred' && (
            <p className="mt-2.5 flex items-start gap-1.5 text-xs text-slate-500">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>{profile.industry.evidence}</span>
            </p>
          )}
        </div>

        {/* Right Quick Audit Gauge */}
        <div className="flex shrink-0 flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 sm:flex-row sm:items-center sm:justify-between lg:w-64 lg:flex-col lg:items-stretch">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Filing Data Quality</p>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span className="font-mono text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {summary.data_quality_score}
                </span>
                <span className="text-sm font-medium text-slate-400">/100</span>
              </div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white border border-slate-200 text-brand-500 shadow-sm">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 sm:w-36 lg:w-full">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                summary.data_quality_score >= 75
                  ? 'bg-emerald-500'
                  : summary.data_quality_score >= 45
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${summary.data_quality_score}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 lg:justify-between">
            <span>
              <strong className="text-slate-900">{summary.unique_filings_count}</strong> unique / {summary.raw_filings_count} raw
            </span>
            <span>
              <strong className="text-slate-900">{summary.duplicates_removed}</strong> dup removed
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
