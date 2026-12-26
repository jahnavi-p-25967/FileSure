# FileSure — Company Financial Story Dashboard

An audit-grade, mobile-responsive full-stack dashboard that transforms raw **Ministry of Corporate Affairs (MCA)** filing JSON into a clear, plain-English **Company Financial Story** with automatic data-quality forensics and zero hallucinated values.

---

## Key Features

- **Searchable Company Lookup** — Search by company name, CIN, or LLPIN, plus **Upload JSON** to analyze *any* MCA filing extract live.
- **Forensic Data Reconciliation** — Automatically detects and transparently handles:
  1. **Duplicate filings with mixed date formats** (`S1081` appearing as both `29/10/2019` and `2019-10-29`).
  2. **Mixed monetary units** (`rupees`, `lakhs`, `crores`) normalized to a toggleable `₹ L` / `₹ Cr` baseline.
  3. **Revised accounts superseding originals** (`S1171` revised replaces `S1166` for FY 2021-22 while keeping the original in the audit trail).
  4. **Missing financial year gaps** (`FY 2020-21` has zero filings — charts break honestly instead of interpolating).
  5. **Suspected 100× unit-label anomalies** (`FY 2023-24 / S1239` labeled `lakhs` at `8.91` — interactive **Compare Crores Fix** toggle lets users inspect both views without mutating raw data).
  6. **Impossible chronology** (`S1190` loan repayment dated `2019-06-30`, 204 days *before* `S1102` loan registration on `2020-01-20`).
  7. **Delayed filing windows** (`S1129` filed Jan 2021).
- **Explicit Provenance Badges** — Every metric is tagged **Actual**, **Calculated**, **Inferred**, **Revised**, **Anomaly**, or **Not in extract**.
- **AI-Assisted Company Story + Q&A** — Plain-English narrative, chapter timeline, risk summary, and interactive "Ask the Filings" Q&A. Works 100% locally via the deterministic fact-grounded engine, and automatically upgrades to **Gemini AI** when `GEMINI_API_KEY` is supplied.
- **Directors & Management** — Separates current vs. former directors, calculates observed tenure, and never invents missing DINs or designations.
- **Complete Filing Ledger** — Search, filter by category/status, and expand any row to inspect the original raw JSON.
- **Mobile-First Responsive UI** — Clean institutional fintech layout that works smoothly on phones, tablets, and laptops.

---

## Architecture

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons (`frontend/`)
- **Backend**: Python FastAPI, Pydantic, HTTPX (`backend/`)
- **Dual-Mode Resilience**: Frontend connects live to the FastAPI backend via `VITE_API_URL` (or Vite dev proxy). If the backend is offline or deployed as a static demo, the exact same deterministic TypeScript reconciliation engine keeps the dashboard interactive with zero broken screens.

---

## Local Development

### 1. Start the Backend (FastAPI)
```bash
cd backend
python -m pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
Run backend verification tests:
```bash
pytest backend/tests/test_parser.py -v
```

### 2. Start the Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Public Deployment (Free Tier Friendly)

### Backend → Render
1. Push `filesure-dashboard/` to a GitHub repository.
2. On [Render](https://render.com), click **New → Blueprint** and select the repo (`render.yaml` is pre-configured).
3. *(Optional)* Add `GEMINI_API_KEY` in Render environment variables to enable live Gemini story synthesis.
4. Copy the live backend URL (e.g. `https://filesure-story-api.onrender.com`).

### Frontend → Vercel
1. On [Vercel](https://vercel.com), import the same GitHub repo.
2. Set **Root Directory** to `frontend`.
3. Add environment variable: `VITE_API_URL = https://filesure-story-api.onrender.com`.
4. Deploy! (`frontend/vercel.json` handles SPA routing automatically.)
