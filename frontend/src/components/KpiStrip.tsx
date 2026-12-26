import React from 'react';
import { ArrowDownRight, ArrowUpRight, IndianRupee, Percent, TrendingUp, Users, Wallet } from 'lucide-react';
import type { CompanyAnalysis, DisplayUnit } from '../types/mca';
import { formatMoneyFromLakhs, formatPercent } from '../lib/format';
import { ProvenanceBadge } from './ProvenanceBadge';

export const KpiStrip: React.FC<{ data: CompanyAnalysis; unit: DisplayUnit }> = ({ data, unit }) => {
  const { summary } = data;
  const latestMargin = summary.latest_margin_pct;
  const isProfitable = (summary.latest_profit_lakhs ?? 0) >= 0;

  const cards = [
    {
      label: `Revenue (FY ${summary.latest_fy ?? '—'})`,
      value: formatMoneyFromLakhs(summary.latest_revenue_lakhs, unit),
      sub:
        summary.revenue_cagr_pct !== null
          ? `${formatPercent(summary.revenue_cagr_pct)} CAGR from FY ${summary.first_fy}`
          : 'Latest reported top line',
      icon: IndianRupee,
      iconBg: 'bg-brand-50 text-brand-600 ring-1 ring-brand-100',
      topBorder: 'border-t-brand-500',
      provenance: 'actual' as const,
      trend: 'up' as const,
    },
    {
      label: `Implied Expenses (FY ${summary.latest_fy ?? '—'})`,
      value: formatMoneyFromLakhs(summary.latest_implied_expenses_lakhs, unit),
      sub: 'Revenue − Profit (no P&L breakup in file)',
      icon: Wallet,
      iconBg: 'bg-navy-50 text-navy-700 ring-1 ring-navy-100',
      topBorder: 'border-t-navy-700',
      provenance: 'calculated' as const,
      trend: 'neutral' as const,
    },
    {
      label: `Net Profit (FY ${summary.latest_fy ?? '—'})`,
      value: formatMoneyFromLakhs(summary.latest_profit_lakhs, unit),
      sub: `Profitable in ${summary.profitable_years.length} of ${
        summary.profitable_years.length + summary.loss_years.length
      } filed FYs`,
      icon: TrendingUp,
      iconBg: isProfitable
        ? 'bg-accent-50 text-accent-700 ring-1 ring-accent-200'
        : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
      topBorder: isProfitable ? 'border-t-accent-500' : 'border-t-rose-500',
      provenance: 'actual' as const,
      trend: isProfitable ? ('up' as const) : ('down' as const),
    },
    {
      label: 'Profit Margin',
      value: formatPercent(latestMargin),
      sub: latestMargin !== null ? `≈ ₹${Math.round(latestMargin)} kept per ₹100 sales` : 'Unavailable',
      icon: Percent,
      iconBg: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
      topBorder: 'border-t-sky-600',
      provenance: 'calculated' as const,
      trend: (latestMargin ?? 0) >= 0 ? ('up' as const) : ('down' as const),
    },
    {
      label: 'Equity Capital Raised',
      value: formatMoneyFromLakhs(summary.total_equity_raised_lakhs, unit),
      sub: summary.latest_shareholders ? `${summary.latest_shareholders} shareholders (latest AR)` : 'Share allotment + init.',
      icon: Users,
      iconBg: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
      topBorder: 'border-t-amber-500',
      provenance: 'actual' as const,
      trend: 'neutral' as const,
    },
  ];

  return (
    <section aria-label="Key financial metrics" className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.label}
            className={`group flex flex-col justify-between rounded-2xl border border-slate-200/90 border-t-[3px] ${c.topBorder} bg-white p-4 shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-card-hover`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition group-hover:scale-105 ${c.iconBg}`}>
                <Icon className="h-4 w-4" />
              </div>
              <ProvenanceBadge type={c.provenance} compact />
            </div>

            <div className="mt-3.5">
              <p className="text-xs font-semibold text-slate-500">{c.label}</p>
              <p className="mt-1 font-mono text-xl font-bold tracking-tight text-navy-900 tabular-nums sm:text-[22px]">
                {c.value}
              </p>
            </div>

            <div className="mt-2.5 flex items-center gap-1 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
              {c.trend === 'up' && <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-accent-600" />}
              {c.trend === 'down' && <ArrowDownRight className="h-3.5 w-3.5 shrink-0 text-rose-600" />}
              <span className="truncate" title={c.sub}>
                {c.sub}
              </span>
            </div>
          </div>
        );
      })}
    </section>
  );
};
