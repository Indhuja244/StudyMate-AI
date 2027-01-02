import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Lightbulb,
  Loader2,
  NotebookPen,
} from 'lucide-react';
import {
  fetchPdfDocuments,
  generateNotesApi,
  type ApiPdfDocument,
} from '../services/api';
import { generateSampleNotes } from '../data/sampleData';
import type { StructuredNote } from '../types';
import { RobotMascot } from './RobotMascot';

function noteToMarkdown(note: StructuredNote): string {
  return `# ${note.topic}
Subject: ${note.subject}

## Introduction
${note.introduction}

## Key Definitions
${note.definitions.map((d) => `- **${d.term}:** ${d.definition}`).join('\n')}

## Important Concepts
${note.coreConcepts.map((c) => `### ${c.title}\n${c.summary}`).join('\n\n')}

## Key Points
${note.keyPoints.map((p) => `- ${p}`).join('\n')}

## Real-World Examples
${note.realWorldExamples.map((e) => `- ${e}`).join('\n')}

## Advantages & Disadvantages
### Advantages
${note.prosAndCons.advantages.map((a) => `- ${a}`).join('\n')}

### Disadvantages
${note.prosAndCons.disadvantages.map((d) => `- ${d}`).join('\n')}

## Conclusion
${note.conclusion}

## Important Exam Questions
${note.examQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}
`;
}

export function NotesGeneratorView() {
  const [sourceMode, setSourceMode] = useState<'topic' | 'pdf'>('topic');
  const [topic, setTopic] = useState('CPU Scheduling Algorithms');
  const [subject, setSubject] = useState('Computer Science');
  const [documents, setDocuments] = useState<ApiPdfDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState('');

  const [note, setNote] = useState<StructuredNote>(() =>
    generateSampleNotes('CPU Scheduling Algorithms', 'Computer Science')
  );
  const [isSampleShown, setIsSampleShown] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const generateAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchPdfDocuments()
      .then((docs) => {
        if (!mounted) return;
        setDocuments(docs);
        if (docs.length > 0) setSelectedDocId(docs[0].id);
      })
      .catch(() => {
        // leave empty if unreachable
      });
    return () => {
      mounted = false;
      generateAbortRef.current?.abort();
    };
  }, []);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);

    if (sourceMode === 'topic' && !topic.trim()) {
      setError('Please enter a topic title.');
      return;
    }
    if (sourceMode === 'pdf' && !selectedDocId) {
      setError('Please select a PDF document.');
      return;
    }

    generateAbortRef.current?.abort();
    const controller = new AbortController();
    generateAbortRef.current = controller;

    setLoading(true);
    try {
      const selectedDoc = documents.find((d) => d.id === selectedDocId);
      const generated = await generateNotesApi(
        {
          topic: sourceMode === 'topic' ? topic.trim() : selectedDoc?.name || '',
          subject: sourceMode === 'topic' ? subject : selectedDoc?.subject || subject,
          documentId: sourceMode === 'pdf' ? selectedDocId : undefined,
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setNote(generated);
      setIsSampleShown(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(
        err instanceof Error ? err.message : 'Unable to generate notes right now.'
      );
    } finally {
      if (generateAbortRef.current === controller) {
        generateAbortRef.current = null;
        setLoading(false);
      }
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(noteToMarkdown(note));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleExport = () => {
    const content = noteToMarkdown(note);
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${note.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-notes.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 studymate-enter">
      <div className="rounded-3xl studymate-card-amber p-5 sm:p-6 flex items-center gap-4">
        <RobotMascot
          size="sm"
          mood={loading ? 'thinking' : !isSampleShown ? 'happy' : 'idle'}
          className="shrink-0"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <NotebookPen className="w-4 h-4 text-[#9E1C3C] dark:text-[#F2D2A9] shrink-0" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#FAF5F2]">
              Notes Generator
            </h1>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-[#D5C5C9]">
            Generate exam-ready academic notes with definitions, examples, pros &amp; cons, and practice questions — from any topic or uploaded PDF.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleGenerate}
        className="rounded-3xl studymate-glass p-5 sm:p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setSourceMode('topic')}
            className={`group p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all hover:-translate-y-0.5 cursor-pointer ${
              sourceMode === 'topic'
                ? 'studymate-card-crimson border-rose-300 dark:border-[#F2D2A9]/40'
                : 'border-slate-200 dark:border-[#F2D2A9]/14 hover:bg-slate-50 dark:hover:bg-white/[0.04]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  sourceMode === 'topic' ? 'studymate-btn-primary' : 'studymate-icon-orb'
                }`}
              >
                <BookOpen className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
                  From topic
                </p>
                <p className="text-xs text-slate-500 dark:text-[#BFAFB4] truncate">
                  Structured notes on any subject
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#F2D2A9]/80 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </button>

          <button
            type="button"
            onClick={() => setSourceMode('pdf')}
            className={`group p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all hover:-translate-y-0.5 cursor-pointer ${
              sourceMode === 'pdf'
                ? 'studymate-card-crimson border-rose-300 dark:border-[#F2D2A9]/40'
                : 'border-slate-200 dark:border-[#F2D2A9]/14 hover:bg-slate-50 dark:hover:bg-white/[0.04]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  sourceMode === 'pdf' ? 'studymate-btn-primary' : 'studymate-icon-orb'
                }`}
              >
                <FileText className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
                  From PDF material
                </p>
                <p className="text-xs text-slate-500 dark:text-[#BFAFB4] truncate">
                  Summarize uploaded lecture notes
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#F2D2A9]/80 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          {sourceMode === 'topic' ? (
            <>
              <div className="md:col-span-6 space-y-1.5">
                <label
                  htmlFor="note-topic"
                  className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
                >
                  Topic title
                </label>
                <input
                  id="note-topic"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Database Normalization (1NF–3NF)"
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                />
              </div>

              <div className="md:col-span-3 space-y-1.5">
                <label
                  htmlFor="note-subject"
                  className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
                >
                  Subject
                </label>
                <select
                  id="note-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                >
                  <option>Computer Science</option>
                  <option>Biology</option>
                  <option>Economics</option>
                  <option>Physics</option>
                  <option>Chemistry</option>
                  <option>Mathematics</option>
                  <option>History</option>
                </select>
              </div>
            </>
          ) : (
            <div className="md:col-span-9 space-y-1.5">
              <label
                htmlFor="note-pdf"
                className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
              >
                Study document
              </label>
              <select
                id="note-pdf"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
              >
                {documents.length === 0 ? (
                  <option value="">No PDFs uploaded yet</option>
                ) : (
                  documents.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.pages} pages)
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="md:col-span-3 h-10 px-4 inline-flex items-center justify-center gap-2 rounded-full studymate-btn-primary text-sm font-medium cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loading ? 'Generating...' : 'Generate Notes'}</span>
          </button>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-500/10 p-3.5 text-sm text-red-700 dark:text-red-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </form>

      {/* Rendered note sheet */}
      <article className="rounded-3xl studymate-glass overflow-hidden">
        <div className="p-6 border-b border-slate-100 dark:border-[#F5DAC3]/12 bg-rose-50/40 dark:bg-white/[0.03] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <span className="w-10 h-10 rounded-full studymate-btn-primary flex items-center justify-center shrink-0 mt-0.5">
              <BookOpen className="w-4.5 h-4.5" />
            </span>
            <div>
              <p className="text-xs font-medium text-[#9E1C3C] dark:text-[#F2D2A9]">
                {note.subject} · {isSampleShown ? 'Starter template' : 'Generated by StudyMate AI'}
              </p>
              <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-[#FAF5F2]">
                {note.topic}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="h-9 px-4 inline-flex items-center gap-1.5 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .md</span>
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6 text-sm leading-relaxed text-slate-700 dark:text-[#EAD8D4]">
          <section className="space-y-1.5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
              Introduction
            </h3>
            <p>{note.introduction}</p>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
              Key Definitions
            </h3>
            <dl className="divide-y divide-slate-100 dark:divide-[#F5DAC3]/10 border border-slate-100 dark:border-[#F5DAC3]/12 rounded-2xl">
              {note.definitions.map((d) => (
                <div key={d.term} className="p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                  <dt className="font-semibold text-slate-900 dark:text-[#FAF5F2]">
                    {d.term}
                  </dt>
                  <dd className="sm:col-span-2">{d.definition}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
              Important Concepts
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {note.coreConcepts.map((c, idx) => (
                <div
                  key={c.title}
                  className={`p-5 rounded-3xl flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-all ${
                    idx === 0
                      ? 'studymate-card-explore'
                      : idx === 1
                      ? 'studymate-card-crimson'
                      : 'studymate-glass'
                  }`}
                >
                  <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                    <Lightbulb className="w-4 h-4" />
                  </span>
                  <div className="space-y-1.5">
                    <p className="font-semibold text-slate-900 dark:text-[#FAF5F2]">
                      {c.title}
                    </p>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-[#C5B3B8]">
                      {c.summary}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="space-y-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
                Key Points
              </h3>
              <ul className="list-disc pl-5 space-y-1.5">
                {note.keyPoints.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            </section>
            <section className="space-y-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
                Real-World Examples
              </h3>
              <ul className="list-disc pl-5 space-y-1.5">
                {note.realWorldExamples.map((ex) => (
                  <li key={ex}>{ex}</li>
                ))}
              </ul>
            </section>
          </div>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-slate-100 dark:border-[#F5DAC3]/10">
            <div className="space-y-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
                Advantages
              </h3>
              <ul className="list-disc pl-5 space-y-1">
                {note.prosAndCons.advantages.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
                Disadvantages
              </h3>
              <ul className="list-disc pl-5 space-y-1">
                {note.prosAndCons.disadvantages.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          </section>

          <section className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-[#F5DAC3]/10">
            <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
              Short Conclusion
            </h3>
            <p>{note.conclusion}</p>
          </section>

          <section className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#F5DAC3]/10">
            <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
              Important Exam Questions
            </h3>
            <ol className="list-decimal pl-5 space-y-1.5">
              {note.examQuestions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
          </section>
        </div>
      </article>
    </div>
  );
}
