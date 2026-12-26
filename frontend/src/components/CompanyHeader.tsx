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
      ? 'bg-accent-50 text-accent-700 border-accent-200'
      : summary.health_status === 'Profitable'
      ? 'bg-brand-50 text-brand-700 border-brand-200'
      : 'bg-rose-50 text-rose-700 border-rose-200';

  const scoreTone =
    summary.data_quality_score >= 75
      ? { bar: 'bg-accent-500', text: 'text-accent-700' }
      : summary.data_quality_score >= 45
      ? { bar: 'bg-amber-500', text: 'text-amber-700' }
      : { bar: 'bg-rose-500', text: 'text-rose-700' };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-card">
      {/* Subtle navy-to-teal top accent bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-navy-900 via-brand-500 to-accent-500" />

      <div className="p-5 sm:p-6">
        {/* Synthetic dataset banner when applicable */}
        {profile.is_synthetic && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200/90 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950">
            <FlaskConical className="h-4 w-4 shrink-0 text-amber-600" />
            <span className="font-bold">Synthetic Sample Dataset:</span>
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

            <h1 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">
              {profile.name}
            </h1>

            {/* Structured metadata grid */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-slate-200/80 bg-navy-50/50 px-3.5 py-3 transition hover:border-brand-200">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-brand-500" /> CIN / LLPIN
                  </span>
                  <ProvenanceBadge type={profile.cin.provenance} compact />
                </div>
                <p className={`mt-1.5 text-sm font-semibold ${profile.cin.value ? 'font-mono text-navy-900' : 'text-slate-500'}`}>
                  {profile.cin.value ?? 'Not provided in extract'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-navy-50/50 px-3.5 py-3 transition hover:border-brand-200">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-accent-600" /> Incorporated
                  </span>
                  <ProvenanceBadge type={profile.incorporation_date.provenance} compact />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-navy-900">
                  {formatDisplayDate(profile.incorporation_date.value)}
                  {profile.initial_capital_inr.value !== null && (
                    <span className="ml-1.5 text-xs font-normal text-slate-500">
                      ({formatINR(profile.initial_capital_inr.value)} init.)
                    </span>
                  )}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-navy-50/50 px-3.5 py-3 transition hover:border-brand-200">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Factory className="h-3.5 w-3.5 text-amber-600" /> Industry
                  </span>
                  <ProvenanceBadge
                    type={profile.industry.provenance}
                    label={profile.industry.provenance === 'inferred' ? 'Inferred (name)' : undefined}
                    compact
                    title={profile.industry.evidence}
                  />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-navy-900">{profile.industry.value ?? 'Insufficient evidence'}</p>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-navy-50/50 px-3.5 py-3 transition hover:border-brand-200">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-500" /> Registered Office
                  </span>
                  <ProvenanceBadge type={profile.registered_address.provenance} compact />
                </div>
                <p className={`mt-1.5 text-sm font-semibold ${profile.registered_address.value ? 'text-navy-900' : 'text-slate-500'}`}>
                  {profile.registered_address.value ?? 'Not provided in extract'}
                </p>
              </div>
            </div>

            {profile.industry.provenance === 'inferred' && (
              <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-600">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>{profile.industry.evidence}</span>
              </p>
            )}
          </div>

          {/* Right Quick Audit Gauge */}
          <div className="flex shrink-0 flex-col gap-3 rounded-2xl border border-navy-100 bg-gradient-to-br from-navy-50 via-white to-brand-50/40 p-4 sm:flex-row sm:items-center sm:justify-between lg:w-64 lg:flex-col lg:items-stretch">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-navy-700">Data Quality Score</p>
                <div className="mt-0.5 flex items-baseline gap-1">
                  <span className={`font-mono text-3xl font-bold tracking-tight tabular-nums ${scoreTone.text}`}>
                    {summary.data_quality_score}
                  </span>
                  <span className="text-sm font-semibold text-slate-400">/100</span>
                </div>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-navy-100 bg-white text-brand-600 shadow-sm">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 sm:w-36 lg:w-full">
              <div className={`h-full rounded-full transition-all duration-500 ${scoreTone.bar}`} style={{ width: `${summary.data_quality_score}%` }} />
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 lg:justify-between">
              <span>
                <strong className="text-navy-900">{summary.unique_filings_count}</strong> unique / {summary.raw_filings_count} raw
              </span>
              <span>
                <strong className="text-navy-900">{summary.duplicates_removed}</strong> dup removed
              </span>
            </div>
            <button
              type="button"
              onClick={onJumpToAudit}
              className="hidden rounded-lg border border-navy-100 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-brand-700 transition hover:border-brand-200 hover:bg-brand-50 lg:block"
            >
              View Audit Breakdown →
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
