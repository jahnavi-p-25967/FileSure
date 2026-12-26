import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Coins,
  Eye,
  Landmark,
  LineChart as LineChartIcon,
  ShieldAlert,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CompanyAnalysis, DisplayUnit } from '../types/mca';
import { formatDisplayDate, formatMoneyFromLakhs, formatPercent } from '../lib/format';
import { ProvenanceBadge } from './ProvenanceBadge';

interface Props {
  data: CompanyAnalysis;
  unit: DisplayUnit;
}

export const FinancialCharts: React.FC<Props> = ({ data, unit }) => {
  const [useAdjusted, setUseAdjusted] = useState(false);
  const [chartView, setChartView] = useState<'revProfit' | 'withExpenses'>('revProfit');
  const { financial_years: fys, summary, capital_events: capitalEvents, loan_events: loanEvents } = data;

  const divisor = unit === 'crores' ? 100 : 1;
  const unitSuffix = unit === 'crores' ? 'Cr' : 'L';

  const chartData = useMemo(() => {
    return fys.map((r) => {
      const revL = useAdjusted ? r.revenue_lakhs_adjusted : r.revenue_lakhs_reported;
      const profL = useAdjusted ? r.profit_lakhs_adjusted : r.profit_lakhs_reported;
      const expL = useAdjusted ? r.implied_expenses_lakhs_adjusted : r.implied_expenses_lakhs_reported;
      return {
        fy: r.fy.replace(/^20/, ''),
        fullFy: r.fy,
        revenue: revL !== null ? Number((revL / divisor).toFixed(2)) : null,
        profit: profL !== null ? Number((profL / divisor).toFixed(2)) : null,
        expenses: expL !== null ? Number((expL / divisor).toFixed(2)) : null,
        revenueLakhs: revL,
        profitLakhs: profL,
        expensesLakhs: expL,
        margin: r.profit_margin_pct,
        isMissing: r.is_missing,
        isRevised: r.is_revised,
        isAnomaly: r.suspected_unit_error,
        filingId: r.filing_id,
        rawUnit: r.raw_unit,
        rawRevenue: r.raw_revenue,
      };
    });
  }, [fys, useAdjusted, divisor]);

  const missingShortLabels = summary.missing_years.map((y) => y.replace(/^20/, ''));

  const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: Array<{ payload: (typeof chartData)[0] }>; label?: string }) => {
    if (!active || !payload || !payload.length) return null;
    const row = payload[0].payload;
    if (row.isMissing) {
      return (
        <div className="rounded-xl border border-rose-200 bg-white p-3 text-xs shadow-elevated">
          <p className="font-bold text-slate-900">FY {row.fullFy}</p>
          <p className="mt-1 font-medium text-rose-600">No MCA filings in dataset (Gap)</p>
          <p className="mt-0.5 text-slate-500">Values are intentionally omitted, never guessed.</p>
        </div>
      );
    }
    return (
      <div className="w-60 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-elevated">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
          <span className="font-bold text-slate-900">FY {row.fullFy}</span>
          <span className="font-mono text-[10px] text-slate-500">{row.filingId}</span>
        </div>
        <div className="mt-2 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Revenue</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatMoneyFromLakhs(row.revenueLakhs, unit)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Implied Expenses</span>
            <span className="font-mono font-semibold text-violet-700 tabular-nums">
              {formatMoneyFromLakhs(row.expensesLakhs, unit)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Net Profit</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                (row.profitLakhs ?? 0) < 0 ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              {formatMoneyFromLakhs(row.profitLakhs, unit)}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-1.5">
            <span className="text-slate-600">Profit Margin</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">{formatPercent(row.margin)}</span>
          </div>
        </div>
        {row.isAnomaly && (
          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[10px] text-amber-900">
            {useAdjusted
              ? `Showing inferred Crores scale (raw filed as ${row.rawRevenue} ${row.rawUnit}).`
              : `Warning: Raw unit '${row.rawUnit}' creates a suspected 100× drop. Toggle preview to compare.`}
          </div>
        )}
        {row.isRevised && (
          <div className="mt-2 rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-medium text-blue-700">
            Revised accounts filing used
          </div>
        )}
        {!label && null}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Main Interactive Chart Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <BarChart3 className="h-4 w-4" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">Financial Performance Over Time</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              All values normalized to ₹ {unit === 'crores' ? 'Crores' : 'Lakhs'} from mixed filing units (rupees, lakhs, crores).
              {summary.missing_years.length > 0 && ` Missing gap shown for FY ${summary.missing_years.join(', ')}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Series selector */}
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setChartView('revProfit')}
                className={`rounded-lg px-2.5 py-1.5 transition ${
                  chartView === 'revProfit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Rev &amp; Profit
              </button>
              <button
                type="button"
                onClick={() => setChartView('withExpenses')}
                className={`rounded-lg px-2.5 py-1.5 transition ${
                  chartView === 'withExpenses' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                + Implied Exp.
              </button>
            </div>

            {/* Unit Anomaly Toggle */}
            {summary.has_unit_anomaly && (
              <button
                type="button"
                onClick={() => setUseAdjusted((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  useAdjusted
                    ? 'border-amber-400 bg-amber-50 text-amber-900 shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                {useAdjusted ? 'Showing Inferred Crores Fix' : 'Compare Crores Fix (FY23-24)'}
              </button>
            )}
          </div>
        </div>

        {/* Anomaly Context Banner */}
        {summary.has_unit_anomaly && (
          <div
            className={`mt-4 flex flex-col gap-2 rounded-xl border px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between ${
              useAdjusted
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-rose-200 bg-rose-50/70 text-rose-900'
            }`}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${useAdjusted ? 'text-amber-600' : 'text-rose-600'}`} />
              <div>
                {useAdjusted ? (
                  <span>
                    <strong>Inferred Preview Active:</strong> FY 2023-24 (S1239) is multiplied by 100× (treated as <em>crores</em>{' '}
                    instead of <em>lakhs</em>). Raw reported values remain untouched in the audit table below.
                  </span>
                ) : (
                  <span>
                    <strong>As-Reported View:</strong> Notice the sudden dip in FY 2023-24 (S1239: ₹8.91 L) — likely a unit mislabel
                    (&ldquo;lakhs&rdquo; instead of &ldquo;crores&rdquo;). Click <strong>Compare Crores Fix</strong> to preview both hypotheses.
                  </span>
                )}
              </div>
            </div>
            <ProvenanceBadge type={useAdjusted ? 'inferred' : 'actual'} compact />
          </div>
        )}

        {/* Primary Chart */}
        <div className="mt-5 h-[300px] w-full sm:h-[360px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 12, right: 12, left: -8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="fy"
                tick={{ fill: '#475569', fontSize: 12 }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#475569', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `₹${v}`}
                label={{
                  value: `₹ ${unitSuffix}`,
                  angle: -90,
                  position: 'insideLeft',
                  offset: 16,
                  style: { fill: '#64748b', fontSize: 11 },
                }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} />
              <ReferenceLine y={0} stroke="#94a3b8" strokeWidth={1.2} />
              {missingShortLabels.map((lbl) => (
                <ReferenceArea
                  key={lbl}
                  x1={lbl}
                  x2={lbl}
                  fill="#fee2e2"
                  fillOpacity={0.45}
                  stroke="#fca5a5"
                  strokeDasharray="4 4"
                  label={{ value: 'No Filing', position: 'insideTop', fill: '#be123c', fontSize: 10, fontWeight: 600 }}
                />
              ))}
              <Bar dataKey="revenue" name={`Revenue (₹ ${unitSuffix})`} fill="#0f4c81" radius={[6, 6, 0, 0]} maxBarSize={42}>
                {chartData.map((entry) => (
                  <Cell
                    key={`rev-${entry.fy}`}
                    fill={entry.isAnomaly ? (useAdjusted ? '#d97706' : '#e11d48') : '#0f4c81'}
                    fillOpacity={entry.isAnomaly ? 0.85 : 1}
                  />
                ))}
              </Bar>
              {chartView === 'withExpenses' && (
                <Bar
                  dataKey="expenses"
                  name={`Implied Expenses (₹ ${unitSuffix})`}
                  fill="#8b5cf6"
                  fillOpacity={0.78}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={42}
                />
              )}
              <Line
                type="monotone"
                dataKey="profit"
                name={`Net Profit (₹ ${unitSuffix})`}
                stroke="#059669"
                strokeWidth={2.5}
                connectNulls={false}
                dot={{ r: 4.5, strokeWidth: 2, fill: '#fff', stroke: '#059669' }}
                activeDot={{ r: 6.5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Secondary Grid: Profit Margin Consistency + Capital & Loans */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Margin Trend Chart */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <LineChartIcon className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Net Profit Margin (%)</h3>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Margins are scale-independent — notice how FY 2023-24 ({fys.find((r) => r.fy === '2023-24')?.profit_margin_pct ?? '—'}%)
                lines up smoothly with adjacent years.
              </p>
            </div>
            <ProvenanceBadge type="calculated" compact />
          </div>

          <div className="mt-4 h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 8, left: -14, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="fy" tick={{ fill: '#475569', fontSize: 11 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                <YAxis tick={{ fill: '#475569', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                <ReferenceLine y={0} stroke="#64748b" />
                <Tooltip
                  formatter={(value: number | string) => [`${Number(value).toFixed(1)}%`, 'Net Margin']}
                  labelFormatter={(lbl) => `FY ${lbl}`}
                  contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0', fontSize: 12 }}
                />
                <Bar dataKey="margin" name="Profit Margin (%)" radius={[5, 5, 0, 0]} maxBarSize={38}>
                  {chartData.map((entry) => (
                    <Cell
                      key={`m-${entry.fy}`}
                      fill={entry.margin === null ? 'transparent' : entry.margin < 0 ? '#e11d48' : entry.isAnomaly ? '#d97706' : '#059669'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Capital & Debt Events */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Coins className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Capital Raises &amp; Debt Events</h3>
              <p className="text-xs text-slate-500">Tracked directly from Incorporation, Share Allotment &amp; Charge filings.</p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {capitalEvents.map((ev) => (
              <div key={ev.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{ev.type}</span>
                    <span className="font-mono text-[10px] rounded bg-white px-1.5 py-0.5 text-slate-500 border border-slate-200">
                      {ev.id}
                    </span>
                    <ProvenanceBadge type={ev.provenance} compact />
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{ev.description}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">Filed: {formatDisplayDate(ev.date)}</p>
                </div>
                <div className="shrink-0 text-right font-mono text-sm font-bold text-emerald-700 tabular-nums">
                  {formatMoneyFromLakhs(ev.amount_lakhs, unit)}
                </div>
              </div>
            ))}

            {loanEvents.map((lv) => (
              <div
                key={lv.id}
                className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${
                  lv.anomaly ? 'border-rose-200 bg-rose-50/70' : 'border-slate-100 bg-slate-50/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Landmark className={`h-3.5 w-3.5 ${lv.anomaly ? 'text-rose-600' : 'text-slate-500'}`} />
                    <span className="text-sm font-semibold text-slate-900">{lv.type}</span>
                    <span className="font-mono text-[10px] rounded bg-white px-1.5 py-0.5 text-slate-500 border border-slate-200">
                      {lv.id}
                    </span>
                    {lv.anomaly && <ProvenanceBadge type="anomaly" label="Date conflict" compact />}
                  </div>
                  <p className="mt-1 text-xs text-slate-700">Lender: {lv.lender}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">Filed: {formatDisplayDate(lv.date)}</p>
                  {lv.anomaly && (
                    <p className="mt-1 flex items-start gap-1 text-[11px] font-medium text-rose-700">
                      <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
                      <span>Repayment date precedes registration date — verify CHG-1 / CHG-4 records!</span>
                    </p>
                  )}
                </div>
                <div className="shrink-0 text-right font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {formatMoneyFromLakhs(lv.amount_lakhs, unit)}
                </div>
              </div>
            ))}

            {capitalEvents.length === 0 && loanEvents.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-500">No capital or loan filings found in this extract.</p>
            )}
          </div>
        </section>
      </div>

      {/* Year-by-Year Normalized Financial Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
        <div className="flex flex-col gap-1 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h3 className="text-base font-bold text-slate-900">Year-by-Year Reconciled Financial Table</h3>
            <p className="text-xs text-slate-500">
              Showing raw filed unit alongside normalized ₹ {unit === 'crores' ? 'Crores' : 'Lakhs'}. Implied Expenses = Revenue − Profit.
            </p>
          </div>
          {useAdjusted && <ProvenanceBadge type="inferred" label="Previewing inferred FY23-24 fix" />}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Financial Year</th>
                <th className="px-3 py-3">Source / Raw</th>
                <th className="px-3 py-3 text-right">Revenue</th>
                <th className="px-3 py-3 text-right">Implied Exp. <span className="font-normal lowercase">(calc.)</span></th>
                <th className="px-3 py-3 text-right">Net Profit</th>
                <th className="px-3 py-3 text-right">Margin</th>
                <th className="px-3 py-3 text-right">YoY Rev</th>
                <th className="px-5 py-3">Status Flags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fys.map((r) => {
                const rev = useAdjusted ? r.revenue_lakhs_adjusted : r.revenue_lakhs_reported;
                const prof = useAdjusted ? r.profit_lakhs_adjusted : r.profit_lakhs_reported;
                const exp = useAdjusted ? r.implied_expenses_lakhs_adjusted : r.implied_expenses_lakhs_reported;
                const yoy = useAdjusted ? r.yoy_revenue_pct_adjusted : r.yoy_revenue_pct_reported;

                return (
                  <tr
                    key={r.fy}
                    className={`transition hover:bg-slate-50/80 ${
                      r.is_missing ? 'bg-rose-50/40' : r.suspected_unit_error ? 'bg-amber-50/40' : ''
                    }`}
                  >
                    <td className="px-5 py-3 font-semibold text-slate-900">FY {r.fy}</td>
                    <td className="px-3 py-3 text-xs text-slate-500">
                      {r.is_missing ? (
                        <span className="italic text-rose-600">Missing filing</span>
                      ) : (
                        <>
                          <span className="font-mono font-medium text-slate-700">{r.filing_id}</span>
                          <span className="ml-1.5 text-slate-400">
                            ({r.raw_revenue} {r.raw_unit})
                          </span>
                        </>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatMoneyFromLakhs(rev, unit)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-sm text-violet-700 tabular-nums">
                      {formatMoneyFromLakhs(exp, unit)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono text-sm font-semibold tabular-nums ${
                        (prof ?? 0) < 0 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatMoneyFromLakhs(prof, unit)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {formatPercent(r.profit_margin_pct)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono text-xs font-medium tabular-nums ${
                        yoy === null ? 'text-slate-400' : yoy >= 0 ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                      title={r.comparison_note ?? undefined}
                    >
                      {yoy !== null ? formatPercent(yoy, true) : r.comparison_note ? 'Gap*' : '—'}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap gap-1">
                        {r.is_missing && <ProvenanceBadge type="anomaly" label="Missing FY" compact />}
                        {r.is_revised && <ProvenanceBadge type="revised" compact />}
                        {r.suspected_unit_error && (
                          <ProvenanceBadge
                            type={useAdjusted ? 'inferred' : 'anomaly'}
                            label={useAdjusted ? 'Adjusted ×100' : 'Unit suspect'}
                            compact
                          />
                        )}
                        {r.is_late && <ProvenanceBadge type="estimated" label="Late window" compact />}
                        {!r.is_missing && !r.is_revised && !r.suspected_unit_error && !r.is_late && (
                          <ProvenanceBadge type="actual" compact />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
