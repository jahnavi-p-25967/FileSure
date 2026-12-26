import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  FileText,
  Loader2,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { BalanceSheetNotice } from './components/BalanceSheetNotice';
import { CompanyHeader } from './components/CompanyHeader';
import { DataQualityPanel } from './components/DataQualityPanel';
import { DirectorsSection } from './components/DirectorsSection';
import { FilingsTable } from './components/FilingsTable';
import { FinancialCharts } from './components/FinancialCharts';
import { KpiStrip } from './components/KpiStrip';
import { Navbar } from './components/Navbar';
import { StorySection } from './components/StorySection';
import { UploadModal } from './components/UploadModal';
import {
  analyzeCustomDataset,
  checkBackendHealth,
  fetchCompanies,
  fetchCompanyAnalysis,
  getSeedCompanyLocal,
  type ApiStatus,
} from './lib/api';
import type { CompanyAnalysis, CompanyListItem, DisplayUnit, RawMcaDataset } from './types/mca';

type NavTab = 'overview' | 'financials' | 'directors' | 'filings' | 'audit';

export default function App() {
  const [unit, setUnit] = useState<DisplayUnit>('lakhs');
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [companies, setCompanies] = useState<CompanyListItem[]>([]);
  const [companyData, setCompanyData] = useState<CompanyAnalysis>(() => getSeedCompanyLocal());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [apiStatus, setApiStatus] = useState<ApiStatus>({
    connected: false,
    aiProvider: 'deterministic_grounded',
    modeLabel: 'Checking API...',
  });

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [health, listRes, seedRes] = await Promise.all([
          checkBackendHealth(),
          fetchCompanies(''),
          fetchCompanyAnalysis('tarangini-packaging-private-limited'),
        ]);
        if (!active) return;
        setApiStatus(health);
        setCompanies(listRes.companies);
        setCompanyData(seedRes.data);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load initial data.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSearch = async (query: string) => {
    const res = await fetchCompanies(query);
    setCompanies(res.companies);
  };

  const handleSelectCompany = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCompanyAnalysis(id);
      setCompanyData(res.data);
      setActiveTab('overview');
    } catch {
      setError('Could not load company profile.');
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyzeCustom = async (dataset: RawMcaDataset) => {
    const res = await analyzeCustomDataset(dataset);
    setCompanyData(res.data);
    setActiveTab('overview');
    // Ensure new company appears in search list right away
    setCompanies((prev) => {
      const item: CompanyListItem = {
        id: res.data.id,
        name: res.data.profile.name,
        cin: res.data.profile.cin,
        industry: res.data.profile.industry,
        is_synthetic: res.data.profile.is_synthetic,
        latest_fy: res.data.summary.latest_fy,
        latest_revenue_lakhs: res.data.summary.latest_revenue_lakhs,
        latest_profit_lakhs: res.data.summary.latest_profit_lakhs,
        data_quality_score: res.data.summary.data_quality_score,
        filings_count: res.data.summary.unique_filings_count,
      };
      return [item, ...prev.filter((c) => c.id !== item.id)];
    });
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'overview', label: 'Company Story', icon: BookOpen },
    { id: 'financials', label: 'Financials', icon: BarChart3 },
    { id: 'directors', label: 'Directors', icon: Users, badge: companyData.directors.length },
    { id: 'filings', label: 'Filings', icon: FileText, badge: companyData.filings.length },
    { id: 'audit', label: 'Data Audit', icon: ShieldAlert, badge: companyData.summary.critical_issues_count },
  ];

  return (
    <div className="min-h-screen bg-[#f4f7fb] pb-20 sm:pb-14">
      <Navbar
        companies={companies}
        activeCompanyId={companyData.id}
        onSelectCompany={handleSelectCompany}
        onSearchChange={handleSearch}
        onOpenUpload={() => setUploadOpen(true)}
        unit={unit}
        onUnitChange={setUnit}
        apiStatus={apiStatus}
      />

      {/* Sticky Section Tabs */}
      <nav aria-label="Dashboard sections" className="sticky top-16 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? 'bg-navy-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-navy-50 hover:text-navy-900'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-accent-200' : 'text-slate-500'}`} />
                {item.label}
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      item.id === 'audit'
                        ? active
                          ? 'bg-rose-500 text-white'
                          : 'bg-rose-100 text-rose-700'
                        : active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6 lg:px-8">
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white py-20 text-slate-500 shadow-card">
            <Loader2 className="h-7 w-7 animate-spin text-brand-500" />
            <p className="text-sm font-medium">Reconciling MCA filings &amp; generating company story...</p>
          </div>
        ) : (
          <>
            <CompanyHeader data={companyData} onJumpToAudit={() => setActiveTab('audit')} />
            <KpiStrip data={companyData} unit={unit} />

            <div className="space-y-6 animate-fade-in">
              {activeTab === 'overview' && (
                <>
                  <StorySection data={companyData} />
                  <FinancialCharts data={companyData} unit={unit} />
                  <BalanceSheetNotice items={companyData.missing_fields} />
                </>
              )}

              {activeTab === 'financials' && (
                <>
                  <FinancialCharts data={companyData} unit={unit} />
                  <BalanceSheetNotice items={companyData.missing_fields} />
                </>
              )}

              {activeTab === 'directors' && <DirectorsSection data={companyData} />}

              {activeTab === 'filings' && <FilingsTable data={companyData} unit={unit} />}

              {activeTab === 'audit' && (
                <>
                  <DataQualityPanel
                    issues={companyData.data_quality_issues}
                    score={companyData.summary.data_quality_score}
                    summary={companyData.summary}
                  />
                  <BalanceSheetNotice items={companyData.missing_fields} />
                </>
              )}
            </div>
          </>
        )}
      </main>

      {/* Subtle footer */}
      <footer className="mx-auto mt-12 max-w-7xl border-t border-slate-200/80 px-4 pt-6 text-center text-xs text-slate-500 sm:px-6 lg:px-8">
        <p className="font-medium text-navy-800">
          FileSure — Company Financial Story Dashboard
        </p>
        <p className="mt-1 text-slate-500">
          Transparent MCA filing intelligence. Actual, Calculated, Inferred &amp; Unavailable figures are always explicitly labeled.
        </p>
      </footer>

      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} onAnalyze={handleAnalyzeCustom} />
    </div>
  );
}
