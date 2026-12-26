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
