export type Provenance = 'actual' | 'calculated' | 'inferred' | 'estimated' | 'unavailable' | 'revised' | 'anomaly';

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export interface FieldWithProvenance<T = string | null> {
  value: T;
  provenance: Provenance;
  filing_id?: string | null;
}

export interface IndustryInfo {
  value: string | null;
  sector: string | null;
  provenance: Provenance;
  confidence: 'high' | 'medium' | 'low' | 'none';
  evidence: string;
}

export interface CompanyProfile {
  name: string;
  is_synthetic: boolean;
  dataset_note: string | null;
  cin: FieldWithProvenance<string | null>;
  registered_address: FieldWithProvenance<string | null>;
  incorporation_date: FieldWithProvenance<string | null>;
  initial_capital_inr: FieldWithProvenance<number | null>;
  industry: IndustryInfo;
  business_description: FieldWithProvenance<string | null>;
  latest_filing_date: string | null;
}

export interface CompanySummary {
  latest_fy: string | null;
  first_fy: string | null;
  latest_revenue_lakhs: number | null;
  latest_profit_lakhs: number | null;
  latest_implied_expenses_lakhs: number | null;
  latest_margin_pct: number | null;
  revenue_cagr_pct: number | null;
  total_equity_raised_lakhs: number | null;
  latest_shareholders: number | null;
  raw_filings_count: number;
  unique_filings_count: number;
  duplicates_removed: number;
  missing_years: string[];
  loss_years: string[];
  profitable_years: string[];
  current_directors_count: number;
  former_directors_count: number;
  data_quality_score: number;
  score_base?: number;
  score_deduction_total?: number;
  score_breakdown?: ScoreBreakdownItem[];
  resolved_issues_count?: number;
  unresolved_issues_count?: number;
  critical_issues_count: number;
  has_unit_anomaly: boolean;
  health_status: string;
}

export interface FinancialYearRecord {
  fy: string;
  is_missing: boolean;
  filing_id: string | null;
  filed_date: string | null;
  raw_unit: string | null;
  raw_revenue: number | null;
  raw_profit: number | null;
  is_revised: boolean;
  is_late: boolean;
  late_note: string | null;
  suspected_unit_error: boolean;
  anomaly_note: string | null;
  revenue_lakhs_reported: number | null;
  profit_lakhs_reported: number | null;
  implied_expenses_lakhs_reported: number | null;
  revenue_lakhs_adjusted: number | null;
  profit_lakhs_adjusted: number | null;
  implied_expenses_lakhs_adjusted: number | null;
  profit_margin_pct: number | null;
  yoy_revenue_pct_reported: number | null;
  yoy_revenue_pct_adjusted: number | null;
  yoy_profit_pct_adjusted: number | null;
  comparison_note: string | null;
  shareholders: number | null;
  annual_return_id: string | null;
  annual_return_filed: string | null;
  data_labels: {
    revenue: Provenance;
    profit: Provenance;
    implied_expenses: Provenance;
    adjusted_values: Provenance;
  };
}

export interface DirectorRecord {
  name: string;
  status: 'current' | 'former';
  designation: string | null;
  din: string | null;
  appointment_date: string | null;
  appointment_source: string | null;
  cessation_date: string | null;
  cessation_source: string | null;
  provenance: Provenance;
  notes: string;
  tenure_days: number | null;
  tenure_years_approx: number | null;
  tenure_basis: string;
}

export interface CapitalEvent {
  id: string;
  date: string | null;
  type: string;
  amount_inr: number;
  amount_lakhs: number | null;
  shares: number | null;
  implied_price_per_share: number | null;
  provenance: Provenance;
  description: string;
}

export interface LoanEvent {
  id: string;
  date: string | null;
  type: string;
  lender: string;
  amount_inr: number;
  amount_lakhs: number | null;
  anomaly: boolean;
  anomaly_note: string | null;
}

export interface NormalizedFiling {
  row_index: number;
  id: string;
  form: string;
  category: string;
  filed_raw: string | null;
  filed_iso: string | null;
  date_format_normalized: boolean;
  financial_year: string | null;
  unit_raw: string | null;
  revenue_raw: number | null;
  profit_raw: number | null;
  revenue_lakhs: number | null;
  profit_lakhs: number | null;
  note: string | null;
  status: 'active' | 'duplicate' | 'superseded';
  flags: string[];
  provenance: Provenance;
  raw: Record<string, unknown>;
}

export interface ScoreBreakdownItem {
  label: string;
  severity: Severity;
  resolution_status?: 'resolved' | 'unresolved' | 'informational';
  points: number;
}

export interface DataQualityIssue {
  id: string;
  severity: Severity;
  type: string;
  title: string;
  summary: string;
  filing_ids: string[];
  action: string;
  resolution_status?: 'resolved' | 'unresolved' | 'informational';
  financial_impact?: string;
}

export interface MissingFieldItem {
  field: string;
  status: Provenance;
  reason: string;
}

export interface StoryChapter {
  period: string;
  title: string;
  tag: Provenance;
  text: string;
}

export interface StoryTakeaway {
  type: 'positive' | 'warning' | 'risk' | 'info';
  label: string;
  detail: string;
}

export interface OneMinuteBullet {
  label: string;
  text: string;
}

export interface CompanyStory {
  mode: string;
  disclaimer: string;
  headline: string;
  overview: string[];
  one_minute_story?: OneMinuteBullet[];
  chapters: StoryChapter[];
  key_takeaways: StoryTakeaway[];
  risk_summary: string;
  investor_plain_english: string;
  note?: string;
}

export interface CompanyAnalysis {
  id: string;
  profile: CompanyProfile;
  summary: CompanySummary;
  financial_years: FinancialYearRecord[];
  directors: DirectorRecord[];
  capital_events: CapitalEvent[];
  loan_events: LoanEvent[];
  filings: NormalizedFiling[];
  data_quality_issues: DataQualityIssue[];
  missing_fields: MissingFieldItem[];
  story: CompanyStory;
}

export interface CompanyListItem {
  id: string;
  name: string;
  cin: FieldWithProvenance<string | null>;
  industry: IndustryInfo;
  is_synthetic: boolean;
  latest_fy: string | null;
  latest_revenue_lakhs: number | null;
  latest_profit_lakhs: number | null;
  data_quality_score: number;
  filings_count: number;
}

export interface RawMcaDataset {
  company?: string;
  note?: string;
  cin?: string;
  llpin?: string;
  registered_address?: string;
  business_description?: string;
  filings: Array<Record<string, unknown>>;
}

export type DisplayUnit = 'lakhs' | 'crores';
