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
    <header className="sticky top-0 z-40 border-b border-navy-800/40 bg-navy-900 text-white shadow-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-sm ring-1 ring-white/15">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-base font-bold tracking-tight text-white">FileSure</span>
              <span className="hidden rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-200 ring-1 ring-white/15 sm:inline-block">
                Intel
              </span>
            </div>
            <p className="hidden text-[11px] font-medium text-slate-300 sm:block">Company Financial Story</p>
          </div>
        </div>

        {/* Desktop Search */}
        <div ref={wrapRef} className="relative hidden flex-1 max-w-md md:block">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
            <input
              type="text"
              value={query}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => handleInput(e.target.value)}
              placeholder="Search company name, CIN, or LLPIN..."
              aria-label="Search company name, CIN, or LLPIN"
              className="h-10 w-full rounded-xl border border-white/15 bg-navy-800/90 pl-10 pr-8 text-sm text-white placeholder:text-slate-400 transition focus:border-accent-500 focus:bg-navy-800 focus:outline-none focus:ring-2 focus:ring-accent-500/30"
            />
            {query && (
              <button
                type="button"
                onClick={() => handleInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {dropdownOpen && (
            <div className="absolute left-0 right-0 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white text-navy-900 shadow-elevated">
              <div className="border-b border-slate-100 bg-navy-50 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-navy-700">
                Available Companies ({companies.length})
              </div>
              {companies.length === 0 ? (
                <div className="px-4 py-5 text-center text-sm text-slate-500">
                  No company matched &ldquo;{query}&rdquo;. Upload an MCA JSON file to analyze it.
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
                        className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-navy-50/70 ${
                          c.id === activeCompanyId ? 'bg-brand-50/70' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Building2 className="h-4 w-4 shrink-0 text-brand-500" />
                            <span className="truncate text-sm font-semibold text-navy-900">{c.name}</span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 pl-6 text-xs text-slate-500">
                            <span>{c.cin.value ?? 'CIN unavailable'}</span>
                            <span>•</span>
                            <span>{c.filings_count} unique filings</span>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-xs font-bold text-navy-900 tabular-nums">
                            {formatMoneyFromLakhs(c.latest_revenue_lakhs, unit)}
                          </div>
                          <div className="text-[10px] font-medium text-slate-500">FY {c.latest_fy ?? '—'}</div>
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
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-navy-800 text-slate-200 transition hover:bg-navy-700 hover:text-white md:hidden"
            aria-label="Toggle search"
          >
            <Search className="h-4 w-4" />
          </button>

          {/* Unit switcher */}
          <div
            className="inline-flex rounded-xl border border-white/15 bg-navy-800/90 p-0.5 text-xs font-semibold"
            role="group"
            aria-label="Display currency unit"
          >
            <button
              type="button"
              onClick={() => onUnitChange('lakhs')}
              className={`rounded-lg px-2.5 py-1.5 transition ${
                unit === 'lakhs' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              ₹ L
            </button>
            <button
              type="button"
              onClick={() => onUnitChange('crores')}
              className={`rounded-lg px-2.5 py-1.5 transition ${
                unit === 'crores' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              ₹ Cr
            </button>
          </div>

          {/* Upload JSON CTA */}
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-500 px-3 text-xs font-semibold text-white shadow-sm ring-1 ring-white/15 transition hover:bg-blue-600 sm:px-3.5 sm:text-sm"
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
                ? 'border-accent-500/40 bg-accent-500/15 text-accent-200'
                : 'border-white/15 bg-white/10 text-slate-200'
            }`}
          >
            {apiStatus.connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {apiStatus.modeLabel}
          </div>
        </div>
      </div>

      {/* Expandable Mobile Search */}
      {mobileSearchOpen && (
        <div className="border-t border-navy-800 bg-navy-800/95 px-4 py-3 md:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
            <input
              type="text"
              value={query}
              onChange={(e) => handleInput(e.target.value)}
              placeholder="Search company name or CIN..."
              className="h-10 w-full rounded-xl border border-white/15 bg-navy-900 pl-9 pr-8 text-sm text-white placeholder:text-slate-400 focus:border-accent-500 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => handleInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="mt-2 space-y-1">
            {companies.length === 0 ? (
              <p className="py-2 text-center text-xs text-slate-300">No matches found.</p>
            ) : (
              companies.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelectCompany(c.id);
                    setMobileSearchOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-white transition hover:bg-navy-700"
                >
                  <span className="truncate text-sm font-medium">{c.name}</span>
                  <span className="font-mono text-xs text-accent-200">{formatMoneyFromLakhs(c.latest_revenue_lakhs, unit)}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </header>
  );
};
