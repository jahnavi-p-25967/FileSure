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
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setError('Invalid JSON syntax. Please check commas, quotes, and brackets.');
      return;
    }
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray((parsed as RawMcaDataset).filings) ||
      (parsed as RawMcaDataset).filings.length === 0
    ) {
      setError("JSON must be an object containing a non-empty 'filings' array.");
      return;
    }
    setLoading(true);
    try {
      await onAnalyze(parsed as RawMcaDataset);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-elevated animate-fade-in">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <FileUp className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Analyze Custom MCA Filing JSON</h3>
              <p className="text-xs text-slate-500">Drop a `.json` file or paste raw filing records below.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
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
              className="w-full rounded-xl border border-slate-200 bg-slate-900 p-3 font-mono text-xs text-emerald-300 placeholder:text-slate-500 focus:border-brand-500 focus:outline-none"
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
