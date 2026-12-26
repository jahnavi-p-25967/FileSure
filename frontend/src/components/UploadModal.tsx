import React, { useState } from 'react';
import { FileUp, Loader2, X } from 'lucide-react';
import type { RawMcaDataset } from '../types/mca';

interface Props {
  open: boolean;
  onClose: () => void;
  onAnalyze: (dataset: RawMcaDataset) => Promise<void>;
}

const SAMPLE_PLACEHOLDER = `{
  "company": "Example Tech Private Limited",
  "filings": [
    { "id": "E101", "form": "Incorporation", "filed": "2020-04-01", "financial_year": null, "directors": ["Asha Nair"], "capital_inr": 500000 },
    { "id": "E102", "form": "Accounts", "filed": "2021-10-25", "financial_year": "2020-21", "unit": "lakhs", "revenue": 42.5, "profit": 5.2 }
  ]
}`;

export const UploadModal: React.FC<Props> = ({ open, onClose, onAnalyze }) => {
  const [jsonText, setJsonText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const parseAndSubmit = async (text: string) => {
    setError(null);
    if (!text.trim()) {
      setError('Please paste JSON text or choose a .json file before analyzing.');
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (syntaxErr) {
      const detail = syntaxErr instanceof Error ? syntaxErr.message : 'Check commas, quotes, and brackets.';
      setError(`Malformed JSON syntax: ${detail}`);
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setError('JSON must be an object with a "company" name and a "filings" array.');
      return;
    }
    const ds = parsed as RawMcaDataset;
    if (!Array.isArray(ds.filings) || ds.filings.length === 0) {
      setError('The "filings" array is missing or empty. Provide at least one filing record.');
      return;
    }
    if (ds.filings.length > 5000) {
      setError(`Dataset has ${ds.filings.length.toLocaleString('en-IN')} rows. Maximum supported per upload is 5,000 rows.`);
      return;
    }
    setLoading(true);
    try {
      await onAnalyze(ds);
      setJsonText('');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not analyze dataset.');
    } finally {
      setLoading(false);
    }
  };

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setJsonText(content);
      setError(null);
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-elevated animate-fade-in">
        <div className="flex items-center justify-between border-b border-navy-800 bg-navy-900 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-white">
              <FileUp className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-white">Analyze Custom MCA Filing JSON</h3>
              <p className="text-xs text-slate-300">Drop a .json file or paste raw filing records below.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 py-5 text-center transition hover:border-brand-400 hover:bg-brand-50/40">
            <FileUp className="h-6 w-6 text-brand-500" />
            <span className="mt-1.5 text-sm font-semibold text-slate-800">Choose an MCA JSON file</span>
            <span className="text-xs text-slate-500">or paste JSON directly into the box below</span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
          </label>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Raw MCA JSON</label>
              <button
                type="button"
                onClick={() => {
                  setJsonText(SAMPLE_PLACEHOLDER);
                  setError(null);
                }}
                className="text-xs font-semibold text-brand-600 hover:underline"
              >
                Load tiny example
              </button>
            </div>
            <textarea
              value={jsonText}
              onChange={(e) => {
                setJsonText(e.target.value);
                setError(null);
              }}
              rows={8}
              placeholder={SAMPLE_PLACEHOLDER}
              className="w-full rounded-xl border border-slate-200 bg-navy-950 p-3 font-mono text-xs text-accent-200 placeholder:text-slate-500 focus:border-brand-500 focus:outline-none"
            />
          </div>

          {error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={loading || !jsonText.trim()}
              onClick={() => parseAndSubmit(jsonText)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Run Reconciliation &amp; Story
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
