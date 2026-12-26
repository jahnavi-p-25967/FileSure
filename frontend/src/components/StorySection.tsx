import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Info,
  Loader2,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { CompanyAnalysis } from '../types/mca';
import { askCompanyQuestion } from '../lib/api';
import { renderMarkdownBold } from '../lib/format';
import { ProvenanceBadge } from './ProvenanceBadge';

const RichText: React.FC<{ text: string; className?: string }> = ({ text, className }) => (
  <span className={className}>
    {renderMarkdownBold(text).map((seg, i) =>
      seg.bold ? (
        <strong key={i} className="font-semibold text-navy-900">
          {seg.text}
        </strong>
      ) : (
        <React.Fragment key={i}>{seg.text}</React.Fragment>
      )
    )}
  </span>
);

const QUICK_QUESTIONS = [
  'Why did FY 2023-24 drop so sharply?',
  'What happened to FY 2020-21?',
  'Explain the bank loan date issue',
  'Who are the current vs former directors?',
  'Are assets and liabilities available?',
  'Explain the revised 2021-22 filing',
];

export const StorySection: React.FC<{ data: CompanyAnalysis }> = ({ data }) => {
  const { story } = data;
  const [tab, setTab] = useState<'summary' | 'chapters' | 'takeaways' | 'ask'>('summary');
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: string; mode: string; note?: string }>>([]);

  const submitQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setQuestion('');
    try {
      const res = await askCompanyQuestion(data, trimmed);
      setQaHistory((prev) => [{ q: trimmed, a: res.answer, mode: res.mode, note: res.note }, ...prev]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-card">
      {/* Header */}
      <div className="border-b border-slate-100 bg-gradient-to-r from-navy-50 via-white to-accent-50/60 px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-navy-900 to-brand-500 text-white shadow-sm">
              <Sparkles className="h-5 w-5 text-accent-200" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-navy-900">AI-Assisted Company Financial Story</h2>
                <span className="rounded-full border border-accent-200 bg-accent-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-700">
                  {story.mode === 'gemini_grounded' ? 'Gemini Grounded' : 'Fact-Grounded Engine'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                Complex MCA filings translated into plain English — strictly backed by extracted Filing IDs.
              </p>
            </div>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="mt-4 flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Story views">
          {[
            { id: 'summary', label: 'Plain-English Story', icon: BookOpen },
            { id: 'chapters', label: `Chapters (${story.chapters.length})`, icon: Sparkles },
            { id: 'takeaways', label: `Insights & Risks (${story.key_takeaways.length})`, icon: ShieldAlert },
            { id: 'ask', label: 'Ask the Filings', icon: MessageSquare },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-navy-100 hover:bg-navy-50 hover:text-navy-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div className="p-5 sm:p-6 animate-fade-in">
        {tab === 'summary' && (
          <div className="space-y-5">
            {/* Executive Navy Headline Banner */}
            <div className="rounded-xl bg-gradient-to-r from-navy-900 to-navy-800 p-4 text-white shadow-sm sm:p-5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-accent-200">Executive Headline</p>
              <p className="mt-1.5 font-display text-base font-bold leading-snug text-white sm:text-lg">{story.headline}</p>
            </div>

            {story.one_minute_story && story.one_minute_story.length > 0 && (
              <div className="rounded-xl border border-navy-100 bg-navy-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-navy-800">
                    The 1-Minute Financial Story
                  </p>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Growth • Losses • Recovery • Anomalies
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {story.one_minute_story.map((b) => {
                    const style =
                      b.label === 'Growth'
                        ? { border: 'border-l-brand-500', label: 'text-brand-700' }
                        : b.label === 'Losses'
                        ? { border: 'border-l-rose-500', label: 'text-rose-700' }
                        : b.label === 'Recovery'
                        ? { border: 'border-l-accent-500', label: 'text-accent-700' }
                        : { border: 'border-l-amber-500', label: 'text-amber-800' };
                    return (
                      <div
                        key={b.label}
                        className={`rounded-xl border border-slate-200/90 border-l-4 ${style.border} bg-white p-3.5 shadow-card transition hover:shadow-card-hover`}
                      >
                        <p className={`text-[11px] font-bold uppercase tracking-wider ${style.label}`}>{b.label}</p>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{b.text}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-3 text-sm leading-relaxed text-slate-700">
              {story.overview.map((p, idx) => (
                <p key={idx}>
                  <RichText text={p} />
                </p>
              ))}
            </div>

            <div className="rounded-xl border border-accent-200 bg-accent-50/70 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-accent-700">
                Explain Like I&rsquo;m New to Finance
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-navy-900">{story.investor_plain_english}</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
              <strong className="text-navy-900">AI Transparency &amp; Verification Note: </strong>
              <RichText text={story.risk_summary} /> Operational causes behind losses, revenue changes, or revisions are never invented if absent from filings.
            </div>
          </div>
        )}

        {tab === 'chapters' && (
          <div className="relative space-y-4 pl-6 before:absolute before:left-[9px] before:top-2 before:h-[calc(100%-16px)] before:w-0.5 before:bg-navy-100">
            {story.chapters.map((ch, idx) => (
              <div key={idx} className="relative rounded-xl border border-slate-200/90 bg-navy-50/30 p-4 transition hover:border-brand-200 hover:bg-white hover:shadow-card">
                <span
                  className={`absolute -left-[22px] top-5 h-3.5 w-3.5 rounded-full border-2 border-white shadow-sm ${
                    ch.tag === 'anomaly'
                      ? 'bg-rose-500'
                      : ch.tag === 'revised'
                      ? 'bg-indigo-500'
                      : ch.tag === 'calculated'
                      ? 'bg-brand-500'
                      : 'bg-accent-500'
                  }`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-navy-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">{ch.period}</span>
                    <h3 className="text-sm font-bold text-navy-900">{ch.title}</h3>
                  </div>
                  <ProvenanceBadge type={ch.tag} compact />
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                  <RichText text={ch.text} />
                </p>
              </div>
            ))}
          </div>
        )}

        {tab === 'takeaways' && (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {story.key_takeaways.map((item, idx) => {
              const style =
                item.type === 'positive'
                  ? { wrap: 'border-accent-200 bg-accent-50/60', icon: CheckCircle2, ic: 'text-accent-600' }
                  : item.type === 'warning'
                  ? { wrap: 'border-amber-200 bg-amber-50/60', icon: AlertTriangle, ic: 'text-amber-600' }
                  : item.type === 'risk'
                  ? { wrap: 'border-rose-200 bg-rose-50/60', icon: ShieldAlert, ic: 'text-rose-600' }
                  : { wrap: 'border-navy-100 bg-navy-50/60', icon: Info, ic: 'text-brand-600' };
              const Icon = style.icon;
              return (
                <div key={idx} className={`flex items-start gap-3 rounded-xl border p-4 transition hover:shadow-card ${style.wrap}`}>
                  <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.ic}`} />
                  <div>
                    <h4 className="text-sm font-bold text-navy-900">{item.label}</h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-700">{item.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'ask' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600">
              Ask anything about {data.profile.name}&rsquo;s filings. Answers are strictly grounded in extracted JSON records — no guesses or hallucinated numbers.
            </p>

            {/* Quick chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submitQuestion(q)}
                  disabled={loading}
                  className="rounded-full border border-navy-100 bg-navy-50/70 px-3 py-1.5 text-xs font-medium text-navy-800 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            {/* Input form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitQuestion(question);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about revenue, anomalies, directors, loan dates..."
                className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm text-navy-900 focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/15"
              />
              <button
                type="submit"
                disabled={loading || !question.trim()}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600 disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span className="hidden sm:inline">Ask</span>
              </button>
            </form>

            {/* Q&A history */}
            <div className="space-y-3">
              {qaHistory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-navy-50/30 py-8 text-center text-xs text-slate-500">
                  Click a suggested question above or type your own to query the reconciled filings.
                </div>
              ) : (
                qaHistory.map((item, idx) => (
                  <div key={idx} className="space-y-2 rounded-xl border border-navy-100 bg-navy-50/40 p-4">
                    <p className="text-xs font-bold text-navy-900">Q: {item.q}</p>
                    <p className="text-sm leading-relaxed text-slate-700">
                      <RichText text={item.a} />
                    </p>
                    {item.note && <p className="text-[11px] text-slate-500">{item.note}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Footnote disclaimer */}
        <p className="mt-5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">{story.disclaimer}</p>
      </div>
    </section>
  );
};
