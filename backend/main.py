"""FastAPI backend for FileSure – Company Financial Story Dashboard."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ai_story import generate_ai_story
from parser import analyze_company_dataset, slugify

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"

app = FastAPI(
    title="FileSure – Company Financial Story API",
    description="Transforms raw MCA corporate filings into reconciled financial analytics, data-quality audits, and plain-English company stories.",
    version="1.0.0",
)

# Configure CORS cleanly for local dev and deployed frontends
allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "*")
allowed_origins = (
    ["*"]
    if allowed_origins_env.strip() == "*"
    else [o.strip() for o in allowed_origins_env.split(",") if o.strip()]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory store pre-seeded with datasets from backend/data/*.json
COMPANIES_STORE: Dict[str, Dict[str, Any]] = {}


def load_seed_datasets() -> None:
    if not DATA_DIR.exists():
        return
    for path in sorted(DATA_DIR.glob("*.json")):
        with path.open("r", encoding="utf-8") as fh:
            raw = json.load(fh)
        analyzed = analyze_company_dataset(raw)
        COMPANIES_STORE[analyzed["id"]] = analyzed


load_seed_datasets()


class AnalyzeRequest(BaseModel):
    dataset: Dict[str, Any] = Field(..., description="Raw MCA JSON object containing 'company' and 'filings'.")
    save: bool = Field(default=False, description="Optionally persist in server memory during this session.")


class AskQuestionRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=500)


@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    return {
        "status": "ok",
        "companies_loaded": len(COMPANIES_STORE),
        "ai_provider": "gemini" if bool(os.getenv("GEMINI_API_KEY")) else "deterministic_grounded",
    }


@app.get("/api/companies")
def list_companies(q: Optional[str] = Query(default=None, description="Search by company name, CIN, or LLPIN")) -> Dict[str, Any]:
    items: List[Dict[str, Any]] = []
    query_norm = (q or "").strip().lower()

    for cid, data in COMPANIES_STORE.items():
        name = data["profile"]["name"]
        cin_val = data["profile"]["cin"]["value"] or ""
        if query_norm and query_norm not in name.lower() and query_norm not in cin_val.lower() and query_norm not in cid.lower():
            continue
        items.append({
            "id": cid,
            "name": name,
            "cin": data["profile"]["cin"],
            "industry": data["profile"]["industry"],
            "is_synthetic": data["profile"]["is_synthetic"],
            "latest_fy": data["summary"]["latest_fy"],
            "latest_revenue_lakhs": data["summary"]["latest_revenue_lakhs"],
            "latest_profit_lakhs": data["summary"]["latest_profit_lakhs"],
            "data_quality_score": data["summary"]["data_quality_score"],
            "filings_count": data["summary"]["unique_filings_count"],
        })

    return {"count": len(items), "companies": items}


@app.get("/api/companies/{company_id}")
def get_company(company_id: str) -> Dict[str, Any]:
    if company_id not in COMPANIES_STORE:
        raise HTTPException(status_code=404, detail=f"Company '{company_id}' not found.")
    return COMPANIES_STORE[company_id]


@app.post("/api/companies/analyze")
def analyze_custom_company(payload: AnalyzeRequest) -> Dict[str, Any]:
    raw = payload.dataset
    if not isinstance(raw, dict) or not isinstance(raw.get("filings"), list):
        raise HTTPException(
            status_code=400,
            detail="Invalid MCA JSON format. Expected an object with a 'filings' array.",
        )
    if len(raw["filings"]) == 0:
        raise HTTPException(
            status_code=400,
            detail="The 'filings' array is empty. Provide at least one filing record to analyze.",
        )
    if len(raw["filings"]) > 5000:
        raise HTTPException(
            status_code=413,
            detail="Maximum supported filing history size is 5,000 rows per upload. Please split larger extracts.",
        )
    cid = slugify(raw.get("company") or "custom-company")
    analyzed = analyze_company_dataset(raw, source_id=cid)
    if payload.save:
        COMPANIES_STORE[cid] = analyzed
    return analyzed


@app.post("/api/companies/{company_id}/story")
async def generate_story_endpoint(company_id: str) -> Dict[str, Any]:
    if company_id not in COMPANIES_STORE:
        raise HTTPException(status_code=404, detail=f"Company '{company_id}' not found.")
    return await generate_ai_story(COMPANIES_STORE[company_id])


@app.post("/api/companies/{company_id}/ask")
async def ask_company_question(company_id: str, payload: AskQuestionRequest) -> Dict[str, Any]:
    if company_id not in COMPANIES_STORE:
        raise HTTPException(status_code=404, detail=f"Company '{company_id}' not found.")
    return await generate_ai_story(COMPANIES_STORE[company_id], question=payload.question)
