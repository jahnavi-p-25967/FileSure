import React, { useEffect, useRef, useState } from 'react';
import { Building2, FileUp, Search, ShieldCheck, Wifi, WifiOff, X } from 'lucide-react';
import type { ApiStatus } from '../lib/api';
import type { CompanyListItem, DisplayUnit } from '../types/mca';
import { formatMoneyFromLakhs } from '../lib/format';

interface NavbarProps {
  companies: CompanyListItem[];
  activeCompanyId: string;
  onSelectCompany: (id: string) => void;
  onSearchChange: (q: string) => void;
  onOpenUpload: () => void;
  unit: DisplayUnit;
  onUnitChange: (u: DisplayUnit) => void;
  apiStatus: ApiStatus;
}

export const Navbar: React.FC<NavbarProps> = ({
  companies,
  activeCompanyId,
  onSelectCompany,
  onSearchChange,
  onOpenUpload,
  unit,
  onUnitChange,
  apiStatus,
}) => {
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleInput = (val: string) => {
    setQuery(val);
    onSearchChange(val);
    setDropdownOpen(true);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold tracking-tight text-slate-900">FileSure</span>
              <span className="hidden rounded-md bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-600 sm:inline-block">
                Story
              </span>
            </div>
            <p className="hidden text-[11px] font-medium text-slate-500 sm:block">Company Financial Intelligence</p>
          </div>
        </div>

        {/* Desktop Search */}
        <div ref={wrapRef} className="relative hidden flex-1 max-w-md md:block">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => handleInput(e.target.value)}
              placeholder="Search company name, CIN, or LLPIN..."
              aria-label="Search company name, CIN, or LLPIN"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/80 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/15"
            />
            {query && (
              <button
                type="button"
                onClick={() => handleInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {dropdownOpen && (
            <div className="absolute left-0 right-0 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-elevated">
              <div className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Available Companies ({companies.length})
              </div>
              {companies.length === 0 ? (
                <div className="px-4 py-5 text-center text-sm text-slate-500">
                  No company matched &ldquo;{query}&rdquo;. Try uploading an MCA JSON file to analyze it.
                </div>
              ) : (
                <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                  {companies.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCompany(c.id);
                          setDropdownOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-slate-50 ${
                          c.id === activeCompanyId ? 'bg-brand-50/50' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
                            <span className="truncate text-sm font-semibold text-slate-900">{c.name}</span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 pl-6 text-xs text-slate-500">
                            <span>{c.cin.value ?? 'CIN unavailable'}</span>
                            <span>•</span>
                            <span>{c.filings_count} unique filings</span>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {formatMoneyFromLakhs(c.latest_revenue_lakhs, unit)}
                          </div>
                          <div className="text-[10px] text-slate-500">FY {c.latest_fy ?? '—'}</div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Mobile search icon */}
          <button
            type="button"
            onClick={() => setMobileSearchOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 md:hidden"
            aria-label="Toggle search"
          >
            <Search className="h-4 w-4" />
          </button>

          {/* Unit switcher */}
          <div
            className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-semibold"
            role="group"
            aria-label="Display currency unit"
          >
            <button
              type="button"
              onClick={() => onUnitChange('lakhs')}
              className={`rounded-lg px-2.5 py-1.5 transition ${
                unit === 'lakhs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              ₹ L
            </button>
            <button
              type="button"
              onClick={() => onUnitChange('crores')}
              className={`rounded-lg px-2.5 py-1.5 transition ${
                unit === 'crores' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              ₹ Cr
            </button>
          </div>

          {/* Upload JSON CTA */}
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-500 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-600 sm:px-3.5 sm:text-sm"
          >
            <FileUp className="h-4 w-4" />
            <span className="hidden sm:inline">Upload JSON</span>
          </button>

          {/* API Mode indicator (desktop) */}
          <div
            title={
              apiStatus.connected
                ? `Connected to backend (${apiStatus.modeLabel})`
                : 'Using built-in client-side reconciliation engine (FastAPI offline or static deployment)'
            }
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium xl:inline-flex ${
              apiStatus.connected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            {apiStatus.connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {apiStatus.modeLabel}
          </div>
        </div>
      </div>

      {/* Expandable Mobile Search */}
      {mobileSearchOpen && (
        <div className="border-t border-slate-100 bg-white px-4 py-3 md:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => handleInput(e.target.value)}
              placeholder="Search company name or CIN..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm focus:border-brand-500 focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => handleInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="mt-2 space-y-1">
            {companies.length === 0 ? (
              <p className="py-2 text-center text-xs text-slate-500">No matches found.</p>
            ) : (
              companies.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelectCompany(c.id);
                    setMobileSearchOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left hover:bg-slate-50"
                >
                  <span className="truncate text-sm font-medium text-slate-800">{c.name}</span>
                  <span className="font-mono text-xs text-slate-500">{formatMoneyFromLakhs(c.latest_revenue_lakhs, unit)}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </header>
  );
};
