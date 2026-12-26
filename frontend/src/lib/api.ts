import taranginiRaw from '../data/tarangini.json';
import type { CompanyAnalysis, CompanyListItem, RawMcaDataset } from '../types/mca';
import { analyzeMcaDatasetLocal, answerQuestionLocal } from './mcaEngine';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || '';

export interface ApiStatus {
  connected: boolean;
  aiProvider: string;
  modeLabel: string;
}

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 4000): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

export async function checkBackendHealth(): Promise<ApiStatus> {
  try {
    const resp = await fetchWithTimeout(`${API_BASE}/api/health`, {}, 2500);
    if (!resp.ok) throw new Error('Bad status');
    const json = await resp.json();
    return {
      connected: true,
      aiProvider: json.ai_provider || 'deterministic_grounded',
      modeLabel: json.ai_provider === 'gemini' ? 'Live API + Gemini AI' : 'Live FastAPI Engine',
    };
  } catch {
    return {
      connected: false,
      aiProvider: 'deterministic_grounded',
      modeLabel: 'Standalone Mode',
    };
  }
}

export function getSeedCompanyLocal(): CompanyAnalysis {
  return analyzeMcaDatasetLocal(taranginiRaw as RawMcaDataset);
}

export async function fetchCompanies(query = ''): Promise<{ companies: CompanyListItem[]; fromBackend: boolean }> {
  try {
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    const resp = await fetchWithTimeout(`${API_BASE}/api/companies${qs}`, {}, 3000);
    if (!resp.ok) throw new Error('Failed');
    const data = await resp.json();
    return { companies: data.companies ?? [], fromBackend: true };
  } catch {
    const seed = getSeedCompanyLocal();
    const q = query.trim().toLowerCase();
    const matches =
      !q ||
      seed.profile.name.toLowerCase().includes(q) ||
      (seed.profile.cin.value ?? '').toLowerCase().includes(q) ||
      seed.id.toLowerCase().includes(q);
    return {
      fromBackend: false,
      companies: matches
        ? [
            {
              id: seed.id,
              name: seed.profile.name,
              cin: seed.profile.cin,
              industry: seed.profile.industry,
              is_synthetic: seed.profile.is_synthetic,
              latest_fy: seed.summary.latest_fy,
              latest_revenue_lakhs: seed.summary.latest_revenue_lakhs,
              latest_profit_lakhs: seed.summary.latest_profit_lakhs,
              data_quality_score: seed.summary.data_quality_score,
              filings_count: seed.summary.unique_filings_count,
            },
          ]
        : [],
    };
  }
}

export async function fetchCompanyAnalysis(companyId: string): Promise<{ data: CompanyAnalysis; fromBackend: boolean }> {
  try {
    const resp = await fetchWithTimeout(`${API_BASE}/api/companies/${encodeURIComponent(companyId)}`, {}, 3500);
    if (!resp.ok) throw new Error('Not found');
    const data = (await resp.json()) as CompanyAnalysis;
    return { data, fromBackend: true };
  } catch {
    return { data: getSeedCompanyLocal(), fromBackend: false };
  }
}

export async function analyzeCustomDataset(dataset: RawMcaDataset): Promise<{ data: CompanyAnalysis; fromBackend: boolean }> {
  try {
    const resp = await fetchWithTimeout(
      `${API_BASE}/api/companies/analyze`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataset, save: true }),
      },
      5000
    );
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.detail || 'Server rejected dataset');
    }
    const data = (await resp.json()) as CompanyAnalysis;
    return { data, fromBackend: true };
  } catch {
    // Graceful local analysis so custom JSON uploads always work even offline / static
    return { data: analyzeMcaDatasetLocal(dataset), fromBackend: false };
  }
}

export async function askCompanyQuestion(
  company: CompanyAnalysis,
  question: string
): Promise<{ answer: string; mode: string; note?: string }> {
  try {
    const resp = await fetchWithTimeout(
      `${API_BASE}/api/companies/${encodeURIComponent(company.id)}/ask`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      },
      12000
    );
    if (!resp.ok) throw new Error('Failed');
    return await resp.json();
  } catch {
    return {
      answer: answerQuestionLocal(company, question),
      mode: 'deterministic_fallback',
      note: 'Answered locally using strictly reconciled MCA facts (zero hallucinations).',
    };
  }
}
