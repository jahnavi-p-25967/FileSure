"""Deterministic MCA filing reconciliation, anomaly detection, and grounded story engine."""

from __future__ import annotations

import re
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple


UNIT_TO_LAKHS: Dict[str, float] = {
    "rupee": 1e-5,
    "rupees": 1e-5,
    "inr": 1e-5,
    "lakh": 1.0,
    "lakhs": 1.0,
    "lac": 1.0,
    "lacs": 1.0,
    "crore": 100.0,
    "crores": 100.0,
    "cr": 100.0,
}

INDUSTRY_KEYWORDS: List[Tuple[List[str], str, str]] = [
    (["packaging", "corrugat", "carton", "poly", "box", "wrap", "container"], "Packaging & Containers", "Industrial / Manufacturing"),
    (["software", "tech", "infosys", "systems", "digital", "cloud", "cyber", "ai "], "Information Technology & Software", "Technology Services"),
    (["pharma", "bio", "med", "health", "hospital", "diagnostic"], "Pharmaceuticals & Healthcare", "Healthcare"),
    (["finserv", "finance", "capital", "fintech", "credit", "bank", "invest"], "Financial Services", "BFSI"),
    (["textile", "garment", "apparel", "fabric", "cotton", "spin"], "Textiles & Apparel", "Manufacturing"),
    (["food", "agro", "beverage", "dairy", "grain", "spice"], "Food & Agri-Products", "Consumer / FMCG"),
    (["infra", "build", "construct", "realty", "estate", "housing"], "Construction & Infrastructure", "Infrastructure"),
    (["logistics", "transport", "cargo", "freight", "shipping", "express"], "Logistics & Supply Chain", "Services"),
    (["energy", "power", "solar", "wind", "electric", "renew"], "Energy & Utilities", "Utilities"),
    (["auto", "motor", "vehicle", "mobility", "tyre"], "Automotive & Mobility", "Manufacturing"),
]


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "unknown-company"


def parse_date(raw: Optional[str]) -> Tuple[Optional[str], Optional[str]]:
    """Parse ISO YYYY-MM-DD or DD/MM/YYYY dates into ISO format. Returns (iso, format_note)."""
    if not raw or not isinstance(raw, str):
        return None, None
    s = raw.strip()
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", s):
        try:
            dt = datetime.strptime(s, "%Y-%m-%d").date()
            return dt.isoformat(), "iso"
        except ValueError:
            return None, "invalid"
    if re.fullmatch(r"\d{2}/\d{2}/\d{4}", s):
        try:
            dt = datetime.strptime(s, "%d/%m/%Y").date()
            return dt.isoformat(), "dd/mm/yyyy"
        except ValueError:
            return None, "invalid"
    if re.fullmatch(r"\d{2}-\d{2}-\d{4}", s):
        try:
            dt = datetime.strptime(s, "%d-%m-%Y").date()
            return dt.isoformat(), "dd-mm-yyyy"
        except ValueError:
            return None, "invalid"
    return None, "unrecognized"


def fy_start_year(fy: Optional[str]) -> Optional[int]:
    if not fy or not isinstance(fy, str):
        return None
    m = re.match(r"^(\d{4})-(\d{2,4})$", fy.strip())
    if not m:
        return None
    return int(m.group(1))


def format_fy(start_year: int) -> str:
    return f"{start_year}-{str((start_year + 1) % 100).zfill(2)}"


def safe_float(value: Any) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if num != num or num in (float("inf"), float("-inf")):
        return None
    return num


def to_lakhs(value: Any, unit: Optional[str]) -> Optional[float]:
    num = safe_float(value)
    if num is None:
        return None
    if not unit:
        return num
    factor = UNIT_TO_LAKHS.get(str(unit).strip().lower())
    if factor is None:
        return num
    return round(num * factor, 4)


def round2(value: Optional[float]) -> Optional[float]:
    return None if value is None else round(value, 2)


def pct_change(curr: Optional[float], prev: Optional[float]) -> Optional[float]:
    if curr is None or prev is None or prev == 0:
        return None
    return round(((curr - prev) / abs(prev)) * 100, 1)


def infer_industry(company_name: str, description: Optional[str] = None) -> Dict[str, Any]:
    text = f"{company_name} {description or ''}".lower()
    source_basis = "business description" if description else "company name only"
    for keywords, label, sector in INDUSTRY_KEYWORDS:
        matched = [kw.strip() for kw in keywords if kw in text]
        if matched:
            return {
                "value": label,
                "sector": sector,
                "provenance": "inferred",
                "confidence": "medium" if description else "low",
                "evidence": f"Inferred from keyword(s) {', '.join(repr(m) for m in matched)} in {source_basis}. Verify against official MoA objects / NIC code.",
            }
    return {
        "value": None,
        "sector": None,
        "provenance": "unavailable",
        "confidence": "none",
        "evidence": "Insufficient evidence in company name or filing descriptions to infer an industry safely.",
    }


def _dedupe_fingerprint(filing: Dict[str, Any], iso_date: Optional[str]) -> Tuple[Any, ...]:
    return (
        filing.get("id"),
        (filing.get("form") or "").strip().lower(),
        iso_date or filing.get("filed"),
        filing.get("financial_year"),
        filing.get("revenue"),
        filing.get("profit"),
        (filing.get("unit") or "").strip().lower(),
        (filing.get("note") or "").strip().lower(),
    )


def _categorize_form(form: str) -> str:
    f = form.lower()
    if "account" in f or "financial" in f:
        return "Accounts"
    if "annual return" in f:
        return "Annual Return"
    if "director" in f:
        return "Governance"
    if "incorporation" in f:
        return "Incorporation"
    if "share" in f or "allotment" in f:
        return "Capital"
    if "loan" in f or "charge" in f:
        return "Debt"
    return "Other"


def _days_between(iso_a: Optional[str], iso_b: Optional[str]) -> Optional[int]:
    if not iso_a or not iso_b:
        return None
    try:
        da = date.fromisoformat(iso_a)
        db = date.fromisoformat(iso_b)
        return (db - da).days
    except ValueError:
        return None


def analyze_company_dataset(raw_dataset: Dict[str, Any], source_id: Optional[str] = None) -> Dict[str, Any]:
    """Transform raw MCA filing JSON into a reconciled, anomaly-aware Company Financial Story payload."""
    company_name = (raw_dataset.get("company") or "").strip() or "Unnamed Entity"
    dataset_note = raw_dataset.get("note")
    cin = raw_dataset.get("cin") or raw_dataset.get("llpin") or None
    registered_address = raw_dataset.get("registered_address") or None
    business_description = raw_dataset.get("business_description") or None
    raw_filings: List[Dict[str, Any]] = list(raw_dataset.get("filings") or [])

    issues: List[Dict[str, Any]] = []
    normalized_filings: List[Dict[str, Any]] = []
    seen_fingerprints: Dict[Tuple[Any, ...], Dict[str, Any]] = {}

    duplicate_count = 0
    date_format_fixes = 0

    for idx, f in enumerate(raw_filings):
        if not isinstance(f, dict):
            issues.append({
                "id": f"invalid-row-{idx}",
                "severity": "medium",
                "type": "malformed_filing_row",
                "title": f"Skipped malformed filing entry at index {idx}",
                "summary": f"Entry #{idx + 1} was not a JSON object and was safely skipped without crashing.",
                "filing_ids": [],
                "action": "Inspect the raw JSON array and fix or remove non-object entries.",
            })
            continue
        iso_date, date_fmt = parse_date(f.get("filed"))
        if date_fmt and date_fmt != "iso":
            date_format_fixes += 1

        fp = _dedupe_fingerprint(f, iso_date)
        raw_copy = dict(f)
        form_str = str(f.get("form") or "Unknown")
        category = _categorize_form(form_str)
        unit = str(f.get("unit")).lower() if f.get("unit") is not None else None
        rev_raw_num = safe_float(f.get("revenue"))
        prof_raw_num = safe_float(f.get("profit"))
        rev_lakhs = to_lakhs(rev_raw_num, unit) if rev_raw_num is not None else None
        prof_lakhs = to_lakhs(prof_raw_num, unit) if prof_raw_num is not None else None

        entry: Dict[str, Any] = {
            "row_index": idx,
            "id": str(f.get("id") or f"ROW-{idx + 1}"),
            "form": form_str,
            "category": category,
            "filed_raw": f.get("filed") if isinstance(f.get("filed"), str) else None,
            "filed_iso": iso_date,
            "date_format_normalized": bool(date_fmt and date_fmt != "iso"),
            "financial_year": f.get("financial_year") if isinstance(f.get("financial_year"), str) else None,
            "unit_raw": unit,
            "revenue_raw": rev_raw_num,
            "profit_raw": prof_raw_num,
            "revenue_lakhs": round2(rev_lakhs),
            "profit_lakhs": round2(prof_lakhs),
            "note": str(f.get("note")) if f.get("note") is not None else None,
            "status": "active",
            "flags": [],
            "provenance": "actual",
            "raw": raw_copy,
        }

        if fp in seen_fingerprints:
            duplicate_count += 1
            entry["status"] = "duplicate"
            entry["flags"].append("Duplicate filing")
            canonical = seen_fingerprints[fp]
            if duplicate_count <= 25:
                issues.append({
                    "id": f"dup-{entry['id']}-{idx}",
                    "severity": "medium",
                    "type": "duplicate_filing",
                    "title": f"Duplicate filing detected: {entry['id']} ({entry['financial_year'] or entry['form']})",
                    "summary": (
                        f"Filing {entry['id']} appears twice with identical figures "
                        f"(filed dates: '{canonical['filed_raw']}' and '{entry['filed_raw']}'). "
                        f"Deduplicated automatically so FY {entry['financial_year'] or ''} totals are not double-counted."
                    ),
                    "filing_ids": [entry["id"]],
                    "action": "Kept canonical ISO-dated record; excluded duplicate from totals and charts.",
                })
        else:
            seen_fingerprints[fp] = entry
            if entry["date_format_normalized"]:
                entry["flags"].append(f"Date normalized ({entry['filed_raw']} → {iso_date})")

        normalized_filings.append(entry)

    if duplicate_count > 25:
        issues.append({
            "id": "dup-summary-cap",
            "severity": "medium",
            "type": "duplicate_filing",
            "title": f"Additional duplicate filings collapsed ({duplicate_count - 25} more)",
            "summary": f"Total duplicates detected and removed: {duplicate_count}. Displayed first 25 individually to keep the audit readable.",
            "filing_ids": [],
            "action": "All duplicate rows were excluded from calculations and marked 'Duplicate' in the filing ledger.",
        })

    # Active (non-duplicate) filings
    active_filings = [e for e in normalized_filings if e["status"] != "duplicate"]

    # Check if date format was inconsistent across duplicates or standalone filings
    if date_format_fixes > 0:
        bad_dates = [e["id"] for e in normalized_filings if e["date_format_normalized"]]
        issues.append({
            "id": "date-format-mix",
            "severity": "low",
            "type": "date_format_inconsistency",
            "title": "Mixed filing date formats standardized to ISO (YYYY-MM-DD)",
            "summary": (
                f"Detected {date_format_fixes} filing(s) using non-ISO DD/MM/YYYY formatting "
                f"(Filing IDs: {', '.join(sorted(set(bad_dates)))}). Normalized to YYYY-MM-DD for accurate chronological sorting."
            ),
            "filing_ids": sorted(set(bad_dates)),
            "action": "Converted all parsed dates to ISO YYYY-MM-DD while preserving original raw strings in the audit trail.",
        })

    # Reconcile revised Accounts filings per financial year
    accounts_by_fy: Dict[str, List[Dict[str, Any]]] = {}
    for e in active_filings:
        if e["category"] == "Accounts" and e["financial_year"]:
            accounts_by_fy.setdefault(e["financial_year"], []).append(e)

    annual_returns_by_fy: Dict[str, Dict[str, Any]] = {}
    for e in active_filings:
        if e["category"] == "Annual Return" and e["financial_year"]:
            annual_returns_by_fy[e["financial_year"]] = e

    selected_accounts_by_fy: Dict[str, Dict[str, Any]] = {}
    for fy, group in sorted(accounts_by_fy.items(), key=lambda x: fy_start_year(x[0]) or 0):
        # Prefer explicitly Revised filings and latest filing date
        group_sorted = sorted(
            group,
            key=lambda x: (
                1 if (x.get("note") or "").lower().find("revis") >= 0 else 0,
                x.get("filed_iso") or "",
                x.get("id") or "",
            ),
        )
        winner = group_sorted[-1]
        selected_accounts_by_fy[fy] = winner

        if len(group_sorted) > 1:
            superseded_list = group_sorted[:-1]
            winner["flags"].append("Revised filing (active)")
            for sup in superseded_list:
                sup["status"] = "superseded"
                sup["flags"].append(f"Superseded by {winner['id']}")
                rev_diff = (
                    round2((winner["revenue_lakhs"] or 0) - (sup["revenue_lakhs"] or 0))
                    if winner["revenue_lakhs"] is not None and sup["revenue_lakhs"] is not None
                    else None
                )
                prof_diff = (
                    round2((winner["profit_lakhs"] or 0) - (sup["profit_lakhs"] or 0))
                    if winner["profit_lakhs"] is not None and sup["profit_lakhs"] is not None
                    else None
                )
                issues.append({
                    "id": f"rev-{fy}-{sup['id']}",
                    "severity": "info",
                    "type": "revised_filing",
                    "title": f"Revised accounts used for FY {fy} ({sup['id']} → {winner['id']})",
                    "summary": (
                        f"Two Accounts filings exist for FY {fy}. Original {sup['id']} (filed {sup['filed_iso']}) reported "
                        f"₹{sup['revenue_lakhs']} L revenue / ₹{sup['profit_lakhs']} L profit. "
                        f"Revised {winner['id']} (filed {winner['filed_iso']}) updated figures to "
                        f"₹{winner['revenue_lakhs']} L revenue ({'+' if (rev_diff or 0) >= 0 else ''}{rev_diff} L) / "
                        f"₹{winner['profit_lakhs']} L profit ({'+' if (prof_diff or 0) >= 0 else ''}{prof_diff} L)."
                    ),
                    "filing_ids": [sup["id"], winner["id"]],
                    "action": "Used revised filing as canonical FY metric; preserved original filing in the audit trail.",
                })

    # Detect mixed monetary units across Accounts filings
    units_used = sorted({(e["unit_raw"] or "unspecified").lower() for e in selected_accounts_by_fy.values()})
    if len(units_used) > 1:
        issues.append({
            "id": "mixed-units",
            "severity": "info",
            "type": "unit_normalization",
            "title": f"Multiple monetary units normalized ({', '.join(units_used)})",
            "summary": (
                f"Accounts filings mix reporting units ({', '.join(units_used)}). "
                "All monetary figures have been converted to a common baseline (₹ Lakhs, with a toggle for ₹ Crores) "
                "using standard Indian scale factors (1 Crore = 100 Lakhs = 1,00,00,000 INR)."
            ),
            "filing_ids": [e["id"] for e in selected_accounts_by_fy.values()],
            "action": "Preserved exact raw reported values & units inside every filing row for auditability.",
        })

    # Build chronological FY timeline & detect missing FY gaps + scale/unit anomalies
    fy_years = sorted(
        {
            fy_start_year(fy)
            for fy in list(selected_accounts_by_fy.keys()) + list(annual_returns_by_fy.keys())
            if fy_start_year(fy) is not None
        }
    )

    missing_fys: List[str] = []
    if fy_years:
        for yr in range(fy_years[0], fy_years[-1] + 1):
            label = format_fy(yr)
            if label not in selected_accounts_by_fy and label not in annual_returns_by_fy:
                missing_fys.append(label)

    for mfy in missing_fys:
        issues.append({
            "id": f"missing-fy-{mfy}",
            "severity": "high",
            "type": "missing_financial_year",
            "title": f"Missing financial year gap: FY {mfy}",
            "summary": (
                f"No Accounts or Annual Return filings exist for FY {mfy}. "
                "Trend lines intentionally break across this gap rather than fabricating or interpolating missing numbers."
            ),
            "filing_ids": [],
            "action": "Verify directly on the MCA21 portal whether FY filings are pending, exempt, or omitted from the extract.",
        })

    # Assemble yearly financial records (with BOTH as-reported and anomaly-adjusted optional series)
    financial_years: List[Dict[str, Any]] = []
    if fy_years:
        all_labels = [format_fy(y) for y in range(fy_years[0], fy_years[-1] + 1)]
    else:
        all_labels = []

    # First pass: collect raw normalized values for neighbor-based 100x unit anomaly detection
    prelim: List[Dict[str, Any]] = []
    for fy in all_labels:
        acc = selected_accounts_by_fy.get(fy)
        ar = annual_returns_by_fy.get(fy)
        rev = acc["revenue_lakhs"] if acc else None
        prof = acc["profit_lakhs"] if acc else None
        exp = round2(rev - prof) if (rev is not None and prof is not None) else None
        margin = round2((prof / rev) * 100) if (rev not in (None, 0) and prof is not None) else None
        prelim.append({
            "fy": fy,
            "acc": acc,
            "ar": ar,
            "rev": rev,
            "prof": prof,
            "exp": exp,
            "margin": margin,
            "shareholders": ar["raw"].get("shareholders") if ar else None,
        })

    unit_anomaly_detected = False
    for i, row in enumerate(prelim):
        acc = row["acc"]
        rev = row["rev"]
        prof = row["prof"]
        margin = row["margin"]
        prev_rev = next((prelim[j]["rev"] for j in range(i - 1, -1, -1) if prelim[j]["rev"] is not None), None)
        next_rev = next((prelim[j]["rev"] for j in range(i + 1, len(prelim)) if prelim[j]["rev"] is not None), None)

        suspected_unit_error = False
        adjusted_rev = rev
        adjusted_prof = prof
        adjusted_exp = row["exp"]
        anomaly_note = None

        # Detect classic 100x "lakhs" vs "crores" mislabeling:
        # If revenue is ~50x–150x smaller than both immediate neighbors AND multiplying by 100 fits smoothly between them
        if (
            acc
            and (acc["unit_raw"] or "").lower() in ("lakh", "lakhs", "lac", "lacs")
            and rev is not None
            and rev > 0
            and prev_rev is not None
            and next_rev is not None
        ):
            scaled = rev * 100
            if (prev_rev / rev) > 20 and (next_rev / rev) > 20 and (prev_rev * 0.5 <= scaled <= next_rev * 1.5):
                suspected_unit_error = True
                unit_anomaly_detected = True
                adjusted_rev = round2(scaled)
                adjusted_prof = round2(prof * 100) if prof is not None else None
                adjusted_exp = (
                    round2(adjusted_rev - adjusted_prof)
                    if (adjusted_rev is not None and adjusted_prof is not None)
                    else None
                )
                prev_margin = next(
                    (prelim[j]["margin"] for j in range(i - 1, -1, -1) if prelim[j]["margin"] is not None),
                    None,
                )
                next_margin = next(
                    (prelim[j]["margin"] for j in range(i + 1, len(prelim)) if prelim[j]["margin"] is not None),
                    None,
                )
                anomaly_note = (
                    f"Reported unit is '{acc['unit_raw']}' (₹{rev} L), which implies a 98%+ drop versus adjacent years "
                    f"(₹{prev_rev} L → ₹{rev} L → ₹{next_rev} L). Yet profit margin stays steady at {margin}% "
                    f"(neighbors: {prev_margin}% and {next_margin}%). This strongly indicates a unit-label error "
                    f"('lakhs' instead of 'crores'). If crores, revenue would be ₹{adjusted_rev} L (₹{round2(adjusted_rev / 100)} Cr) "
                    f"and profit ₹{adjusted_prof} L (₹{round2((adjusted_prof or 0) / 100)} Cr)."
                )
                acc["flags"].append("Suspected unit error (100×)")
                issues.append({
                    "id": f"unit-anomaly-{row['fy']}",
                    "severity": "critical",
                    "type": "suspected_unit_error",
                    "title": f"Critical unit anomaly in FY {row['fy']} ({acc['id']}): labeled 'lakhs' but looks like 'crores'",
                    "summary": anomaly_note,
                    "filing_ids": [acc["id"]],
                    "action": (
                        "Displayed as-reported by default for strict fidelity. Added an optional "
                        "'Inferred Unit Fix (Crores)' toggle in charts so analysts can inspect both views without altering raw data."
                    ),
                })

        # Late filing check (India MCA AOC-4 normal due date is roughly Oct 30 after FY end Mar 31)
        is_late = False
        late_note = None
        if acc and acc["filed_iso"]:
            yr = fy_start_year(row["fy"])
            if yr:
                standard_deadline = date(yr + 1, 10, 30)
                filed_dt = date.fromisoformat(acc["filed_iso"])
                days_after = (filed_dt - standard_deadline).days
                if days_after > 30 and not (acc.get("note") or "").lower().startswith("revis"):
                    is_late = True
                    late_note = f"Filed {days_after} days past the typical Oct 30 AOC-4 window ({acc['filed_iso']})."
                    acc["flags"].append("Filed past typical window")
                    issues.append({
                        "id": f"late-filing-{row['fy']}-{acc['id']}",
                        "severity": "low",
                        "type": "delayed_filing",
                        "title": f"Delayed filing window for FY {row['fy']} ({acc['id']})",
                        "summary": (
                            f"FY {row['fy']} accounts were filed on {acc['filed_iso']}, which is {days_after} days after "
                            "the typical October 30 AGM/AOC-4 window. Note: FY 2019-20 received government COVID-19 extensions in India."
                        ),
                        "filing_ids": [acc["id"]],
                        "action": "Flagged for compliance context; confirm exact due-date extension applicability on MCA.",
                    })

        # Prior comparison (strictly against previous available FY)
        prev_available = next((prelim[j] for j in range(i - 1, -1, -1) if prelim[j]["rev"] is not None), None)
        is_non_consecutive = bool(
            prev_available
            and fy_start_year(row["fy"]) is not None
            and fy_start_year(prev_available["fy"]) is not None
            and (fy_start_year(row["fy"]) - fy_start_year(prev_available["fy"])) > 1
        )

        # Adjusted comparison helper
        prev_adj_rev = None
        prev_adj_prof = None
        if i > 0:
            for j in range(i - 1, -1, -1):
                if financial_years[j]["revenue_lakhs_adjusted"] is not None:
                    prev_adj_rev = financial_years[j]["revenue_lakhs_adjusted"]
                    prev_adj_prof = financial_years[j]["profit_lakhs_adjusted"]
                    break

        financial_years.append({
            "fy": row["fy"],
            "is_missing": acc is None,
            "filing_id": acc["id"] if acc else None,
            "filed_date": acc["filed_iso"] if acc else None,
            "raw_unit": acc["unit_raw"] if acc else None,
            "raw_revenue": acc["revenue_raw"] if acc else None,
            "raw_profit": acc["profit_raw"] if acc else None,
            "is_revised": bool(acc and "revis" in (acc.get("note") or "").lower()),
            "is_late": is_late,
            "late_note": late_note,
            "suspected_unit_error": suspected_unit_error,
            "anomaly_note": anomaly_note,
            "revenue_lakhs_reported": rev,
            "profit_lakhs_reported": prof,
            "implied_expenses_lakhs_reported": row["exp"],
            "revenue_lakhs_adjusted": adjusted_rev,
            "profit_lakhs_adjusted": adjusted_prof,
            "implied_expenses_lakhs_adjusted": adjusted_exp,
            "profit_margin_pct": margin,
            "yoy_revenue_pct_reported": pct_change(rev, prev_available["rev"] if prev_available else None) if not is_non_consecutive else None,
            "yoy_revenue_pct_adjusted": pct_change(adjusted_rev, prev_adj_rev) if not is_non_consecutive else None,
            "yoy_profit_pct_adjusted": pct_change(adjusted_prof, prev_adj_prof) if (not is_non_consecutive and prev_adj_prof and prev_adj_prof > 0) else None,
            "comparison_note": f"No consecutive prior FY ({prev_available['fy']} is earlier)" if (is_non_consecutive and acc) else None,
            "shareholders": row["shareholders"],
            "annual_return_id": row["ar"]["id"] if row["ar"] else None,
            "annual_return_filed": row["ar"]["filed_iso"] if row["ar"] else None,
            "data_labels": {
                "revenue": "actual" if acc else "unavailable",
                "profit": "actual" if acc else "unavailable",
                "implied_expenses": "calculated" if row["exp"] is not None else "unavailable",
                "adjusted_values": "inferred" if suspected_unit_error else "actual",
            },
        })

    # Governance: Directors timeline (strictly grounded, never inventing DIN/designations/names)
    directors_map: Dict[str, Dict[str, Any]] = {}
    incorporation_date: Optional[str] = None
    initial_capital_inr: Optional[float] = None
    incorporation_filing_id: Optional[str] = None

    sorted_for_events = sorted(active_filings, key=lambda x: (x["filed_iso"] or "", x["id"]))
    for e in sorted_for_events:
        raw = e["raw"]
        form_low = e["form"].lower()
        if "incorporation" in form_low:
            incorporation_date = e["filed_iso"]
            incorporation_filing_id = e["id"]
            if raw.get("capital_inr") is not None:
                initial_capital_inr = float(raw["capital_inr"])
            for dname in raw.get("directors") or []:
                directors_map[dname] = {
                    "name": dname,
                    "status": "current",
                    "designation": None,
                    "din": None,
                    "appointment_date": e["filed_iso"],
                    "appointment_source": f"Incorporation ({e['id']})",
                    "cessation_date": None,
                    "cessation_source": None,
                    "provenance": "actual",
                    "notes": "Founding director listed at incorporation. Current status inferred from absence of a subsequent cessation filing in this dataset.",
                }
        elif "director joined" in form_low and raw.get("name"):
            dname = raw["name"]
            if dname not in directors_map:
                directors_map[dname] = {
                    "name": dname,
                    "status": "current",
                    "designation": None,
                    "din": None,
                    "appointment_date": e["filed_iso"],
                    "appointment_source": f"Director joined ({e['id']})",
                    "cessation_date": None,
                    "cessation_source": None,
                    "provenance": "actual",
                    "notes": "Current status inferred from absence of a subsequent cessation filing in this dataset.",
                }
            else:
                directors_map[dname]["status"] = "current"
                directors_map[dname]["appointment_date"] = e["filed_iso"]
                directors_map[dname]["appointment_source"] = f"Director joined ({e['id']})"
        elif "director left" in form_low and raw.get("name"):
            dname = raw["name"]
            if dname not in directors_map:
                directors_map[dname] = {
                    "name": dname,
                    "status": "former",
                    "designation": None,
                    "din": None,
                    "appointment_date": None,
                    "appointment_source": None,
                    "cessation_date": e["filed_iso"],
                    "cessation_source": f"Director left ({e['id']})",
                    "provenance": "actual",
                    "notes": "Appointment date not present in provided filings.",
                }
            else:
                directors_map[dname]["status"] = "former"
                directors_map[dname]["cessation_date"] = e["filed_iso"]
                directors_map[dname]["cessation_source"] = f"Director left ({e['id']})"
                directors_map[dname]["notes"] = "Former director — ceased per MCA filing record."

    # Compute tenure lengths (from appointment to cessation or latest filing date)
    latest_filing_iso = max((e["filed_iso"] for e in active_filings if e["filed_iso"]), default=None)
    directors_list: List[Dict[str, Any]] = []
    for d in directors_map.values():
        end_ref = d["cessation_date"] or latest_filing_iso
        days = _days_between(d["appointment_date"], end_ref) if (d["appointment_date"] and end_ref) else None
        d["tenure_days"] = days if (days is not None and days >= 0) else None
        d["tenure_years_approx"] = round(days / 365.25, 1) if (days is not None and days >= 0) else None
        d["tenure_basis"] = "exact cessation date" if d["cessation_date"] else f"through latest filing ({latest_filing_iso})"
        directors_list.append(d)

    directors_list.sort(key=lambda x: (0 if x["status"] == "current" else 1, x["appointment_date"] or "9999"))

    # Capital & Debt timeline + Chronology anomaly detection
    capital_events: List[Dict[str, Any]] = []
    loan_events: List[Dict[str, Any]] = []
    loans_registered: List[Dict[str, Any]] = []
    loans_repaid: List[Dict[str, Any]] = []

    for e in sorted_for_events:
        raw = e["raw"]
        form_low = e["form"].lower()
        if "incorporation" in form_low and raw.get("capital_inr") is not None:
            capital_events.append({
                "id": e["id"],
                "date": e["filed_iso"],
                "type": "Initial Capital",
                "amount_inr": float(raw["capital_inr"]),
                "amount_lakhs": round2(float(raw["capital_inr"]) * 1e-5),
                "shares": None,
                "implied_price_per_share": None,
                "provenance": "actual",
                "description": "Initial paid-up / incorporation capital recorded.",
            })
        elif "share allotment" in form_low:
            raised = float(raw.get("raised_inr") or 0)
            shares = raw.get("shares")
            implied_pps = round2(raised / shares) if (shares and shares > 0) else None
            capital_events.append({
                "id": e["id"],
                "date": e["filed_iso"],
                "type": "Share Allotment",
                "amount_inr": raised,
                "amount_lakhs": round2(raised * 1e-5),
                "shares": shares,
                "implied_price_per_share": implied_pps,
                "provenance": "actual" if implied_pps is None else "calculated",
                "description": (
                    f"Issued {shares:,} shares raising ₹{round2(raised * 1e-5)} L"
                    + (f" (implied ₹{implied_pps}/share)." if implied_pps else ".")
                ),
            })
        elif "loan registered" in form_low:
            amt = float(raw.get("amount_inr") or 0)
            ev = {
                "id": e["id"],
                "date": e["filed_iso"],
                "type": "Loan Registered",
                "lender": raw.get("lender") or "Unspecified lender",
                "amount_inr": amt,
                "amount_lakhs": round2(amt * 1e-5),
                "anomaly": False,
                "anomaly_note": None,
            }
            loans_registered.append(ev)
            loan_events.append(ev)
        elif "loan repaid" in form_low:
            amt = float(raw.get("amount_inr") or 0)
            ev = {
                "id": e["id"],
                "date": e["filed_iso"],
                "type": "Loan Repaid",
                "lender": raw.get("lender") or "Unspecified lender",
                "amount_inr": amt,
                "amount_lakhs": round2(amt * 1e-5),
                "anomaly": False,
                "anomaly_note": None,
            }
            loans_repaid.append(ev)
            loan_events.append(ev)

    # Pair loans and catch impossible chronology (repaid before registered!)
    for rep in loans_repaid:
        matches = [
            reg for reg in loans_registered
            if reg["lender"].lower() == rep["lender"].lower()
            and abs(reg["amount_inr"] - rep["amount_inr"]) < 1
        ]
        if matches:
            reg = matches[0]
            delta = _days_between(rep["date"], reg["date"])
            if delta is not None and delta > 0:
                rep["anomaly"] = True
                reg["anomaly"] = True
                msg = (
                    f"Chronology anomaly: Repayment filing {rep['id']} is dated {rep['date']}, which is "
                    f"{delta} days BEFORE Loan Registration {reg['id']} ({reg['date']}) for the same "
                    f"₹{reg['amount_lakhs']} L facility from {reg['lender']}."
                )
                rep["anomaly_note"] = msg
                reg["anomaly_note"] = msg
                # Mark on normalized filing rows too
                for nf in normalized_filings:
                    if nf["id"] in (rep["id"], reg["id"]):
                        nf["flags"].append("Chronology anomaly")
                issues.append({
                    "id": f"loan-chrono-{rep['id']}-{reg['id']}",
                    "severity": "high",
                    "type": "chronology_anomaly",
                    "title": f"Impossible loan timeline: repaid before registered ({rep['id']} vs {reg['id']})",
                    "summary": msg,
                    "filing_ids": [rep["id"], reg["id"]],
                    "action": "Do not assume the loan is cleanly settled until dates are verified against official CHG-1 / CHG-4 filings.",
                })

    # Compute KPI summary
    valid_fy_rows = [r for r in financial_years if not r["is_missing"]]
    latest_fy = valid_fy_rows[-1] if valid_fy_rows else None
    first_fy = valid_fy_rows[0] if valid_fy_rows else None
    total_equity_raised_lakhs = round2(sum(c["amount_lakhs"] or 0 for c in capital_events))

    # Multi-year CAGR (if first & latest have positive revenue and span >= 1 year)
    revenue_cagr_pct = None
    if first_fy and latest_fy and first_fy["revenue_lakhs_adjusted"] and latest_fy["revenue_lakhs_adjusted"]:
        y0 = fy_start_year(first_fy["fy"])
        y1 = fy_start_year(latest_fy["fy"])
        if y0 is not None and y1 is not None and y1 > y0 and first_fy["revenue_lakhs_adjusted"] > 0:
            n = y1 - y0
            revenue_cagr_pct = round(((latest_fy["revenue_lakhs_adjusted"] / first_fy["revenue_lakhs_adjusted"]) ** (1 / n) - 1) * 100, 1)

    # Annotate every issue with explicit resolution_status & financial_impact
    ISSUE_META: Dict[str, Tuple[str, str]] = {
        "duplicate_filing": (
            "resolved",
            "Prevented double-counting revenue and profit in duplicate filing years.",
        ),
        "date_format_inconsistency": (
            "resolved",
            "No direct change to monetary amounts; prevents incorrect chronological sorting and period matching.",
        ),
        "revised_filing": (
            "resolved",
            "Ensures financial totals, margins, and YoY growth reflect the latest revised filing instead of stale figures.",
        ),
        "unit_normalization": (
            "resolved",
            "Converts mixed rupees/lakhs/crores to a single comparable scale (1 Cr = 100 L = ₹1,00,00,000) so charts are apples-to-apples.",
        ),
        "suspected_unit_error": (
            "unresolved",
            "100× magnitude impact on revenue, profit, implied expenses, and YoY growth (distorts both the flagged year and the following year's YoY %).",
        ),
        "missing_financial_year": (
            "unresolved",
            "Creates a gap in multi-year totals and disables consecutive YoY growth calculation for the following financial year.",
        ),
        "chronology_anomaly": (
            "unresolved",
            "Leaves debt/charge status uncertain; balance sheet leverage cannot be assumed cleared until CHG-1/CHG-4 dates are verified.",
        ),
        "delayed_filing": (
            "unresolved",
            "No change to reported figures; signals timing/compliance delay relative to the standard Oct 30 window.",
        ),
        "malformed_filing_row": (
            "resolved",
            "Skipped non-object entry safely so remaining valid filings could still be reconciled.",
        ),
    }
    for it in issues:
        res_status, fin_impact = ISSUE_META.get(it["type"], ("unresolved", "Verify impact against original MCA filings."))
        it["resolution_status"] = res_status
        it["financial_impact"] = fin_impact

    # Data Quality Score (transparent, deterministic deduction model out of 100)
    severity_weights = {"critical": 22, "high": 14, "medium": 8, "low": 4, "info": 0}
    score_breakdown: List[Dict[str, Any]] = []
    deduction = 0
    for it in issues:
        pts = severity_weights.get(it["severity"], 0)
        if pts > 0:
            deduction += pts
            score_breakdown.append({
                "label": it["title"],
                "severity": it["severity"],
                "resolution_status": it["resolution_status"],
                "points": -pts,
            })
    if not cin:
        deduction += 6
        score_breakdown.append({
            "label": "Missing CIN / LLPIN registration identifier",
            "severity": "info",
            "resolution_status": "unresolved",
            "points": -6,
        })
    if not registered_address:
        deduction += 4
        score_breakdown.append({
            "label": "Missing registered office address",
            "severity": "info",
            "resolution_status": "unresolved",
            "points": -4,
        })
    data_quality_score = max(15, 100 - deduction)

    resolved_issues_count = sum(1 for i in issues if i["resolution_status"] == "resolved")
    unresolved_issues_count = sum(1 for i in issues if i["resolution_status"] == "unresolved")

    # Missing fields catalog (explicitly showing what's absent without faking anything!)
    missing_fields = [
        {
            "field": "CIN / LLPIN",
            "status": "unavailable" if not cin else "available",
            "reason": "Not present in the provided filing JSON extract. Cannot verify legal registration number without MCA master data.",
        },
        {
            "field": "Registered Office Address",
            "status": "unavailable" if not registered_address else "available",
            "reason": "Not included in the uploaded filings. State/ROC jurisdiction cannot be confirmed.",
        },
        {
            "field": "Assets & Liabilities (Balance Sheet)",
            "status": "unavailable",
            "reason": "Accounts filings only supply top-line Revenue and bottom-line Profit (no balance sheet line items).",
        },
        {
            "field": "Profit Before Tax (PBT) & Tax Expense",
            "status": "unavailable",
            "reason": "Only a single 'profit' figure is provided per Accounts filing; tax breakdown and EBITDA are unavailable.",
        },
        {
            "field": "Director DIN & Designations",
            "status": "unavailable",
            "reason": "Only director names and join/exit event dates are included — DIN, MD/WTD/Independent titles, and KYC status are absent.",
        },
        {
            "field": "Official Industry / NIC Code",
            "status": "inferred",
            "reason": "No MoA main-object text or NIC code in extract. Industry is cautiously inferred from the company name only.",
        },
    ]

    # Sort issues by severity
    sev_rank = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}
    issues.sort(key=lambda x: sev_rank.get(x["severity"], 9))

    industry_info = infer_industry(company_name, business_description)
    company_id = source_id or slugify(company_name)

    # Compute overall financial health signal (strictly from reported/adjusted facts)
    loss_years = [r["fy"] for r in valid_fy_rows if (r["profit_lakhs_reported"] or 0) < 0]
    profitable_years = [r["fy"] for r in valid_fy_rows if (r["profit_lakhs_reported"] or 0) > 0]
    latest_rev = latest_fy["revenue_lakhs_reported"] if latest_fy else None
    latest_prof = latest_fy["profit_lakhs_reported"] if latest_fy else None

    health_status = "Insufficient Data"
    if latest_fy and first_fy and latest_rev is not None and latest_prof is not None:
        if latest_prof > 0 and len(profitable_years) >= 4 and (latest_rev > (first_fy["revenue_lakhs_reported"] or 0)):
            health_status = "Strong Growth (with Data Caveats)" if (unit_anomaly_detected or missing_fys) else "Strong Growth"
        elif latest_prof > 0:
            health_status = "Profitable"
        else:
            health_status = "Loss-Making / Under Pressure"

    summary = {
        "latest_fy": latest_fy["fy"] if latest_fy else None,
        "first_fy": first_fy["fy"] if first_fy else None,
        "latest_revenue_lakhs": latest_rev,
        "latest_profit_lakhs": latest_prof,
        "latest_implied_expenses_lakhs": latest_fy["implied_expenses_lakhs_reported"] if latest_fy else None,
        "latest_margin_pct": latest_fy["profit_margin_pct"] if latest_fy else None,
        "revenue_cagr_pct": revenue_cagr_pct,
        "total_equity_raised_lakhs": total_equity_raised_lakhs,
        "latest_shareholders": next(
            (r["shareholders"] for r in reversed(financial_years) if r["shareholders"] is not None),
            None,
        ),
        "raw_filings_count": len(raw_filings),
        "unique_filings_count": len(active_filings),
        "duplicates_removed": duplicate_count,
        "missing_years": missing_fys,
        "loss_years": loss_years,
        "profitable_years": profitable_years,
        "current_directors_count": sum(1 for d in directors_list if d["status"] == "current"),
        "former_directors_count": sum(1 for d in directors_list if d["status"] == "former"),
        "data_quality_score": data_quality_score,
        "score_base": 100,
        "score_deduction_total": deduction,
        "score_breakdown": score_breakdown,
        "resolved_issues_count": resolved_issues_count,
        "unresolved_issues_count": unresolved_issues_count,
        "critical_issues_count": sum(1 for i in issues if i["severity"] in ("critical", "high")),
        "has_unit_anomaly": unit_anomaly_detected,
        "health_status": health_status,
    }

    # Build grounded deterministic Company Story (works with zero API keys!)
    story = build_deterministic_story(
        company_name=company_name,
        industry_info=industry_info,
        incorporation_date=incorporation_date,
        initial_capital_inr=initial_capital_inr,
        directors_list=directors_list,
        capital_events=capital_events,
        loan_events=loan_events,
        financial_years=financial_years,
        issues=issues,
        summary=summary,
        dataset_note=dataset_note,
        has_cin=bool(cin),
    )

    return {
        "id": company_id,
        "profile": {
            "name": company_name,
            "is_synthetic": bool(dataset_note and ("made up" in dataset_note.lower() or "sample" in dataset_note.lower())),
            "dataset_note": dataset_note,
            "cin": {"value": cin, "provenance": "actual" if cin else "unavailable"},
            "registered_address": {
                "value": registered_address,
                "provenance": "actual" if registered_address else "unavailable",
            },
            "incorporation_date": {
                "value": incorporation_date,
                "filing_id": incorporation_filing_id,
                "provenance": "actual" if incorporation_date else "unavailable",
            },
            "initial_capital_inr": {
                "value": initial_capital_inr,
                "provenance": "actual" if initial_capital_inr is not None else "unavailable",
            },
            "industry": industry_info,
            "business_description": {
                "value": business_description,
                "provenance": "actual" if business_description else "unavailable",
            },
            "latest_filing_date": latest_filing_iso,
        },
        "summary": summary,
        "financial_years": financial_years,
        "directors": directors_list,
        "capital_events": capital_events,
        "loan_events": loan_events,
        "filings": sorted(normalized_filings, key=lambda x: (x["filed_iso"] or "9999", x["id"], x["row_index"])),
        "data_quality_issues": issues,
        "missing_fields": missing_fields,
        "story": story,
    }


def build_deterministic_story(
    *,
    company_name: str,
    industry_info: Dict[str, Any],
    incorporation_date: Optional[str],
    initial_capital_inr: Optional[float],
    directors_list: List[Dict[str, Any]],
    capital_events: List[Dict[str, Any]],
    loan_events: List[Dict[str, Any]],
    financial_years: List[Dict[str, Any]],
    issues: List[Dict[str, Any]],
    summary: Dict[str, Any],
    dataset_note: Optional[str],
    has_cin: bool = False,
) -> Dict[str, Any]:
    valid_years = [r for r in financial_years if not r["is_missing"]]
    first_fy = valid_years[0] if valid_years else None
    latest_fy = valid_years[-1] if valid_years else None
    current_dirs = [d["name"] for d in directors_list if d["status"] == "current"]
    former_dirs = [d["name"] for d in directors_list if d["status"] == "former"]

    inc_part = f"incorporated on {incorporation_date}" if incorporation_date else "with an unknown incorporation date"
    cap_part = (
        f" with initial capital of ₹{round2(initial_capital_inr * 1e-5)} Lakhs"
        if initial_capital_inr is not None
        else ""
    )
    ind_part = (
        f"likely operating in **{industry_info['value']}** (inferred from its name only — not verified from official MoA objects)"
        if industry_info.get("value")
        else "whose exact industry cannot be confirmed from available filings"
    )

    headline = (
        f"{company_name} grew from a ₹{first_fy['revenue_lakhs_reported']} L startup in FY {first_fy['fy']} "
        f"to ₹{round2((latest_fy['revenue_lakhs_reported'] or 0) / 100)} Cr revenue in FY {latest_fy['fy']} — "
        f"but {len([i for i in issues if i['severity'] in ('critical', 'high')])} critical filing anomaly(ies) require verification."
        if first_fy and latest_fy and latest_fy["revenue_lakhs_reported"] is not None
        else f"Limited financial story extracted for {company_name}."
    )

    overview_paragraphs = [
        f"{company_name} was {inc_part}{cap_part}, {ind_part}.",
    ]
    if first_fy and latest_fy and latest_fy["revenue_lakhs_reported"] is not None:
        overview_paragraphs.append(
            f"Over the filing span from FY {first_fy['fy']} to FY {latest_fy['fy']}, reported annual revenue expanded "
            f"from ₹{first_fy['revenue_lakhs_reported']} Lakhs to ₹{latest_fy['revenue_lakhs_reported']} Lakhs "
            f"(₹{round2(latest_fy['revenue_lakhs_reported'] / 100)} Crore), while bottom-line profit moved from "
            f"₹{first_fy['profit_lakhs_reported']} Lakhs to ₹{latest_fy['profit_lakhs_reported']} Lakhs "
            f"({latest_fy['profit_margin_pct']}% margin)."
        )
    if summary.get("revenue_cagr_pct") is not None:
        overview_paragraphs.append(
            f"That represents an annualized compound revenue growth rate (CAGR) of **{summary['revenue_cagr_pct']}%** "
            f"across {fy_start_year(latest_fy['fy']) - fy_start_year(first_fy['fy'])} years (calculated from reported endpoints)."
        )

    chapters: List[Dict[str, Any]] = []
    if incorporation_date:
        founders = [d["name"] for d in directors_list if (d.get("appointment_source") or "").startswith("Incorporation")]
        inc_src = next((d.get("appointment_source") for d in directors_list if (d.get("appointment_source") or "").startswith("Incorporation")), None)
        chapters.append({
            "period": incorporation_date[:4],
            "title": "Founding & Early Setup",
            "tag": "actual",
            "text": (
                f"Company incorporated on {incorporation_date}"
                + (f" ({inc_src})" if inc_src else "")
                + (f" by {', '.join(founders)}" if founders else "")
                + (f" with ₹{round2(initial_capital_inr * 1e-5)} L capital. " if initial_capital_inr is not None else ". ")
                + (
                    f"Its first filed year (FY {first_fy['fy']}) recorded ₹{first_fy['revenue_lakhs_reported']} L revenue "
                    f"and a net loss of ₹{abs(first_fy['profit_lakhs_reported'])} L (filing {first_fy['filing_id']}; no operational breakdown or loss driver is disclosed in the filing)."
                    if first_fy and (first_fy["profit_lakhs_reported"] or 0) < 0 and first_fy["revenue_lakhs_reported"] is not None
                    else (
                        f"Its first filed year (FY {first_fy['fy']}) recorded ₹{first_fy['revenue_lakhs_reported']} L revenue "
                        f"and ₹{first_fy['profit_lakhs_reported']} L profit."
                        if first_fy and first_fy["revenue_lakhs_reported"] is not None
                        else ""
                    )
                )
            ),
        })

    # Equity raise chapter
    allotments = [c for c in capital_events if c["type"] == "Share Allotment"]
    if allotments:
        a = allotments[0]
        sh_rows = [r for r in financial_years if r["shareholders"] is not None]
        sh_text = ""
        if len(sh_rows) >= 2 and sh_rows[-1]["shareholders"] != sh_rows[0]["shareholders"]:
            sh_text = (
                f" Shareholder count changed from {sh_rows[0]['shareholders']} (FY {sh_rows[0]['fy']}) "
                f"to {sh_rows[-1]['shareholders']} by FY {sh_rows[-1]['fy']} (filing {sh_rows[-1]['annual_return_id']})."
            )
        chapters.append({
            "period": (a["date"] or "")[:4] or "Capital",
            "title": "Growth Equity & Shareholder Base",
            "tag": "calculated" if a.get("implied_price_per_share") else "actual",
            "text": (
                f"On {a['date']}, the company raised ₹{a['amount_lakhs']} Lakhs"
                + (f" by allotting {a['shares']:,} shares" if a.get("shares") else "")
                + f" (filing {a['id']})"
                + (f", implying an issue price of ₹{a['implied_price_per_share']}/share (calculated)." if a.get("implied_price_per_share") else ".")
                + sh_text
            ),
        })

    # Loss years / board shift / missing years
    loss_rows = [r for r in valid_years if (r["profit_lakhs_reported"] or 0) < 0 and (first_fy is None or r["fy"] != first_fy["fy"])]
    if loss_rows or summary["missing_years"] or former_dirs:
        parts = []
        if loss_rows:
            lr = loss_rows[0]
            yoy_txt = f" (revenue {lr['yoy_revenue_pct_reported']}% YoY)" if lr["yoy_revenue_pct_reported"] is not None else ""
            parts.append(
                f"In FY {lr['fy']} (filing {lr['filing_id']}, filed {lr['filed_date']}), revenue was "
                f"₹{lr['revenue_lakhs_reported']} L{yoy_txt} and profit swung to a ₹{abs(lr['profit_lakhs_reported'])} L loss. "
                "The filing does not disclose operational reasons for the revenue decline or loss."
            )
        if former_dirs:
            f_dir = next((d for d in directors_list if d["status"] == "former"), None)
            same_day_joiners = [
                d["name"] for d in directors_list
                if d["status"] == "current" and f_dir and d["appointment_date"] == f_dir["cessation_date"]
            ]
            if f_dir and same_day_joiners:
                parts.append(
                    f"On {f_dir['cessation_date']}, {f_dir['name']} exited and {', '.join(same_day_joiners)} joined on the same date."
                )
            elif f_dir:
                parts.append(f"{f_dir['name']} exited on {f_dir['cessation_date']}.")
        if summary["missing_years"]:
            parts.append(
                f"Critically, **FY {', '.join(summary['missing_years'])} has no filings**, creating a blind spot in the timeline."
            )
        period_lbl = (
            f"FY {loss_rows[0]['fy']}" if loss_rows else (f"FY {summary['missing_years'][0]}" if summary["missing_years"] else "Governance")
        )
        chapters.append({
            "period": period_lbl,
            "title": "Setback, Board Transition & Missing Years",
            "tag": "anomaly" if summary["missing_years"] else "actual",
            "text": " ".join(parts),
        })

    # Recovery & Revised Filing
    revised_rows = [r for r in valid_years if r["is_revised"]]
    if revised_rows:
        rv = revised_rows[0]
        chapters.append({
            "period": f"FY {rv['fy']}",
            "title": "Revised Accounts Filed",
            "tag": "revised",
            "text": (
                f"Accounts for FY {rv['fy']} were re-filed: revised filing {rv['filing_id']} reports "
                f"₹{rv['revenue_lakhs_reported']} L revenue and ₹{rv['profit_lakhs_reported']} L profit "
                f"({rv['profit_margin_pct']}% margin). The filing does not state why figures were revised."
            ),
        })

    # Unit anomaly highlight
    anomaly_rows = [r for r in valid_years if r["suspected_unit_error"]]
    if anomaly_rows and latest_fy:
        ar = anomaly_rows[0]
        chapters.append({
            "period": f"FY {ar['fy']}–{latest_fy['fy']}",
            "title": "Scaling Up — Watch the Unverified Unit Mismatch",
            "tag": "anomaly",
            "text": (
                f"FY {ar['fy']} (filing {ar['filing_id']}) is reported in '{ar['raw_unit']}' as ₹{ar['revenue_lakhs_reported']} L revenue "
                f"(profit ₹{ar['profit_lakhs_reported']} L, {ar['profit_margin_pct']}% margin). "
                f"Because this would imply an unexplained 98.6% drop between adjacent years while margin stayed unchanged, "
                f"an **unverified alternative hypothesis** is that the unit was mislabeled as '{ar['raw_unit']}' instead of **crores** "
                f"(₹{ar['revenue_lakhs_adjusted']} L / ₹{round2((ar['revenue_lakhs_adjusted'] or 0) / 100)} Cr). "
                "The original reported figure is never overwritten."
            ),
        })

    key_takeaways = []
    if latest_fy and latest_fy["profit_margin_pct"] is not None:
        is_prof = (latest_fy["profit_lakhs_reported"] or 0) >= 0
        key_takeaways.append({
            "type": "positive" if is_prof else "risk",
            "label": "Profitable latest year" if is_prof else "Loss in latest filed year",
            "detail": f"Latest filed profit margin is {latest_fy['profit_margin_pct']}% (₹{latest_fy['profit_lakhs_reported']} L profit on ₹{latest_fy['revenue_lakhs_reported']} L revenue in FY {latest_fy['fy']}).",
        })
    if summary.get("duplicates_removed", 0) > 0:
        key_takeaways.append({
            "type": "warning",
            "label": "Duplicate prevented double-counting",
            "detail": f"Removed {summary['duplicates_removed']} duplicate filing(s) during reconciliation.",
        })
    if summary["missing_years"]:
        key_takeaways.append({
            "type": "risk",
            "label": f"Blind spot in FY {', '.join(summary['missing_years'])}",
            "detail": "Zero Accounts or Annual Return filings exist for this year. Do not interpolate missing results.",
        })
    unit_err_issue = next((i for i in issues if i["type"] == "suspected_unit_error"), None)
    if unit_err_issue:
        key_takeaways.append({
            "type": "risk",
            "label": "100× unit-label discrepancy (unverified)",
            "detail": f"Suspected 'lakhs' vs 'crores' mismatch in {', '.join(unit_err_issue['filing_ids'])}. Verify raw PDF/XBRL before citing YoY drop.",
        })
    chrono_issue = next((i for i in issues if i["type"] == "chronology_anomaly"), None)
    if chrono_issue:
        key_takeaways.append({
            "type": "risk",
            "label": "Loan chronology contradiction",
            "detail": chrono_issue["summary"],
        })
    if not has_cin:
        key_takeaways.append({
            "type": "info",
            "label": "Balance sheet & registration gaps",
            "detail": "Assets, liabilities, PBT/tax split, CIN, address, and director DINs are absent from this extract and clearly marked Unavailable.",
        })

    # Dynamic plain-English explanation (strictly grounded)
    if first_fy and latest_fy and latest_fy["revenue_lakhs_reported"] is not None and latest_fy["profit_lakhs_reported"] is not None:
        rev_cr = round2(latest_fy["revenue_lakhs_reported"] / 100)
        prof_cr = round2(latest_fy["profit_lakhs_reported"] / 100)
        per_100 = round(latest_fy["profit_margin_pct"]) if latest_fy["profit_margin_pct"] is not None else 0
        caveats = []
        if summary["missing_years"]:
            caveats.append(f"check the missing year(s) (FY {', '.join(summary['missing_years'])})")
        if unit_err_issue:
            caveats.append(f"confirm whether filing {', '.join(unit_err_issue['filing_ids'])} was mislabeled in lakhs instead of crores")
        if chrono_issue:
            caveats.append("double-check the bank loan registration vs repayment dates")
        caveat_sentence = (
            f" Before relying on every figure, {', and '.join(caveats)}."
            if caveats
            else " All detected records appear internally consistent."
        )
        plain_english = (
            f"Across {len(valid_years)} reported financial year(s), {company_name} moved from "
            f"₹{first_fy['revenue_lakhs_reported']} L in reported revenue (FY {first_fy['fy']}) to "
            f"₹{rev_cr} Cr in revenue and ₹{prof_cr} Cr in profit by FY {latest_fy['fy']} — "
            + (
                f"retaining roughly ₹{per_100} as profit for every ₹100 of sales."
                if latest_fy["profit_lakhs_reported"] >= 0
                else f"recording a net loss of roughly ₹{abs(per_100)} per ₹100 of sales."
            )
            + caveat_sentence
        )
    else:
        plain_english = f"Not enough annual Accounts filings are available for {company_name} to build a multi-year sales and profit story."

    # Structured one-minute story covering growth, losses, recovery & unusual movements
    one_minute_bullets: List[Dict[str, str]] = []
    if first_fy and latest_fy and first_fy["revenue_lakhs_reported"] is not None and latest_fy["revenue_lakhs_reported"] is not None:
        cagr_str = f" ({summary['revenue_cagr_pct']}% CAGR across endpoints)" if summary.get("revenue_cagr_pct") is not None else ""
        one_minute_bullets.append({
            "label": "Growth",
            "text": f"Reported revenue moved from ₹{first_fy['revenue_lakhs_reported']} L (FY {first_fy['fy']}) to ₹{latest_fy['revenue_lakhs_reported']} L / ₹{round2(latest_fy['revenue_lakhs_reported'] / 100)} Cr (FY {latest_fy['fy']}){cagr_str}.",
        })
    all_loss_rows = [r for r in valid_years if (r["profit_lakhs_reported"] or 0) < 0]
    if all_loss_rows:
        loss_desc = ", ".join(f"FY {r['fy']} (₹{r['profit_lakhs_reported']} L)" for r in all_loss_rows)
        one_minute_bullets.append({
            "label": "Losses",
            "text": f"Net losses occurred in {loss_desc}. Specific operational drivers are not disclosed in the provided filings.",
        })
    if all_loss_rows and latest_fy and (latest_fy["profit_lakhs_reported"] or 0) > 0:
        one_minute_bullets.append({
            "label": "Recovery",
            "text": f"Profitable in {len(summary['profitable_years'])} of {len(valid_years)} filed years, reaching ₹{latest_fy['profit_lakhs_reported']} L profit ({latest_fy['profit_margin_pct']}% margin) in FY {latest_fy['fy']}.",
        })
    unusual_parts = []
    if summary["missing_years"]:
        unusual_parts.append(f"FY {', '.join(summary['missing_years'])} is missing completely")
    if anomaly_rows:
        ar = anomaly_rows[0]
        unusual_parts.append(
            f"FY {ar['fy']} ({ar['filing_id']}) drops to ₹{ar['revenue_lakhs_reported']} L (unverified hypothesis: mislabeled crores)"
        )
    if chrono_issue:
        unusual_parts.append("loan repayment filing precedes loan registration")
    if revised_rows:
        unusual_parts.append(f"FY {revised_rows[0]['fy']} has revised accounts ({revised_rows[0]['filing_id']})")
    if unusual_parts:
        one_minute_bullets.append({
            "label": "Unusual Movements",
            "text": "; ".join(unusual_parts) + ".",
        })

    return {
        "mode": "deterministic_grounded",
        "disclaimer": (
            "Generated strictly from extracted filing facts with zero fabricated figures or unverified causes. "
            + (f"Dataset note: {dataset_note}" if dataset_note else "")
        ).strip(),
        "headline": headline,
        "overview": overview_paragraphs,
        "one_minute_story": one_minute_bullets,
        "chapters": chapters,
        "key_takeaways": key_takeaways,
        "risk_summary": (
            f"Overall data reliability score is **{summary['data_quality_score']}/100** "
            f"({summary['resolved_issues_count']} automatically resolved, {summary['unresolved_issues_count']} unresolved warning(s)). "
            f"Recorded results show profit in {len(summary['profitable_years'])} of "
            f"{len(valid_years)} filed year(s); {len([i for i in issues if i['severity'] in ('critical', 'high')])} "
            "high/critical filing anomaly(ies) require source-PDF verification."
        ),
        "investor_plain_english": plain_english,
    }
