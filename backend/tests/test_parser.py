"""Unit tests verifying MCA reconciliation, anomaly detection, and zero hallucination rules."""

import json
from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from parser import analyze_company_dataset  # noqa: E402


def _load_tarangini():
    with (BACKEND_DIR / "data" / "tarangini_packaging.json").open("r", encoding="utf-8") as fh:
        return json.load(fh)


def test_deduplication_and_date_normalization():
    result = analyze_company_dataset(_load_tarangini())
    assert result["summary"]["raw_filings_count"] == 19
    assert result["summary"]["duplicates_removed"] == 1
    assert result["summary"]["unique_filings_count"] == 18

    s1081_rows = [f for f in result["filings"] if f["id"] == "S1081"]
    assert len(s1081_rows) == 2
    assert {r["status"] for r in s1081_rows} == {"active", "duplicate"}
    assert all(r["filed_iso"] == "2019-10-29" for r in s1081_rows)


def test_unit_normalization_and_revised_filing():
    result = analyze_company_dataset(_load_tarangini())
    by_fy = {r["fy"]: r for r in result["financial_years"]}

    # FY 2016-17 in rupees -> lakhs
    assert by_fy["2016-17"]["revenue_lakhs_reported"] == 18.4
    assert by_fy["2016-17"]["profit_lakhs_reported"] == -3.1
    assert by_fy["2016-17"]["implied_expenses_lakhs_reported"] == 21.5

    # FY 2021-22 uses revised S1171, not S1166
    assert by_fy["2021-22"]["filing_id"] == "S1171"
    assert by_fy["2021-22"]["is_revised"] is True
    assert by_fy["2021-22"]["revenue_lakhs_reported"] == 412.9
    assert by_fy["2021-22"]["profit_lakhs_reported"] == 29.8

    s1166 = next(f for f in result["filings"] if f["id"] == "S1166")
    assert s1166["status"] == "superseded"

    # FY 2022-23 in crores -> lakhs
    assert by_fy["2022-23"]["revenue_lakhs_reported"] == 638.0
    assert by_fy["2022-23"]["profit_lakhs_reported"] == 54.0

    # FY 2024-25 in lakhs
    assert by_fy["2024-25"]["revenue_lakhs_reported"] == 1124.6
    assert by_fy["2024-25"]["profit_lakhs_reported"] == 102.3


def test_missing_fy_2020_21_detected():
    result = analyze_company_dataset(_load_tarangini())
    assert "2020-21" in result["summary"]["missing_years"]
    fy_2021 = next(r for r in result["financial_years"] if r["fy"] == "2020-21")
    assert fy_2021["is_missing"] is True
    assert fy_2021["revenue_lakhs_reported"] is None


def test_fy_2023_24_suspected_unit_error():
    result = analyze_company_dataset(_load_tarangini())
    fy23 = next(r for r in result["financial_years"] if r["fy"] == "2023-24")
    assert fy23["suspected_unit_error"] is True
    assert fy23["revenue_lakhs_reported"] == 8.91
    assert fy23["revenue_lakhs_adjusted"] == 891.0
    assert fy23["profit_lakhs_adjusted"] == 77.0


def test_loan_chronology_anomaly_detected():
    result = analyze_company_dataset(_load_tarangini())
    types = {i["type"] for i in result["data_quality_issues"]}
    assert "chronology_anomaly" in types
    loan_issue = next(i for i in result["data_quality_issues"] if i["type"] == "chronology_anomaly")
    assert set(loan_issue["filing_ids"]) == {"S1102", "S1190"}


def test_directors_grounding_never_invents_fields():
    result = analyze_company_dataset(_load_tarangini())
    dirs = {d["name"]: d for d in result["directors"]}
    assert set(dirs.keys()) == {"Meera Joshi", "Arvind Rao", "Farah Khan"}
    assert dirs["Meera Joshi"]["status"] == "current"
    assert dirs["Farah Khan"]["status"] == "current"
    assert dirs["Arvind Rao"]["status"] == "former"
    assert dirs["Arvind Rao"]["cessation_date"] == "2020-12-02"
    assert dirs["Farah Khan"]["appointment_date"] == "2020-12-02"
    # Never invent DINs or designations
    for d in dirs.values():
        assert d["din"] is None
        assert d["designation"] is None


def test_missing_profile_fields_marked_unavailable():
    result = analyze_company_dataset(_load_tarangini())
    assert result["profile"]["cin"]["provenance"] == "unavailable"
    assert result["profile"]["registered_address"]["provenance"] == "unavailable"
    assert result["profile"]["industry"]["provenance"] == "inferred"
    assert result["profile"]["industry"]["value"] == "Packaging & Containers"


def test_score_breakdown_and_resolution_status():
    result = analyze_company_dataset(_load_tarangini())
    s = result["summary"]
    assert s["score_base"] == 100
    assert s["score_deduction_total"] == sum(abs(x["points"]) for x in s["score_breakdown"])
    assert s["data_quality_score"] == max(15, 100 - s["score_deduction_total"])
    assert s["resolved_issues_count"] > 0
    assert s["unresolved_issues_count"] > 0
    for issue in result["data_quality_issues"]:
        assert issue["resolution_status"] in ("resolved", "unresolved", "informational")
        assert isinstance(issue["financial_impact"], str) and len(issue["financial_impact"]) > 10


def test_one_minute_story_has_all_key_sections():
    result = analyze_company_dataset(_load_tarangini())
    labels = {b["label"] for b in result["story"]["one_minute_story"]}
    assert {"Growth", "Losses", "Recovery", "Unusual Movements"} <= labels


def test_malformed_and_missing_financial_values_do_not_crash():
    raw = {
        "company": "Edge Case Ltd",
        "filings": [
            "not-an-object",
            {"id": "E1", "form": "Accounts", "filed": "2023-10-10", "financial_year": "2022-23", "unit": "lakhs", "revenue": "N/A", "profit": None},
            {"id": "E2", "form": "Accounts", "filed": "bad-date", "financial_year": "2023-24", "unit": "lakhs", "revenue": 100, "profit": 10},
        ],
    }
    res = analyze_company_dataset(raw)
    assert res["profile"]["name"] == "Edge Case Ltd"
    assert any(i["type"] == "malformed_filing_row" for i in res["data_quality_issues"])
    by_fy = {r["fy"]: r for r in res["financial_years"]}
    assert by_fy["2022-23"]["revenue_lakhs_reported"] is None
    assert by_fy["2023-24"]["revenue_lakhs_reported"] == 100.0


def test_large_filing_history_and_many_duplicates():
    filings = [
        {"id": f"F{i}", "form": "Accounts", "filed": f"{2000 + (i % 20)}-10-01", "financial_year": f"{1999 + (i % 20)}-{str((i % 20)).zfill(2)}", "unit": "lakhs", "revenue": 100 + i, "profit": 10}
        for i in range(600)
    ]
    # Add 40 exact duplicates of first filing
    filings.extend([dict(filings[0]) for _ in range(40)])
    res = analyze_company_dataset({"company": "Big History Co", "filings": filings})
    assert res["summary"]["raw_filings_count"] == 640
    assert res["summary"]["duplicates_removed"] == 40
    dup_issues = [i for i in res["data_quality_issues"] if i["type"] == "duplicate_filing"]
    # Capped cleanly so audit stays readable (25 individual + 1 collapsed summary)
    assert len(dup_issues) == 26
