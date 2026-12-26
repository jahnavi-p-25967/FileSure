import React from 'react';
import { AlertTriangle, Calculator, CheckCircle2, HelpCircle, Info, Sparkles, RefreshCw } from 'lucide-react';
import type { Provenance, Severity } from '../types/mca';

const PROVENANCE_CONFIG: Record<
  Provenance,
  { label: string; className: string; icon: React.ComponentType<{ className?: string }> }
> = {
  actual: {
    label: 'Actual',
    className: 'bg-accent-50 text-accent-700 border-accent-200',
    icon: CheckCircle2,
  },
  calculated: {
    label: 'Calculated',
    className: 'bg-brand-50 text-brand-700 border-brand-200',
    icon: Calculator,
  },
  inferred: {
    label: 'Inferred',
    className: 'bg-amber-50 text-amber-800 border-amber-200/90',
    icon: Sparkles,
  },
  estimated: {
    label: 'Estimated',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
    icon: Info,
  },
  revised: {
    label: 'Revised',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: RefreshCw,
  },
  anomaly: {
    label: 'Anomaly',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: AlertTriangle,
  },
  unavailable: {
    label: 'Not in extract',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
    icon: HelpCircle,
  },
};

export const ProvenanceBadge: React.FC<{
  type: Provenance;
  label?: string;
  compact?: boolean;
  title?: string;
}> = ({ type, label, compact = false, title }) => {
  const cfg = PROVENANCE_CONFIG[type] ?? PROVENANCE_CONFIG.actual;
  const Icon = cfg.icon;
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap transition-colors ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
      } ${cfg.className}`}
    >
      <Icon className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'} />
      {label ?? cfg.label}
    </span>
  );
};

const SEVERITY_CONFIG: Record<Severity, { label: string; className: string }> = {
  critical: { label: 'Critical', className: 'bg-rose-600 text-white border-rose-600 shadow-sm' },
  high: { label: 'High', className: 'bg-rose-50 text-rose-800 border-rose-200' },
  medium: { label: 'Medium', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  low: { label: 'Low', className: 'bg-brand-50 text-brand-700 border-brand-200' },
  info: { label: 'Info', className: 'bg-navy-50 text-navy-700 border-navy-100' },
};

export const SeverityBadge: React.FC<{ severity: Severity }> = ({ severity }) => {
  const cfg = SEVERITY_CONFIG[severity] ?? SEVERITY_CONFIG.info;
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
};
