import React from 'react';
import { CalendarCheck2, CalendarX2, Info, UserCheck, UserMinus, Users } from 'lucide-react';
import type { CompanyAnalysis } from '../types/mca';
import { formatDisplayDate } from '../lib/format';
import { ProvenanceBadge } from './ProvenanceBadge';

export const DirectorsSection: React.FC<{ data: CompanyAnalysis }> = ({ data }) => {
  const { directors, summary } = data;
  const current = directors.filter((d) => d.status === 'current');
  const former = directors.filter((d) => d.status === 'former');
  const maxTenure = Math.max(...directors.map((d) => d.tenure_days ?? 0), 1);

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-navy-900">Directors &amp; Management</h2>
              <p className="text-xs text-slate-600">
                Extracted strictly from Incorporation and Director Join/Exit filings — never inventing DINs, titles, or unverified current status.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full border border-accent-200 bg-accent-50 px-2.5 py-1 text-accent-700">
              <UserCheck className="h-3.5 w-3.5" /> {summary.current_directors_count} Current
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-navy-100 bg-navy-50 px-2.5 py-1 text-navy-700">
              <UserMinus className="h-3.5 w-3.5" /> {summary.former_directors_count} Former
            </span>
          </div>
        </div>

        {/* Missing metadata disclaimer */}
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Transparency note:</strong> Director DINs and formal designations (MD/WTD/Independent) are not included in this JSON extract.
            &ldquo;Current&rdquo; status is inferred from the absence of a cessation filing through {formatDisplayDate(data.profile.latest_filing_date)}.
          </span>
        </div>

        {/* Current Directors */}
        <div className="mt-5">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Current Board (No Cessation Recorded)</h3>
          {current.length === 0 ? (
            <p className="text-xs text-slate-500">No current directors found in filings.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {current.map((d) => {
                const barPct = d.tenure_days ? Math.max(8, Math.round((d.tenure_days / maxTenure) * 100)) : 0;
                return (
                  <div key={d.name} className="rounded-xl border border-accent-200 bg-accent-50/30 p-4 transition hover:shadow-card">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-navy-900 to-brand-500 text-xs font-bold text-white shadow-sm">
                            {d.name
                              .split(' ')
                              .map((p) => p[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()}
                          </div>
                          <div>
                            <h4 className="text-base font-bold text-slate-900">{d.name}</h4>
                            <p className="text-xs text-slate-500">
                              Designation: <span className="italic">{d.designation ?? 'Not in extract'}</span> • DIN:{' '}
                              <span className="italic">{d.din ?? 'Not in extract'}</span>
                            </p>
                          </div>
                        </div>
                      </div>
                      <ProvenanceBadge type="inferred" label="Active (inferred)" compact />
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg bg-white p-2.5 border border-slate-100">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          <CalendarCheck2 className="h-3 w-3 text-emerald-600" /> Appointed
                        </span>
                        <p className="mt-0.5 font-semibold text-slate-900">{formatDisplayDate(d.appointment_date)}</p>
                        <p className="text-[10px] text-slate-500">{d.appointment_source ?? '—'}</p>
                      </div>
                      <div className="rounded-lg bg-white p-2.5 border border-slate-100">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          <CalendarX2 className="h-3 w-3 text-slate-400" /> Cessation
                        </span>
                        <p className="mt-0.5 font-semibold text-slate-600">None recorded</p>
                        <p className="text-[10px] text-slate-400">As of {formatDisplayDate(data.profile.latest_filing_date)}</p>
                      </div>
                    </div>

                    {d.tenure_years_approx !== null && (
                      <div className="mt-3">
                        <div className="flex justify-between text-[11px] text-slate-600">
                          <span>Observed Tenure (calculated)</span>
                          <span className="font-mono font-semibold text-slate-900">~{d.tenure_years_approx} yrs</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-accent-100">
                          <div className="h-full rounded-full bg-accent-500" style={{ width: `${barPct}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Former Directors */}
        {former.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Former Directors (Historical — Not Current)</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {former.map((d) => {
                const barPct = d.tenure_days ? Math.max(8, Math.round((d.tenure_days / maxTenure) * 100)) : 0;
                return (
                  <div key={d.name} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-400 text-xs font-bold text-white">
                          {d.name
                            .split(' ')
                            .map((p) => p[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-slate-800">{d.name}</h4>
                          <p className="text-xs text-slate-500">
                            Designation: <span className="italic">{d.designation ?? 'Not in extract'}</span> • DIN:{' '}
                            <span className="italic">{d.din ?? 'Not in extract'}</span>
                          </p>
                        </div>
                      </div>
                      <ProvenanceBadge type="actual" label="Former" compact />
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg bg-white p-2.5 border border-slate-100">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Appointed</span>
                        <p className="mt-0.5 font-semibold text-slate-900">{formatDisplayDate(d.appointment_date)}</p>
                        <p className="text-[10px] text-slate-500">{d.appointment_source ?? '—'}</p>
                      </div>
                      <div className="rounded-lg bg-white p-2.5 border border-slate-100">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-rose-500">Ceased</span>
                        <p className="mt-0.5 font-semibold text-rose-700">{formatDisplayDate(d.cessation_date)}</p>
                        <p className="text-[10px] text-slate-500">{d.cessation_source ?? '—'}</p>
                      </div>
                    </div>

                    {d.tenure_years_approx !== null && (
                      <div className="mt-3">
                        <div className="flex justify-between text-[11px] text-slate-600">
                          <span>Exact Tenure (calculated)</span>
                          <span className="font-mono font-semibold text-slate-800">~{d.tenure_years_approx} yrs</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div className="h-full rounded-full bg-slate-500" style={{ width: `${barPct}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
