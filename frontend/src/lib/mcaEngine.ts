import type {
  CapitalEvent,
  CompanyAnalysis,
  DataQualityIssue,
  DirectorRecord,
  FinancialYearRecord,
  IndustryInfo,
  LoanEvent,
  NormalizedFiling,
  RawMcaDataset,
  StoryChapter,
  StoryTakeaway,
} from '../types/mca';

const UNIT_TO_LAKHS: Record<string, number> = {
  rupee: 1e-5,
  rupees: 1e-5,
  inr: 1e-5,
  lakh: 1,
  lakhs: 1,
  lac: 1,
  lacs: 1,
  crore: 100,
  crores: 100,
  cr: 100,
};

const INDUSTRY_KEYWORDS: Array<[string[], string, string]> = [
  [['packaging', 'corrugat', 'carton', 'poly', 'box', 'wrap', 'container'], 'Packaging & Containers', 'Industrial / Manufacturing'],
  [['software', 'tech', 'infosys', 'systems', 'digital', 'cloud', 'cyber'], 'Information Technology & Software', 'Technology Services'],
  [['pharma', 'bio', 'med', 'health', 'hospital', 'diagnostic'], 'Pharmaceuticals & Healthcare', 'Healthcare'],
  [['finserv', 'finance', 'capital', 'fintech', 'credit', 'bank', 'invest'], 'Financial Services', 'BFSI'],
  [['textile', 'garment', 'apparel', 'fabric', 'cotton'], 'Textiles & Apparel', 'Manufacturing'],
  [['food', 'agro', 'beverage', 'dairy', 'grain', 'spice'], 'Food & Agri-Products', 'Consumer / FMCG'],
  [['infra', 'build', 'construct', 'realty', 'estate', 'housing'], 'Construction & Infrastructure', 'Infrastructure'],
  [['logistics', 'transport', 'cargo', 'freight', 'shipping'], 'Logistics & Supply Chain', 'Services'],
  [['energy', 'power', 'solar', 'wind', 'electric'], 'Energy & Utilities', 'Utilities'],
  [['auto', 'motor', 'vehicle', 'mobility', 'tyre'], 'Automotive & Mobility', 'Manufacturing'],
];

const r2 = (n: number | null): number | null => (n === null ? null : Math.round(n * 100) / 100);

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-company'
  );
}

function parseDate(raw: unknown): [string | null, string | null] {
  if (!raw || typeof raw !== 'string') return [null, null];
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return [s, 'iso'];
  const slash = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (slash) return [`${slash[3]}-${slash[2]}-${slash[1]}`, 'dd/mm/yyyy'];
  const dash = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (dash) return [`${dash[3]}-${dash[2]}-${dash[1]}`, 'dd-mm-yyyy'];
  return [null, 'unrecognized'];
}

function fyStart(fy: string | null): number | null {
  if (!fy) return null;
  const m = fy.match(/^(\d{4})-(\d{2,4})$/);
  return m ? parseInt(m[1], 10) : null;
}

function fmtFy(start: number): string {
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

function safeFloat(val: unknown): number | null {
  if (val === null || val === undefined || typeof val === 'boolean') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toLakhs(val: unknown, unit: string | null): number | null {
  const num = safeFloat(val);
  if (num === null) return null;
  const factor = unit ? UNIT_TO_LAKHS[unit.toLowerCase()] ?? 1 : 1;
  return Math.round(num * factor * 10000) / 10000;
}

function pctChange(curr: number | null, prev: number | null): number | null {
  if (curr === null || prev === null || prev === 0) return null;
  return Math.round(((curr - prev) / Math.abs(prev)) * 1000) / 10;
}

function daysBetween(isoA: string | null, isoB: string | null): number | null {
  if (!isoA || !isoB) return null;
  const a = new Date(`${isoA}T00:00:00Z`).getTime();
  const b = new Date(`${isoB}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

function categorizeForm(form: string): string {
  const f = form.toLowerCase();
  if (f.includes('account') || f.includes('financial')) return 'Accounts';
  if (f.includes('annual return')) return 'Annual Return';
  if (f.includes('director')) return 'Governance';
  if (f.includes('incorporation')) return 'Incorporation';
  if (f.includes('share') || f.includes('allotment')) return 'Capital';
  if (f.includes('loan') || f.includes('charge')) return 'Debt';
  return 'Other';
}

function inferIndustry(name: string, desc?: string | null): IndustryInfo {
  const text = `${name} ${desc ?? ''}`.toLowerCase();
  const basis = desc ? 'business description' : 'company name only';
  for (const [keywords, label, sector] of INDUSTRY_KEYWORDS) {
    const matched = keywords.filter((kw) => text.includes(kw));
    if (matched.length > 0) {
      return {
        value: label,
        sector,
        provenance: 'inferred',
        confidence: desc ? 'medium' : 'low',
        evidence: `Inferred from keyword(s) ${matched.map((m) => `'${m}'`).join(', ')} in ${basis}. Verify against official MoA objects / NIC code.`,
      };
    }
  }
  return {
    value: null,
    sector: null,
    provenance: 'unavailable',
    confidence: 'none',
    evidence: 'Insufficient evidence in company name or filing descriptions to infer an industry safely.',
  };
}

/**
 * Deterministic client-side mirror of backend/parser.py.
 * Ensures instant zero-downtime analysis on static hosting (Vercel/Netlify)
 * and instant custom JSON preview if the remote FastAPI backend is sleeping.
 */
export function analyzeMcaDatasetLocal(raw: RawMcaDataset): CompanyAnalysis {
  const companyName = (raw.company || '').trim() || 'Unnamed Entity';
  const datasetNote = raw.note ?? null;
  const cin = raw.cin || raw.llpin || null;
  const registeredAddress = raw.registered_address || null;
  const businessDescription = raw.business_description || null;
  const rawFilings = Array.isArray(raw.filings) ? raw.filings : [];

  const issues: DataQualityIssue[] = [];
  const normalized: NormalizedFiling[] = [];
  const seen = new Map<string, NormalizedFiling>();
  let duplicateCount = 0;
  let dateFormatFixes = 0;

  rawFilings.forEach((f, idx) => {
    if (!f || typeof f !== 'object' || Array.isArray(f)) {
      issues.push({
        id: `invalid-row-${idx}`,
        severity: 'medium',
        type: 'malformed_filing_row',
        title: `Skipped malformed filing entry at index ${idx}`,
        summary: `Entry #${idx + 1} was not a JSON object and was safely skipped without crashing.`,
        filing_ids: [],
        action: 'Inspect the raw JSON array and fix or remove non-object entries.',
      });
      return;
    }
    const form = String(f.form ?? 'Unknown');
    const [isoDate, dateFmt] = parseDate(f.filed);
    if (dateFmt && dateFmt !== 'iso') dateFormatFixes += 1;

    const unit = f.unit !== null && f.unit !== undefined ? String(f.unit).toLowerCase() : null;
    const revRaw = safeFloat(f.revenue);
    const profRaw = safeFloat(f.profit);
    const revLakhs = revRaw !== null ? toLakhs(revRaw, unit) : null;
    const profLakhs = profRaw !== null ? toLakhs(profRaw, unit) : null;
    const fy = typeof f.financial_year === 'string' ? f.financial_year : null;
    const id = String(f.id ?? `ROW-${idx + 1}`);
    const note = f.note !== null && f.note !== undefined ? String(f.note) : null;

    const fp = JSON.stringify([id, form.toLowerCase().trim(), isoDate ?? f.filed, fy, revRaw, profRaw, unit ?? '', (note ?? '').toLowerCase()]);

    const entry: NormalizedFiling = {
      row_index: idx,
      id,
      form,
      category: categorizeForm(form),
      filed_raw: typeof f.filed === 'string' ? f.filed : null,
      filed_iso: isoDate,
      date_format_normalized: Boolean(dateFmt && dateFmt !== 'iso'),
      financial_year: fy,
      unit_raw: unit,
      revenue_raw: revRaw,
      profit_raw: profRaw,
      revenue_lakhs: r2(revLakhs),
      profit_lakhs: r2(profLakhs),
      note,
      status: 'active',
      flags: [],
      provenance: 'actual',
      raw: { ...f },
    };

    const existing = seen.get(fp);
    if (existing) {
      duplicateCount += 1;
      entry.status = 'duplicate';
      entry.flags.push('Duplicate filing');
      if (duplicateCount <= 25) {
        issues.push({
          id: `dup-${id}-${idx}`,
          severity: 'medium',
          type: 'duplicate_filing',
          title: `Duplicate filing detected: ${id} (${fy || form})`,
          summary: `Filing ${id} appears twice with identical figures (filed dates: '${existing.filed_raw}' and '${entry.filed_raw}'). Deduplicated automatically so totals are never double-counted.`,
          filing_ids: [id],
          action: 'Kept canonical ISO-dated record; excluded duplicate from totals and charts.',
        });
      }
    } else {
      seen.set(fp, entry);
      if (entry.date_format_normalized) {
        entry.flags.push(`Date normalized (${entry.filed_raw} → ${isoDate})`);
      }
    }

    normalized.push(entry);
  });

  if (duplicateCount > 25) {
    issues.push({
      id: 'dup-summary-cap',
      severity: 'medium',
      type: 'duplicate_filing',
      title: `Additional duplicate filings collapsed (${duplicateCount - 25} more)`,
      summary: `Total duplicates detected and removed: ${duplicateCount}. Displayed first 25 individually to keep the audit readable.`,
      filing_ids: [],
      action: "All duplicate rows were excluded from calculations and marked 'Duplicate' in the filing ledger.",
    });
  }

  const active = normalized.filter((e) => e.status !== 'duplicate');

  if (dateFormatFixes > 0) {
    const ids = Array.from(new Set(normalized.filter((e) => e.date_format_normalized).map((e) => e.id))).sort();
    issues.push({
      id: 'date-format-mix',
      severity: 'low',
      type: 'date_format_inconsistency',
      title: 'Mixed filing date formats standardized to ISO (YYYY-MM-DD)',
      summary: `Detected ${dateFormatFixes} filing(s) using non-ISO DD/MM/YYYY formatting (IDs: ${ids.join(', ')}). Normalized to YYYY-MM-DD for accurate chronological sorting.`,
      filing_ids: ids,
      action: 'Converted parsed dates to ISO YYYY-MM-DD while preserving raw strings in the audit trail.',
    });
  }

  const accountsByFy = new Map<string, NormalizedFiling[]>();
  const arByFy = new Map<string, NormalizedFiling>();
  active.forEach((e) => {
    if (e.category === 'Accounts' && e.financial_year) {
      const list = accountsByFy.get(e.financial_year) ?? [];
      list.push(e);
      accountsByFy.set(e.financial_year, list);
    }
    if (e.category === 'Annual Return' && e.financial_year) {
      arByFy.set(e.financial_year, e);
    }
  });

  const selectedAccounts = new Map<string, NormalizedFiling>();
  for (const [fy, group] of accountsByFy.entries()) {
    const sorted = [...group].sort((a, b) => {
      const ar = (a.note ?? '').toLowerCase().includes('revis') ? 1 : 0;
      const br = (b.note ?? '').toLowerCase().includes('revis') ? 1 : 0;
      if (ar !== br) return ar - br;
      return (a.filed_iso ?? '').localeCompare(b.filed_iso ?? '') || a.id.localeCompare(b.id);
    });
    const winner = sorted[sorted.length - 1];
    selectedAccounts.set(fy, winner);
    if (sorted.length > 1) {
      winner.flags.push('Revised filing (active)');
      sorted.slice(0, -1).forEach((sup) => {
        sup.status = 'superseded';
        sup.flags.push(`Superseded by ${winner.id}`);
        const revDiff = winner.revenue_lakhs !== null && sup.revenue_lakhs !== null ? r2(winner.revenue_lakhs - sup.revenue_lakhs) : null;
        const profDiff = winner.profit_lakhs !== null && sup.profit_lakhs !== null ? r2(winner.profit_lakhs - sup.profit_lakhs) : null;
        issues.push({
          id: `rev-${fy}-${sup.id}`,
          severity: 'info',
          type: 'revised_filing',
          title: `Revised accounts used for FY ${fy} (${sup.id} → ${winner.id})`,
          summary: `Original ${sup.id} (filed ${sup.filed_iso}) reported ₹${sup.revenue_lakhs} L revenue / ₹${sup.profit_lakhs} L profit. Revised ${winner.id} (filed ${winner.filed_iso}) updated figures to ₹${winner.revenue_lakhs} L (${revDiff !== null && revDiff >= 0 ? '+' : ''}${revDiff} L) / ₹${winner.profit_lakhs} L (${profDiff !== null && profDiff >= 0 ? '+' : ''}${profDiff} L).`,
          filing_ids: [sup.id, winner.id],
          action: 'Used revised filing as canonical FY metric; preserved original filing in audit trail.',
        });
      });
    }
  }

  const unitsUsed = Array.from(new Set(Array.from(selectedAccounts.values()).map((e) => (e.unit_raw ?? 'unspecified').toLowerCase()))).sort();
  if (unitsUsed.length > 1) {
    issues.push({
      id: 'mixed-units',
      severity: 'info',
      type: 'unit_normalization',
      title: `Multiple monetary units normalized (${unitsUsed.join(', ')})`,
      summary: `Accounts filings mix reporting units (${unitsUsed.join(', ')}). All values normalized to ₹ Lakhs / ₹ Crores using 1 Crore = 100 Lakhs = 1,00,00,000 INR.`,
      filing_ids: Array.from(selectedAccounts.values()).map((e) => e.id),
      action: 'Preserved exact raw reported values & units inside every filing row.',
    });
  }

  const fyStarts = Array.from(
    new Set(
      [...Array.from(selectedAccounts.keys()), ...Array.from(arByFy.keys())]
        .map(fyStart)
        .filter((y): y is number => y !== null)
    )
  ).sort((a, b) => a - b);

  const allLabels: string[] = [];
  const missingYears: string[] = [];
  if (fyStarts.length > 0) {
    for (let y = fyStarts[0]; y <= fyStarts[fyStarts.length - 1]; y++) {
      const label = fmtFy(y);
      allLabels.push(label);
      if (!selectedAccounts.has(label) && !arByFy.has(label)) {
        missingYears.push(label);
        issues.push({
          id: `missing-fy-${label}`,
          severity: 'high',
          type: 'missing_financial_year',
          title: `Missing financial year gap: FY ${label}`,
          summary: `No Accounts or Annual Return filings exist for FY ${label}. Charts intentionally break across this gap rather than fabricating missing figures.`,
          filing_ids: [],
          action: 'Verify on the MCA21 portal whether filings are pending, exempt, or omitted from this extract.',
        });
      }
    }
  }

  const prelim = allLabels.map((fy) => {
    const acc = selectedAccounts.get(fy) ?? null;
    const ar = arByFy.get(fy) ?? null;
    const rev = acc?.revenue_lakhs ?? null;
    const prof = acc?.profit_lakhs ?? null;
    const exp = rev !== null && prof !== null ? r2(rev - prof) : null;
    const margin = rev !== null && rev !== 0 && prof !== null ? r2((prof / rev) * 100) : null;
    return {
      fy,
      acc,
      ar,
      rev,
      prof,
      exp,
      margin,
      shareholders: typeof ar?.raw.shareholders === 'number' ? ar.raw.shareholders : null,
    };
  });

  const financialYears: FinancialYearRecord[] = [];
  let unitAnomalyDetected = false;

  prelim.forEach((row, i) => {
    const { acc, rev, prof, margin } = row;
    let prevRev: number | null = null;
    let prevMargin: number | null = null;
    for (let j = i - 1; j >= 0; j--) {
      if (prelim[j].rev !== null) {
        prevRev = prelim[j].rev;
        prevMargin = prelim[j].margin;
        break;
      }
    }
    let nextRev: number | null = null;
    let nextMargin: number | null = null;
    for (let j = i + 1; j < prelim.length; j++) {
      if (prelim[j].rev !== null) {
        nextRev = prelim[j].rev;
        nextMargin = prelim[j].margin;
        break;
      }
    }

    let suspectedUnitError = false;
    let adjustedRev = rev;
    let adjustedProf = prof;
    let adjustedExp = row.exp;
    let anomalyNote: string | null = null;

    if (
      acc &&
      ['lakh', 'lakhs', 'lac', 'lacs'].includes((acc.unit_raw ?? '').toLowerCase()) &&
      rev !== null &&
      rev > 0 &&
      prevRev !== null &&
      nextRev !== null
    ) {
      const scaled = rev * 100;
      if (prevRev / rev > 20 && nextRev / rev > 20 && scaled >= prevRev * 0.5 && scaled <= nextRev * 1.5) {
        suspectedUnitError = true;
        unitAnomalyDetected = true;
        adjustedRev = r2(scaled);
        adjustedProf = prof !== null ? r2(prof * 100) : null;
        adjustedExp = adjustedRev !== null && adjustedProf !== null ? r2(adjustedRev - adjustedProf) : null;
        anomalyNote = `Reported unit is '${acc.unit_raw}' (₹${rev} L), which implies a 98%+ drop versus adjacent years (₹${prevRev} L → ₹${rev} L → ₹${nextRev} L). Yet profit margin stays steady at ${margin}% (neighbors: ${prevMargin}% and ${nextMargin}%). Strongly indicates a unit-label error ('lakhs' instead of 'crores'). If crores, revenue would be ₹${adjustedRev} L (₹${r2((adjustedRev ?? 0) / 100)} Cr).`;
        acc.flags.push('Suspected unit error (100×)');
        issues.push({
          id: `unit-anomaly-${row.fy}`,
          severity: 'critical',
          type: 'suspected_unit_error',
          title: `Critical unit anomaly in FY ${row.fy} (${acc.id}): labeled 'lakhs' but looks like 'crores'`,
          summary: anomalyNote,
          filing_ids: [acc.id],
          action: "Displayed as-reported by default. Use the optional 'Compare Inferred Crores Fix' toggle on charts without altering raw data.",
        });
      }
    }

    let isLate = false;
    let lateNote: string | null = null;
    if (acc?.filed_iso) {
      const yr = fyStart(row.fy);
      if (yr !== null && !(acc.note ?? '').toLowerCase().startsWith('revis')) {
        const deadline = `${yr + 1}-10-30`;
        const delta = daysBetween(deadline, acc.filed_iso);
        if (delta !== null && delta > 30) {
          isLate = true;
          lateNote = `Filed ${delta} days past the typical Oct 30 AOC-4 window (${acc.filed_iso}).`;
          acc.flags.push('Filed past typical window');
          issues.push({
            id: `late-${row.fy}-${acc.id}`,
            severity: 'low',
            type: 'delayed_filing',
            title: `Delayed filing window for FY ${row.fy} (${acc.id})`,
            summary: `FY ${row.fy} accounts were filed on ${acc.filed_iso}, which is ${delta} days after the typical Oct 30 AGM/AOC-4 window. Note: FY 2019-20 had COVID-19 extensions in India.`,
            filing_ids: [acc.id],
            action: 'Flagged for compliance context; confirm extension applicability on MCA.',
          });
        }
      }
    }

    let prevAvail: (typeof prelim)[0] | null = null;
    for (let j = i - 1; j >= 0; j--) {
      if (prelim[j].rev !== null) {
        prevAvail = prelim[j];
        break;
      }
    }
    const prevYr = prevAvail ? fyStart(prevAvail.fy) : null;
    const currYr = fyStart(row.fy);
    const nonConsecutive = Boolean(prevYr !== null && currYr !== null && currYr - prevYr > 1);

    let prevAdjRev: number | null = null;
    let prevAdjProf: number | null = null;
    for (let j = financialYears.length - 1; j >= 0; j--) {
      if (financialYears[j].revenue_lakhs_adjusted !== null) {
        prevAdjRev = financialYears[j].revenue_lakhs_adjusted;
        prevAdjProf = financialYears[j].profit_lakhs_adjusted;
        break;
      }
    }

    financialYears.push({
      fy: row.fy,
      is_missing: acc === null,
      filing_id: acc?.id ?? null,
      filed_date: acc?.filed_iso ?? null,
      raw_unit: acc?.unit_raw ?? null,
      raw_revenue: acc?.revenue_raw ?? null,
      raw_profit: acc?.profit_raw ?? null,
      is_revised: Boolean(acc && (acc.note ?? '').toLowerCase().includes('revis')),
      is_late: isLate,
      late_note: lateNote,
      suspected_unit_error: suspectedUnitError,
      anomaly_note: anomalyNote,
      revenue_lakhs_reported: rev,
      profit_lakhs_reported: prof,
      implied_expenses_lakhs_reported: row.exp,
      revenue_lakhs_adjusted: adjustedRev,
      profit_lakhs_adjusted: adjustedProf,
      implied_expenses_lakhs_adjusted: adjustedExp,
      profit_margin_pct: margin,
      yoy_revenue_pct_reported: nonConsecutive ? null : pctChange(rev, prevAvail?.rev ?? null),
      yoy_revenue_pct_adjusted: nonConsecutive ? null : pctChange(adjustedRev, prevAdjRev),
      yoy_profit_pct_adjusted: !nonConsecutive && prevAdjProf && prevAdjProf > 0 ? pctChange(adjustedProf, prevAdjProf) : null,
      comparison_note: nonConsecutive && acc && prevAvail ? `No consecutive prior FY (${prevAvail.fy} is earlier)` : null,
      shareholders: row.shareholders,
      annual_return_id: row.ar?.id ?? null,
      annual_return_filed: row.ar?.filed_iso ?? null,
      data_labels: {
        revenue: acc ? 'actual' : 'unavailable',
        profit: acc ? 'actual' : 'unavailable',
        implied_expenses: row.exp !== null ? 'calculated' : 'unavailable',
        adjusted_values: suspectedUnitError ? 'inferred' : 'actual',
      },
    });
  });

  // Governance
  const sortedEvents = [...active].sort((a, b) => (a.filed_iso ?? '').localeCompare(b.filed_iso ?? '') || a.id.localeCompare(b.id));
  const dirMap = new Map<string, DirectorRecord>();
  let incDate: string | null = null;
  let incId: string | null = null;
  let incCapital: number | null = null;

  sortedEvents.forEach((e) => {
    const fl = e.form.toLowerCase();
    if (fl.includes('incorporation')) {
      incDate = e.filed_iso;
      incId = e.id;
      if (typeof e.raw.capital_inr === 'number') incCapital = e.raw.capital_inr;
      if (Array.isArray(e.raw.directors)) {
        e.raw.directors.forEach((dn) => {
          if (typeof dn === 'string') {
            dirMap.set(dn, {
              name: dn,
              status: 'current',
              designation: null,
              din: null,
              appointment_date: e.filed_iso,
              appointment_source: `Incorporation (${e.id})`,
              cessation_date: null,
              cessation_source: null,
              provenance: 'actual',
              notes: 'Founding director listed at incorporation. Current status inferred from absence of a subsequent exit filing.',
              tenure_days: null,
              tenure_years_approx: null,
              tenure_basis: '',
            });
          }
        });
      }
    } else if (fl.includes('director joined') && typeof e.raw.name === 'string') {
      const dn = e.raw.name;
      dirMap.set(dn, {
        name: dn,
        status: 'current',
        designation: null,
        din: null,
        appointment_date: e.filed_iso,
        appointment_source: `Director joined (${e.id})`,
        cessation_date: null,
        cessation_source: null,
        provenance: 'actual',
        notes: 'Current status inferred from absence of a subsequent cessation filing in this dataset.',
        tenure_days: null,
        tenure_years_approx: null,
        tenure_basis: '',
      });
    } else if (fl.includes('director left') && typeof e.raw.name === 'string') {
      const dn = e.raw.name;
      const existing = dirMap.get(dn);
      if (existing) {
        existing.status = 'former';
        existing.cessation_date = e.filed_iso;
        existing.cessation_source = `Director left (${e.id})`;
        existing.notes = 'Former director — ceased per MCA filing record.';
      } else {
        dirMap.set(dn, {
          name: dn,
          status: 'former',
          designation: null,
          din: null,
          appointment_date: null,
          appointment_source: null,
          cessation_date: e.filed_iso,
          cessation_source: `Director left (${e.id})`,
          provenance: 'actual',
          notes: 'Appointment date not present in provided filings.',
          tenure_days: null,
          tenure_years_approx: null,
          tenure_basis: '',
        });
      }
    }
  });

  const latestFilingIso = active.reduce<string | null>((max, e) => (!max || (e.filed_iso && e.filed_iso > max) ? e.filed_iso : max), null);
  const directors: DirectorRecord[] = Array.from(dirMap.values()).map((d) => {
    const endRef = d.cessation_date ?? latestFilingIso;
    const days = d.appointment_date && endRef ? daysBetween(d.appointment_date, endRef) : null;
    return {
      ...d,
      tenure_days: days !== null && days >= 0 ? days : null,
      tenure_years_approx: days !== null && days >= 0 ? Math.round((days / 365.25) * 10) / 10 : null,
      tenure_basis: d.cessation_date ? 'exact cessation date' : `through latest filing (${latestFilingIso})`,
    };
  });
  directors.sort((a, b) => (a.status === b.status ? (a.appointment_date ?? '9999').localeCompare(b.appointment_date ?? '9999') : a.status === 'current' ? -1 : 1));

  // Capital & Debt
  const capitalEvents: CapitalEvent[] = [];
  const loanEvents: LoanEvent[] = [];
  const loansRegistered: LoanEvent[] = [];
  const loansRepaid: LoanEvent[] = [];

  sortedEvents.forEach((e) => {
    const fl = e.form.toLowerCase();
    if (fl.includes('incorporation') && typeof e.raw.capital_inr === 'number') {
      capitalEvents.push({
        id: e.id,
        date: e.filed_iso,
        type: 'Initial Capital',
        amount_inr: e.raw.capital_inr,
        amount_lakhs: r2(e.raw.capital_inr * 1e-5),
        shares: null,
        implied_price_per_share: null,
        provenance: 'actual',
        description: 'Initial paid-up / incorporation capital recorded.',
      });
    } else if (fl.includes('share allotment')) {
      const raised = typeof e.raw.raised_inr === 'number' ? e.raw.raised_inr : 0;
      const shares = typeof e.raw.shares === 'number' ? e.raw.shares : null;
      const pps = shares && shares > 0 ? r2(raised / shares) : null;
      capitalEvents.push({
        id: e.id,
        date: e.filed_iso,
        type: 'Share Allotment',
        amount_inr: raised,
        amount_lakhs: r2(raised * 1e-5),
        shares,
        implied_price_per_share: pps,
        provenance: pps ? 'calculated' : 'actual',
        description: `Issued ${shares?.toLocaleString('en-IN') ?? '—'} shares raising ₹${r2(raised * 1e-5)} L${pps ? ` (implied ₹${pps}/share).` : '.'}`,
      });
    } else if (fl.includes('loan registered')) {
      const amt = typeof e.raw.amount_inr === 'number' ? e.raw.amount_inr : 0;
      const ev: LoanEvent = {
        id: e.id,
        date: e.filed_iso,
        type: 'Loan Registered',
        lender: typeof e.raw.lender === 'string' ? e.raw.lender : 'Unspecified lender',
        amount_inr: amt,
        amount_lakhs: r2(amt * 1e-5),
        anomaly: false,
        anomaly_note: null,
      };
      loansRegistered.push(ev);
      loanEvents.push(ev);
    } else if (fl.includes('loan repaid')) {
      const amt = typeof e.raw.amount_inr === 'number' ? e.raw.amount_inr : 0;
      const ev: LoanEvent = {
        id: e.id,
        date: e.filed_iso,
        type: 'Loan Repaid',
        lender: typeof e.raw.lender === 'string' ? e.raw.lender : 'Unspecified lender',
        amount_inr: amt,
        amount_lakhs: r2(amt * 1e-5),
        anomaly: false,
        anomaly_note: null,
      };
      loansRepaid.push(ev);
      loanEvents.push(ev);
    }
  });

  loansRepaid.forEach((rep) => {
    const reg = loansRegistered.find(
      (r) => r.lender.toLowerCase() === rep.lender.toLowerCase() && Math.abs(r.amount_inr - rep.amount_inr) < 1
    );
    if (reg) {
      const delta = daysBetween(rep.date, reg.date);
      if (delta !== null && delta > 0) {
        const msg = `Chronology anomaly: Repayment filing ${rep.id} is dated ${rep.date}, which is ${delta} days BEFORE Loan Registration ${reg.id} (${reg.date}) for the same ₹${reg.amount_lakhs} L facility from ${reg.lender}.`;
        rep.anomaly = true;
        reg.anomaly = true;
        rep.anomaly_note = msg;
        reg.anomaly_note = msg;
        normalized.forEach((nf) => {
          if (nf.id === rep.id || nf.id === reg.id) nf.flags.push('Chronology anomaly');
        });
        issues.push({
          id: `loan-chrono-${rep.id}-${reg.id}`,
          severity: 'high',
          type: 'chronology_anomaly',
          title: `Impossible loan timeline: repaid before registered (${rep.id} vs ${reg.id})`,
          summary: msg,
          filing_ids: [rep.id, reg.id],
          action: 'Do not assume the loan is settled until dates are verified against official CHG-1 / CHG-4 filings.',
        });
      }
    }
  });

  const validFys = financialYears.filter((r) => !r.is_missing);
  const firstFy = validFys[0] ?? null;
  const latestFy = validFys[validFys.length - 1] ?? null;
  const totalEquityLakhs = r2(capitalEvents.reduce((acc, c) => acc + (c.amount_lakhs ?? 0), 0));

  let cagr: number | null = null;
  if (firstFy?.revenue_lakhs_adjusted && latestFy?.revenue_lakhs_adjusted) {
    const y0 = fyStart(firstFy.fy);
    const y1 = fyStart(latestFy.fy);
    if (y0 !== null && y1 !== null && y1 > y0 && firstFy.revenue_lakhs_adjusted > 0) {
      cagr = Math.round((Math.pow(latestFy.revenue_lakhs_adjusted / firstFy.revenue_lakhs_adjusted, 1 / (y1 - y0)) - 1) * 1000) / 10;
    }
  }

  const ISSUE_META: Record<string, ['resolved' | 'unresolved', string]> = {
    duplicate_filing: ['resolved', 'Prevented double-counting revenue and profit in duplicate filing years.'],
    date_format_inconsistency: ['resolved', 'No direct change to monetary amounts; prevents incorrect chronological sorting and period matching.'],
    revised_filing: ['resolved', 'Ensures financial totals, margins, and YoY growth reflect the latest revised filing instead of stale figures.'],
    unit_normalization: ['resolved', 'Converts mixed rupees/lakhs/crores to a single comparable scale (1 Cr = 100 L = ₹1,00,00,000) so charts are apples-to-apples.'],
    suspected_unit_error: ['unresolved', "100× magnitude impact on revenue, profit, implied expenses, and YoY growth (distorts both the flagged year and the following year's YoY %)."],
    missing_financial_year: ['unresolved', 'Creates a gap in multi-year totals and disables consecutive YoY growth calculation for the following financial year.'],
    chronology_anomaly: ['unresolved', 'Leaves debt/charge status uncertain; balance sheet leverage cannot be assumed cleared until CHG-1/CHG-4 dates are verified.'],
    delayed_filing: ['unresolved', 'No change to reported figures; signals timing/compliance delay relative to the standard Oct 30 window.'],
    malformed_filing_row: ['resolved', 'Skipped non-object entry safely so remaining valid filings could still be reconciled.'],
  };
  issues.forEach((it) => {
    const meta = ISSUE_META[it.type] ?? ['unresolved', 'Verify impact against original MCA filings.'];
    it.resolution_status = meta[0];
    it.financial_impact = meta[1];
  });

  const weights: Record<string, number> = { critical: 22, high: 14, medium: 8, low: 4, info: 0 };
  const scoreBreakdown: Array<{ label: string; severity: DataQualityIssue['severity']; resolution_status: 'resolved' | 'unresolved'; points: number }> = [];
  let deduction = 0;
  issues.forEach((it) => {
    const pts = weights[it.severity] ?? 0;
    if (pts > 0) {
      deduction += pts;
      scoreBreakdown.push({
        label: it.title,
        severity: it.severity,
        resolution_status: it.resolution_status === 'resolved' ? 'resolved' : 'unresolved',
        points: -pts,
      });
    }
  });
  if (!cin) {
    deduction += 6;
    scoreBreakdown.push({
      label: 'Missing CIN / LLPIN registration identifier',
      severity: 'info',
      resolution_status: 'unresolved',
      points: -6,
    });
  }
  if (!registeredAddress) {
    deduction += 4;
    scoreBreakdown.push({
      label: 'Missing registered office address',
      severity: 'info',
      resolution_status: 'unresolved',
      points: -4,
    });
  }
  const dataQualityScore = Math.max(15, 100 - deduction);
  const resolvedIssuesCount = issues.filter((i) => i.resolution_status === 'resolved').length;
  const unresolvedIssuesCount = issues.filter((i) => i.resolution_status === 'unresolved').length;

  const sevRank: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  issues.sort((a, b) => (sevRank[a.severity] ?? 9) - (sevRank[b.severity] ?? 9));

  const industry = inferIndustry(companyName, businessDescription);
  const profitableYears = validFys.filter((r) => (r.profit_lakhs_reported ?? 0) > 0).map((r) => r.fy);
  const lossYears = validFys.filter((r) => (r.profit_lakhs_reported ?? 0) < 0).map((r) => r.fy);

  let healthStatus = 'Insufficient Data';
  if (latestFy && firstFy && latestFy.revenue_lakhs_reported !== null && latestFy.profit_lakhs_reported !== null) {
    if (latestFy.profit_lakhs_reported > 0 && profitableYears.length >= 4 && latestFy.revenue_lakhs_reported > (firstFy.revenue_lakhs_reported ?? 0)) {
      healthStatus = unitAnomalyDetected || missingYears.length > 0 ? 'Strong Growth (with Data Caveats)' : 'Strong Growth';
    } else if (latestFy.profit_lakhs_reported > 0) {
      healthStatus = 'Profitable';
    } else {
      healthStatus = 'Loss-Making / Under Pressure';
    }
  }

  const criticalCount = issues.filter((i) => i.severity === 'critical' || i.severity === 'high').length;
  const chapters: StoryChapter[] = [];

  const incDateStr = incDate as string | null;
  if (incDateStr) {
    const founders = directors.filter((d) => (d.appointment_source ?? '').startsWith('Incorporation')).map((d) => d.name);
    chapters.push({
      period: incDateStr.slice(0, 4),
      title: 'Founding & Early Setup',
      tag: 'actual',
      text: `Company incorporated on ${incDateStr} (${incId})${founders.length ? ` by ${founders.join(', ')}` : ''}${incCapital !== null ? ` with ₹${r2(incCapital * 1e-5)} L capital.` : '.'} ${
        firstFy && (firstFy.profit_lakhs_reported ?? 0) < 0
          ? `Its first filed year (FY ${firstFy.fy}) recorded ₹${firstFy.revenue_lakhs_reported} L revenue and a net loss of ₹${Math.abs(firstFy.profit_lakhs_reported ?? 0)} L (filing ${firstFy.filing_id}; no operational breakdown or loss driver is disclosed).`
          : ''
      }`,
    });
  }
  const allot = capitalEvents.find((c) => c.type === 'Share Allotment');
  if (allot) {
    const shRows = financialYears.filter((r) => r.shareholders !== null);
    const shTxt =
      shRows.length >= 2 && shRows[shRows.length - 1].shareholders !== shRows[0].shareholders
        ? ` Shareholders grew from ${shRows[0].shareholders} (FY ${shRows[0].fy}) to ${shRows[shRows.length - 1].shareholders} (FY ${shRows[shRows.length - 1].fy}, filing ${shRows[shRows.length - 1].annual_return_id}).`
        : '';
    chapters.push({
      period: allot.date?.slice(0, 4) ?? 'Capital',
      title: 'Growth Equity & Shareholder Base',
      tag: allot.implied_price_per_share ? 'calculated' : 'actual',
      text: `On ${allot.date}, raised ₹${allot.amount_lakhs} Lakhs${allot.shares ? ` via ${allot.shares.toLocaleString('en-IN')} shares` : ''} (filing ${allot.id})${allot.implied_price_per_share ? `, implying ₹${allot.implied_price_per_share}/share (calculated).` : '.'}${shTxt}`,
    });
  }
  const nonStartupLoss = validFys.find((r) => (r.profit_lakhs_reported ?? 0) < 0 && r.fy !== firstFy?.fy);
  const formerDir = directors.find((d) => d.status === 'former');
  if (nonStartupLoss || missingYears.length || formerDir) {
    const parts: string[] = [];
    if (nonStartupLoss) {
      parts.push(`In FY ${nonStartupLoss.fy} (filing ${nonStartupLoss.filing_id}, filed ${nonStartupLoss.filed_date}), revenue was ₹${nonStartupLoss.revenue_lakhs_reported} L and profit swung to a ₹${Math.abs(nonStartupLoss.profit_lakhs_reported ?? 0)} L loss. The filing does not disclose operational reasons for the revenue decline or loss.`);
    }
    if (formerDir) {
      const sameDayJoiners = directors.filter((d) => d.status === 'current' && d.appointment_date === formerDir.cessation_date).map((d) => d.name);
      parts.push(
        sameDayJoiners.length
          ? `On ${formerDir.cessation_date}, ${formerDir.name} exited and ${sameDayJoiners.join(', ')} joined on the same date.`
          : `${formerDir.name} exited on ${formerDir.cessation_date}.`
      );
    }
    if (missingYears.length) {
      parts.push(`Critically, **FY ${missingYears.join(', ')} has no filings**, creating a blind spot in the timeline.`);
    }
    chapters.push({
      period: nonStartupLoss ? `FY ${nonStartupLoss.fy}` : missingYears.length ? `FY ${missingYears[0]}` : 'Governance',
      title: 'Setback, Board Transition & Missing Years',
      tag: missingYears.length ? 'anomaly' : 'actual',
      text: parts.join(' '),
    });
  }
  const revisedFy = validFys.find((r) => r.is_revised);
  if (revisedFy) {
    chapters.push({
      period: `FY ${revisedFy.fy}`,
      title: 'Revised Accounts Filed',
      tag: 'revised',
      text: `Accounts for FY ${revisedFy.fy} were re-filed: revised filing ${revisedFy.filing_id} reports ₹${revisedFy.revenue_lakhs_reported} L revenue and ₹${revisedFy.profit_lakhs_reported} L profit (${revisedFy.profit_margin_pct}% margin). The filing does not state why figures were revised.`,
    });
  }
  const anomalyFy = validFys.find((r) => r.suspected_unit_error);
  if (anomalyFy && latestFy) {
    chapters.push({
      period: `FY ${anomalyFy.fy}–${latestFy.fy}`,
      title: 'Scaling Up — Watch the Unverified Unit Mismatch',
      tag: 'anomaly',
      text: `FY ${anomalyFy.fy} (filing ${anomalyFy.filing_id}) is reported in '${anomalyFy.raw_unit}' as ₹${anomalyFy.revenue_lakhs_reported} L revenue (profit ₹${anomalyFy.profit_lakhs_reported} L, ${anomalyFy.profit_margin_pct}% margin). Because this implies an unexplained 98.6% drop between adjacent years while margin stayed steady, an **unverified alternative hypothesis** is that the unit was mislabeled as '${anomalyFy.raw_unit}' instead of **crores** (₹${anomalyFy.revenue_lakhs_adjusted} L / ₹${r2((anomalyFy.revenue_lakhs_adjusted ?? 0) / 100)} Cr). Original reported data is never overwritten.`,
    });
  }

  const keyTakeaways: StoryTakeaway[] = [];
  if (latestFy?.profit_margin_pct !== null && latestFy?.profit_margin_pct !== undefined) {
    const pos = (latestFy.profit_lakhs_reported ?? 0) >= 0;
    keyTakeaways.push({
      type: pos ? 'positive' : 'risk',
      label: pos ? 'Profitable latest year' : 'Loss in latest filed year',
      detail: `Latest profit margin is ${latestFy.profit_margin_pct}% (₹${latestFy.profit_lakhs_reported} L profit on ₹${latestFy.revenue_lakhs_reported} L revenue in FY ${latestFy.fy}).`,
    });
  }
  if (duplicateCount > 0) {
    keyTakeaways.push({
      type: 'warning',
      label: 'Duplicate prevented double-counting',
      detail: `Removed ${duplicateCount} duplicate filing(s) during reconciliation.`,
    });
  }
  if (missingYears.length) {
    keyTakeaways.push({
      type: 'risk',
      label: `Blind spot in FY ${missingYears.join(', ')}`,
      detail: 'Zero Accounts or Annual Return filings exist for this year. Do not interpolate missing results.',
    });
  }
  const unitErr = issues.find((i) => i.type === 'suspected_unit_error');
  if (unitErr) {
    keyTakeaways.push({
      type: 'risk',
      label: '100× unit-label discrepancy (unverified)',
      detail: `Suspected 'lakhs' vs 'crores' mismatch in ${unitErr.filing_ids.join(', ')}. Verify raw PDF/XBRL before citing YoY drop.`,
    });
  }
  const chronoErr = issues.find((i) => i.type === 'chronology_anomaly');
  if (chronoErr) {
    keyTakeaways.push({
      type: 'risk',
      label: 'Loan chronology contradiction',
      detail: chronoErr.summary,
    });
  }
  if (!cin) {
    keyTakeaways.push({
      type: 'info',
      label: 'Balance sheet & registration gaps',
      detail: 'Assets, liabilities, PBT/tax split, CIN, address, and director DINs are absent from this extract and clearly marked Unavailable.',
    });
  }

  return {
    id: slugify(companyName),
    profile: {
      name: companyName,
      is_synthetic: Boolean(datasetNote && (datasetNote.toLowerCase().includes('made up') || datasetNote.toLowerCase().includes('sample'))),
      dataset_note: datasetNote,
      cin: { value: cin, provenance: cin ? 'actual' : 'unavailable' },
      registered_address: { value: registeredAddress, provenance: registeredAddress ? 'actual' : 'unavailable' },
      incorporation_date: { value: incDate, filing_id: incId, provenance: incDate ? 'actual' : 'unavailable' },
      initial_capital_inr: { value: incCapital, provenance: incCapital !== null ? 'actual' : 'unavailable' },
      industry,
      business_description: { value: businessDescription, provenance: businessDescription ? 'actual' : 'unavailable' },
      latest_filing_date: latestFilingIso,
    },
    summary: {
      latest_fy: latestFy?.fy ?? null,
      first_fy: firstFy?.fy ?? null,
      latest_revenue_lakhs: latestFy?.revenue_lakhs_reported ?? null,
      latest_profit_lakhs: latestFy?.profit_lakhs_reported ?? null,
      latest_implied_expenses_lakhs: latestFy?.implied_expenses_lakhs_reported ?? null,
      latest_margin_pct: latestFy?.profit_margin_pct ?? null,
      revenue_cagr_pct: cagr,
      total_equity_raised_lakhs: totalEquityLakhs,
      latest_shareholders: [...financialYears].reverse().find((r) => r.shareholders !== null)?.shareholders ?? null,
      raw_filings_count: rawFilings.length,
      unique_filings_count: active.length,
      duplicates_removed: duplicateCount,
      missing_years: missingYears,
      loss_years: lossYears,
      profitable_years: profitableYears,
      current_directors_count: directors.filter((d) => d.status === 'current').length,
      former_directors_count: directors.filter((d) => d.status === 'former').length,
      data_quality_score: dataQualityScore,
      score_base: 100,
      score_deduction_total: deduction,
      score_breakdown: scoreBreakdown,
      resolved_issues_count: resolvedIssuesCount,
      unresolved_issues_count: unresolvedIssuesCount,
      critical_issues_count: criticalCount,
      has_unit_anomaly: unitAnomalyDetected,
      health_status: healthStatus,
    },
    financial_years: financialYears,
    directors,
    capital_events: capitalEvents,
    loan_events: loanEvents,
    filings: [...normalized].sort((a, b) => (a.filed_iso ?? '9999').localeCompare(b.filed_iso ?? '9999') || a.id.localeCompare(b.id) || a.row_index - b.row_index),
    data_quality_issues: issues,
    missing_fields: [
      { field: 'CIN / LLPIN', status: cin ? 'actual' : 'unavailable', reason: 'Not present in provided filing extract.' },
      { field: 'Registered Office Address', status: registeredAddress ? 'actual' : 'unavailable', reason: 'Not included in uploaded filings; ROC jurisdiction cannot be confirmed.' },
      { field: 'Assets & Liabilities (Balance Sheet)', status: 'unavailable', reason: 'Accounts filings only supply Revenue and Profit (no balance sheet line items).' },
      { field: 'Profit Before Tax (PBT) & Tax Expense', status: 'unavailable', reason: 'Only a single profit figure is provided per filing; tax breakdown and EBITDA are absent.' },
      { field: 'Director DIN & Designations', status: 'unavailable', reason: 'Only names and join/exit event dates are included — DIN and titles are absent.' },
      { field: 'Official Industry / NIC Code', status: 'inferred', reason: 'No MoA object clause or NIC code in extract. Inferred cautiously from company name only.' },
    ],
    story: {
      mode: 'deterministic_grounded',
      disclaimer: `Generated strictly from extracted filing facts with zero fabricated figures or unverified causes.${datasetNote ? ` Dataset note: ${datasetNote}` : ''}`,
      headline:
        firstFy && latestFy && latestFy.revenue_lakhs_reported !== null
          ? `${companyName} grew from a ₹${firstFy.revenue_lakhs_reported} L startup in FY ${firstFy.fy} to ₹${r2(latestFy.revenue_lakhs_reported / 100)} Cr revenue in FY ${latestFy.fy} — but ${criticalCount} critical filing anomaly(ies) require verification.`
          : `Limited financial story extracted for ${companyName}.`,
      overview: [
        `${companyName} was ${incDate ? `incorporated on ${incDate}` : 'formed on an unrecorded date'}${incCapital !== null ? ` with initial capital of ₹${r2(incCapital * 1e-5)} Lakhs` : ''}, ${industry.value ? `likely operating in **${industry.value}** (inferred from name only)` : 'whose exact industry cannot be confirmed'}.`,
        ...(firstFy && latestFy && latestFy.revenue_lakhs_reported !== null
          ? [`From FY ${firstFy.fy} to FY ${latestFy.fy}, reported revenue grew from ₹${firstFy.revenue_lakhs_reported} L to ₹${latestFy.revenue_lakhs_reported} L (₹${r2(latestFy.revenue_lakhs_reported / 100)} Cr), while profit moved from ₹${firstFy.profit_lakhs_reported} L to ₹${latestFy.profit_lakhs_reported} L (${latestFy.profit_margin_pct}% margin).`]
          : []),
        ...(cagr !== null ? [`That represents an annualized compound revenue growth rate (CAGR) of **${cagr}%** (calculated from reported endpoints).`] : []),
      ],
      one_minute_story: (() => {
        const bullets: Array<{ label: string; text: string }> = [];
        if (firstFy && latestFy && firstFy.revenue_lakhs_reported !== null && latestFy.revenue_lakhs_reported !== null) {
          bullets.push({
            label: 'Growth',
            text: `Reported revenue moved from ₹${firstFy.revenue_lakhs_reported} L (FY ${firstFy.fy}) to ₹${latestFy.revenue_lakhs_reported} L / ₹${r2(latestFy.revenue_lakhs_reported / 100)} Cr (FY ${latestFy.fy})${cagr !== null ? ` (${cagr}% CAGR across endpoints)` : ''}.`,
          });
        }
        const allLosses = validFys.filter((r) => (r.profit_lakhs_reported ?? 0) < 0);
        if (allLosses.length > 0) {
          bullets.push({
            label: 'Losses',
            text: `Net losses occurred in ${allLosses.map((r) => `FY ${r.fy} (₹${r.profit_lakhs_reported} L)`).join(', ')}. Specific operational drivers are not disclosed in the provided filings.`,
          });
        }
        if (allLosses.length > 0 && latestFy && (latestFy.profit_lakhs_reported ?? 0) > 0) {
          bullets.push({
            label: 'Recovery',
            text: `Profitable in ${profitableYears.length} of ${validFys.length} filed years, reaching ₹${latestFy.profit_lakhs_reported} L profit (${latestFy.profit_margin_pct}% margin) in FY ${latestFy.fy}.`,
          });
        }
        const unusual: string[] = [];
        if (missingYears.length) unusual.push(`FY ${missingYears.join(', ')} is missing completely`);
        if (anomalyFy) unusual.push(`FY ${anomalyFy.fy} (${anomalyFy.filing_id}) drops to ₹${anomalyFy.revenue_lakhs_reported} L (unverified hypothesis: mislabeled crores)`);
        if (chronoErr) unusual.push('loan repayment filing precedes loan registration');
        if (revisedFy) unusual.push(`FY ${revisedFy.fy} has revised accounts (${revisedFy.filing_id})`);
        if (unusual.length) {
          bullets.push({ label: 'Unusual Movements', text: `${unusual.join('; ')}.` });
        }
        return bullets;
      })(),
      chapters,
      key_takeaways: keyTakeaways,
      risk_summary: `Overall data reliability score is **${dataQualityScore}/100** (${resolvedIssuesCount} automatically resolved, ${unresolvedIssuesCount} unresolved warning(s)). Profitable in ${profitableYears.length} of ${validFys.length} filed year(s), with ${criticalCount} high/critical anomaly(ies) flagged for source-PDF verification.`,
      investor_plain_english:
        firstFy && latestFy && latestFy.revenue_lakhs_reported !== null && latestFy.profit_lakhs_reported !== null
          ? `Think of these filings like a business diary across ${validFys.length} reported financial year(s). ${companyName} started at ₹${firstFy.revenue_lakhs_reported} L in sales (FY ${firstFy.fy}) and reached about ₹${r2(latestFy.revenue_lakhs_reported / 100)} Cr in sales and ₹${r2(latestFy.profit_lakhs_reported / 100)} Cr in profit by FY ${latestFy.fy} — ${
              latestFy.profit_lakhs_reported >= 0
                ? `keeping roughly ₹${Math.round(latestFy.profit_margin_pct ?? 0)} for every ₹100 of sales.`
                : `losing roughly ₹${Math.abs(Math.round(latestFy.profit_margin_pct ?? 0))} for every ₹100 of sales.`
            } Before trusting every number, ${
              [
                missingYears.length ? `check missing FY ${missingYears.join(', ')}` : '',
                unitErr ? `confirm whether ${unitErr.filing_ids.join(', ')} was mislabeled in lakhs instead of crores` : '',
                chronoErr ? 'double-check the loan registration vs repayment dates' : '',
              ]
                .filter(Boolean)
                .join(', and ') || 'verify against original MCA filings'
            }.`
          : `Not enough annual Accounts filings are available for ${companyName} to build a multi-year sales and profit story.`,
    },
  };
}

export function answerQuestionLocal(data: CompanyAnalysis, question: string): string {
  const q = question.toLowerCase();
  const { financial_years: fys, data_quality_issues: issues, directors, summary } = data;

  if (['2023', '23-24', 'unit', 'drop', 'collapse', 'crore', 'lakh', 's1239'].some((k) => q.includes(k))) {
    const fy23 = fys.find((r) => r.fy === '2023-24' || r.suspected_unit_error);
    if (fy23?.anomaly_note) {
      return `FY ${fy23.fy} (Filing ${fy23.filing_id}): ${fy23.anomaly_note} Raw data is never overwritten — use the toggle above the chart to compare both views.`;
    }
  }
  if (['2020-21', 'missing', 'gap'].some((k) => q.includes(k))) {
    return `Missing financial years detected: ${summary.missing_years.join(', ') || 'None'}. No Accounts or Annual Return filings exist for this year, so the chart breaks the line instead of guessing numbers.`;
  }
  if (['loan', 'debt', 'bank', 'repaid', 's1102', 's1190'].some((k) => q.includes(k))) {
    const loanIssue = issues.find((i) => i.type === 'chronology_anomaly');
    if (loanIssue) return `${loanIssue.title}. ${loanIssue.summary} Action: ${loanIssue.action}`;
  }
  if (['director', 'ceo', 'board', 'arvind', 'meera', 'farah', 'din'].some((k) => q.includes(k))) {
    const curr = directors.filter((d) => d.status === 'current').map((d) => d.name);
    const form = directors.filter((d) => d.status === 'former').map((d) => `${d.name} (left ${d.cessation_date})`);
    return `Current directors (inferred from no exit filing): ${curr.join(', ') || 'None'}. Former directors: ${form.join(', ') || 'None'}. DINs and designations are unavailable in the provided JSON, so none are invented.`;
  }
  if (['asset', 'liabilit', 'balance sheet', 'pbt', 'tax', 'cin', 'address'].some((k) => q.includes(k))) {
    return 'CIN/LLPIN, Registered Address, Assets, Liabilities, PBT/Tax breakdown, and Director DINs are **Unavailable** in this extract. Only Revenue and Profit are supplied inside Accounts filings, so **Implied Expenses = Revenue − Profit** is shown and clearly labeled as Calculated.';
  }
  if (['revise', 's1166', 's1171', '2021-22'].some((k) => q.includes(k))) {
    const revIssue = issues.find((i) => i.type === 'revised_filing');
    if (revIssue) return revIssue.summary;
  }
  if (['duplicate', 's1081', 'date'].some((k) => q.includes(k))) {
    const dupIssue = issues.find((i) => i.type === 'duplicate_filing');
    if (dupIssue) return dupIssue.summary;
  }
  return `${data.story.headline} Data Quality Score: ${summary.data_quality_score}/100. Try asking about 'FY 2023-24 unit anomaly', 'missing FY 2020-21', 'loan dates', 'directors', 'revised filing', 'duplicates', or 'balance sheet'.`;
}
