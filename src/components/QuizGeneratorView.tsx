import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  HelpCircle,
  Loader2,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  fetchPdfDocuments,
  generateQuizApi,
  type ApiPdfDocument,
} from '../services/api';
import type {
  DifficultyLevel,
  QuizFormat,
  QuizQuestion,
  QuizResultRecord,
} from '../types';
import { RobotMascot } from './RobotMascot';

const DIFFICULTIES: DifficultyLevel[] = ['Easy', 'Medium', 'Hard'];
const FORMATS: Array<{ value: QuizFormat; label: string }> = [
  { value: 'mcq', label: 'Multiple Choice' },
  { value: 'true_false', label: 'True / False' },
  { value: 'multi_select', label: 'Multiple Answer' },
];
const LANGUAGES = [
  'English',
  'Spanish',
  'French',
  'German',
  'Hindi',
  'Japanese',
  'Chinese',
  'Arabic',
];

function getCorrectSet(q: QuizQuestion): number[] {
  if (q.type === 'multi_select' && Array.isArray(q.correctIndices) && q.correctIndices.length > 0) {
    return [...new Set(q.correctIndices)].sort((a, b) => a - b);
  }
  return [q.correctIndex];
}

function isQuestionCorrect(q: QuizQuestion, selectedIndices: number[] | undefined): boolean {
  if (!selectedIndices || selectedIndices.length === 0) return false;
  const expected = getCorrectSet(q);
  const actual = [...new Set(selectedIndices)].sort((a, b) => a - b);
  if (expected.length !== actual.length) return false;
  return expected.every((val, i) => val === actual[i]);
}

function formatFormatLabel(fmt?: QuizFormat): string {
  if (fmt === 'true_false') return 'True / False';
  if (fmt === 'multi_select') return 'Multiple Answer';
  return 'Multiple Choice';
}

interface QuizGeneratorViewProps {
  quizResults: QuizResultRecord[];
  onSaveQuizResult: (result: Omit<QuizResultRecord, 'id' | 'createdAt'>) => void;
}

export function QuizGeneratorView({
  quizResults,
  onSaveQuizResult,
}: QuizGeneratorViewProps) {
  const [sourceMode, setSourceMode] = useState<'topic' | 'pdf'>('topic');
  const [topic, setTopic] = useState('Algorithms & Data Structures');
  const [subtopic, setSubtopic] = useState('');
  const [subject, setSubject] = useState('Computer Science');
  const [documents, setDocuments] = useState<ApiPdfDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Medium');
  const [format, setFormat] = useState<QuizFormat>('mcq');
  const [language, setLanguage] = useState('English');
  const [count, setCount] = useState<number>(5);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Active quiz state
  const [quizMeta, setQuizMeta] = useState<{
    title: string;
    topic: string;
    subtopic?: string;
    subject: string;
    difficulty: DifficultyLevel;
    format: QuizFormat;
    language: string;
  } | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [confirmingSubmit, setConfirmingSubmit] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // History panel state
  const [showSummary, setShowSummary] = useState(false);
  const [reviewingAttemptId, setReviewingAttemptId] = useState<string | null>(null);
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
        // leave empty quietly if unreachable initially
      });
    return () => {
      mounted = false;
      generateAbortRef.current?.abort();
    };
  }, []);

  const escapeCsvCell = (value: string | number): string => {
    const raw = String(value);
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const handleExportCsv = () => {
    if (quizResults.length === 0) return;
    const header = [
      'Topic',
      'Subject',
      'Difficulty',
      'Format',
      'Language',
      'Score',
      'Total',
      'Percentage',
      'Date',
    ];
    const rows = quizResults.map((res) => {
      const pct = res.total > 0 ? Math.round((res.score / res.total) * 100) : 0;
      return [
        res.topic,
        res.subject,
        res.difficulty,
        formatFormatLabel(res.format),
        res.language || 'English',
        res.score,
        res.total,
        `${pct}%`,
        res.createdAt,
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = [header.map(escapeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'studymate-quiz-history.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleGenerate = async (e?: FormEvent) => {
    e?.preventDefault();
    if (loading) return;
    setError(null);

    if (sourceMode === 'topic' && !topic.trim()) {
      setError('Please enter a topic for your quiz.');
      return;
    }
    if (sourceMode === 'pdf' && !selectedDocId) {
      setError('Please select a PDF document from your library.');
      return;
    }

    generateAbortRef.current?.abort();
    const controller = new AbortController();
    generateAbortRef.current = controller;

    setLoading(true);
    try {
      const selectedDoc = documents.find((d) => d.id === selectedDocId);
      const res = await generateQuizApi(
        {
          topic: sourceMode === 'topic' ? topic.trim() : selectedDoc?.name || '',
          subtopic: subtopic.trim() || undefined,
          subject: sourceMode === 'topic' ? subject : selectedDoc?.subject || subject,
          difficulty,
          format,
          language,
          count,
          documentId: sourceMode === 'pdf' ? selectedDocId : undefined,
        },
        controller.signal
      );

      if (controller.signal.aborted) return;

      const resolvedFormat: QuizFormat = res.format ?? format;
      setQuizMeta({
        title: res.subtopic ? `${res.topic} — ${res.subtopic}` : res.topic,
        topic: res.topic,
        subtopic: res.subtopic,
        subject: res.subject,
        difficulty: res.difficulty,
        format: resolvedFormat,
        language: res.language || language,
      });
      setActiveQuestions(res.questions);
      setCurrentIndex(0);
      setAnswers({});
      setConfirmingSubmit(false);
      setSubmitted(false);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(
        err instanceof Error ? err.message : 'Unable to generate quiz right now.'
      );
    } finally {
      if (generateAbortRef.current === controller) {
        generateAbortRef.current = null;
        setLoading(false);
      }
    }
  };

  const handleSelectOption = (question: QuizQuestion, optionIndex: number) => {
    if (submitted) return;
    setAnswers((prev) => {
      if (question.type === 'multi_select') {
        const current = prev[question.id] ?? [];
        const exists = current.includes(optionIndex);
        const next = exists
          ? current.filter((i) => i !== optionIndex)
          : [...current, optionIndex].sort((a, b) => a - b);
        if (next.length === 0) {
          const clone = { ...prev };
          delete clone[question.id];
          return clone;
        }
        return { ...prev, [question.id]: next };
      }
      return { ...prev, [question.id]: [optionIndex] };
    });
  };

  const handleRetake = () => {
    setAnswers({});
    setCurrentIndex(0);
    setConfirmingSubmit(false);
    setSubmitted(false);
  };

  const handleConfirmSubmit = () => {
    if (submitted || activeQuestions.length === 0 || !quizMeta) return;
    setSubmitted(true);
    setConfirmingSubmit(false);

    const computedScore = activeQuestions.reduce(
      (sum, q) => sum + (isQuestionCorrect(q, answers[q.id]) ? 1 : 0),
      0
    );

    onSaveQuizResult({
      topic: quizMeta.title,
      subject: quizMeta.subject,
      difficulty: quizMeta.difficulty,
      format: quizMeta.format,
      language: quizMeta.language,
      subtopic: quizMeta.subtopic,
      score: computedScore,
      total: activeQuestions.length,
      questions: activeQuestions,
      userAnswers: answers,
    });
  };

  const { answeredCount, unansweredCount, score, pctScore, progressPct } = useMemo(() => {
    let answered = 0;
    let correct = 0;
    for (const q of activeQuestions) {
      const picked = answers[q.id];
      if ((picked?.length ?? 0) > 0) answered += 1;
      if (isQuestionCorrect(q, picked)) correct += 1;
    }
    const total = activeQuestions.length;
    return {
      answeredCount: answered,
      unansweredCount: total - answered,
      score: correct,
      pctScore: total > 0 ? Math.round((correct / total) * 100) : 0,
      progressPct: total > 0 ? Math.round(((currentIndex + 1) / total) * 100) : 0,
    };
  }, [activeQuestions, answers, currentIndex]);

  const summaryStats = useMemo(() => {
    let totalCorrect = 0;
    let totalQuestions = 0;
    const bySubject = new Map<string, { score: number; total: number }>();
    for (const r of quizResults) {
      totalCorrect += r.score;
      totalQuestions += r.total;
      const curr = bySubject.get(r.subject) ?? { score: 0, total: 0 };
      curr.score += r.score;
      curr.total += r.total;
      bySubject.set(r.subject, curr);
    }
    const avgPct =
      totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
    let bestSubject = '—';
    let bestPct = -1;
    bySubject.forEach((vals, subj) => {
      const p = vals.total > 0 ? Math.round((vals.score / vals.total) * 100) : 0;
      if (p > bestPct) {
        bestPct = p;
        bestSubject = `${subj} (${p}%)`;
      }
    });
    return { avgPct, bestSubject };
  }, [quizResults]);

  const activeQuestion = activeQuestions[currentIndex];
  const reviewedAttempt = useMemo(
    () => quizResults.find((r) => r.id === reviewingAttemptId) ?? null,
    [quizResults, reviewingAttemptId]
  );

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 studymate-enter">
      <div className="rounded-3xl studymate-card-amber p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <RobotMascot
            size="sm"
            mood={loading ? 'thinking' : submitted ? 'happy' : 'idle'}
            className="shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#9E1C3C] dark:text-[#F2D2A9] shrink-0" />
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#FAF5F2]">
                Quiz Generator
              </h1>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-[#D5C5C9]">
              Create accurate, interactive quizzes in multiple formats from any topic or your uploaded PDF materials.
            </p>
          </div>
        </div>
        {quizResults.length > 0 && (
          <span className="text-xs font-medium text-[#9E1C3C] dark:text-[#F2D2A9] tabular-nums whitespace-nowrap shrink-0">
            {quizResults.length} {quizResults.length === 1 ? 'attempt' : 'attempts'} saved
          </span>
        )}
      </div>

      {/* Controls */}
      <form
        onSubmit={handleGenerate}
        className="rounded-3xl studymate-glass p-5 sm:p-6 space-y-5"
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
                  Generate from any concept or syllabus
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
                  Grounded in your uploaded PDFs
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#F2D2A9]/80 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sourceMode === 'topic' ? (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="quiz-topic"
                  className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
                >
                  Topic
                </label>
                <input
                  id="quiz-topic"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g., Binary Search Trees"
                  className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="quiz-subject"
                  className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
                >
                  Subject
                </label>
                <select
                  id="quiz-subject"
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
                  <option>General Study</option>
                </select>
              </div>
            </>
          ) : (
            <div className="space-y-1.5 md:col-span-2">
              <label
                htmlFor="quiz-pdf"
                className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
              >
                Study document
              </label>
              <select
                id="quiz-pdf"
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

          <div className="space-y-1.5">
            <label
              htmlFor="quiz-subtopic"
              className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
            >
              Subtopic (optional)
            </label>
            <input
              id="quiz-subtopic"
              type="text"
              value={subtopic}
              onChange={(e) => setSubtopic(e.target.value)}
              placeholder="e.g., AVL Rotations & Balancing"
              className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="quiz-format"
              className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
            >
              Question format
            </label>
            <select
              id="quiz-format"
              value={format}
              onChange={(e) => setFormat(e.target.value as QuizFormat)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
            >
              {FORMATS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8] block">
              Difficulty
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-slate-100 dark:bg-[#241421] border border-transparent dark:border-[#F5DAC3]/12 h-10">
              {DIFFICULTIES.map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setDifficulty(level)}
                  className={`rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    difficulty === level
                      ? 'studymate-btn-primary'
                      : 'text-slate-600 dark:text-[#C5B3B8] hover:text-slate-900 dark:hover:text-[#FAF5F2]'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="quiz-count"
                className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
              >
                Questions
              </label>
              <select
                id="quiz-count"
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
              >
                {[3, 4, 5, 6, 8, 10, 12, 15].map((n) => (
                  <option key={n} value={n}>
                    {n} questions
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="quiz-language"
                className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
              >
                Language
              </label>
              <select
                id="quiz-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-500/10 p-3.5 text-sm text-red-700 dark:text-red-300 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">
            {quizMeta
              ? `${quizMeta.subject} · ${quizMeta.difficulty} · ${formatFormatLabel(
                  quizMeta.format
                )} · ${quizMeta.language}`
              : 'Configure options above to generate a validated quiz'}
          </p>
          <button
            type="submit"
            disabled={loading}
            className="h-10 px-5 inline-flex items-center gap-2 rounded-full studymate-btn-primary text-sm font-medium cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {loading
                ? 'Generating quiz...'
                : activeQuestions.length > 0
                ? 'Generate New Quiz'
                : 'Generate Quiz'}
            </span>
          </button>
        </div>
      </form>

      {/* Active Single-Question Quiz Runner */}
      {activeQuestions.length > 0 && quizMeta && !submitted && activeQuestion && (
        <section className="rounded-3xl studymate-glass p-5 sm:p-6 space-y-5">
          {/* Quiz Header & Progress */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2] truncate">
                  {quizMeta.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#BFAFB4] tabular-nums">
                  {quizMeta.subject} · {quizMeta.difficulty} ·{' '}
                  {formatFormatLabel(quizMeta.format)} · {quizMeta.language}
                </p>
              </div>
              <span className="text-xs font-medium text-slate-600 dark:text-[#F0AE89] tabular-nums whitespace-nowrap">
                Question {currentIndex + 1} of {activeQuestions.length}
              </span>
            </div>

            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#241421] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#B82348] to-[#F2D2A9] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Question jump indicators */}
            <div className="flex flex-wrap gap-1.5">
              {activeQuestions.map((q, idx) => {
                const hasAns = (answers[q.id]?.length ?? 0) > 0;
                const isCurr = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setConfirmingSubmit(false);
                    }}
                    aria-label={`Go to question ${idx + 1}`}
                    className={`w-7 h-7 rounded-full text-xs font-medium tabular-nums border transition-colors cursor-pointer ${
                      isCurr
                        ? 'studymate-btn-primary border-transparent'
                        : hasAns
                        ? 'border-[#A82042]/40 dark:border-[#F0AE89]/40 bg-rose-50 dark:bg-[#A82042]/20 text-[#9E1C3C] dark:text-[#F0AE89]'
                        : 'border-slate-200 dark:border-[#F5DAC3]/15 text-slate-500 dark:text-[#BFAFB4] hover:bg-slate-50 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Current Question */}
          <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-[#F5DAC3]/10">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
                {activeQuestion.question}
              </h3>
              {activeQuestion.type === 'multi_select' && (
                <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">
                  Select all answers that apply.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeQuestion.options.map((opt, oIdx) => {
                const pickedList = answers[activeQuestion.id] ?? [];
                const isPicked = pickedList.includes(oIdx);
                const isMulti = activeQuestion.type === 'multi_select';
                const letter = String.fromCharCode(65 + oIdx);

                return (
                  <button
                    key={`${activeQuestion.id}-${oIdx}`}
                    type="button"
                    onClick={() => handleSelectOption(activeQuestion, oIdx)}
                    className={`p-4 rounded-2xl border text-left text-sm transition-all hover:-translate-y-0.5 cursor-pointer flex items-center gap-3 ${
                      isPicked
                        ? 'studymate-card-crimson border-[#A82042] dark:border-[#F2D2A9]/60 text-rose-950 dark:text-[#FAF5F2] font-medium'
                        : 'border-slate-200 dark:border-[#F2D2A9]/15 bg-slate-50/50 dark:bg-white/[0.03] hover:border-rose-300 dark:hover:border-[#F2D2A9]/35 text-slate-700 dark:text-[#EAD8D4]'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 shrink-0 flex items-center justify-center text-xs font-semibold ${
                        isMulti ? 'rounded-lg' : 'rounded-full'
                      } ${
                        isPicked
                          ? 'studymate-btn-primary'
                          : 'studymate-icon-orb'
                      }`}
                    >
                      {isPicked ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : letter}
                    </span>
                    <span className="flex-1">{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Navigation & Submit */}
          {confirmingSubmit ? (
            <div className="rounded-2xl border border-slate-200 dark:border-[#F5DAC3]/18 bg-slate-50 dark:bg-white/[0.04] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-slate-700 dark:text-[#FAF5F2]">
                {unansweredCount > 0
                  ? `You have ${unansweredCount} unanswered ${
                      unansweredCount === 1 ? 'question' : 'questions'
                    }. Submit your quiz anyway?`
                  : `Ready to submit all ${activeQuestions.length} answers and view your score?`}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmingSubmit(false)}
                  className="h-9 px-3.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-700 dark:text-[#FAF5F2] cursor-pointer whitespace-nowrap"
                >
                  Keep reviewing
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSubmit}
                  className="h-9 px-4 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  Confirm &amp; Submit
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-[#F5DAC3]/10">
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                disabled={currentIndex === 0}
                className="h-9 px-4 inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.06] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <span className="text-xs text-slate-500 dark:text-[#BFAFB4] tabular-nums">
                {answeredCount} / {activeQuestions.length} answered
              </span>

              <div className="flex items-center gap-2">
                {currentIndex < activeQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((i) => Math.min(activeQuestions.length - 1, i + 1))
                    }
                    className="h-9 px-4 inline-flex items-center gap-1 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingSubmit(true)}
                    disabled={answeredCount === 0}
                    className="h-9 px-5 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    Submit Quiz
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Results & Full Review */}
      {submitted && activeQuestions.length > 0 && quizMeta && (
        <div className="space-y-4">
          <div className="rounded-3xl studymate-card-amber p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#9E1C3C] dark:text-[#F0AE89]">
                  Result Summary · {quizMeta.title}
                </p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-[#FAF5F2] tabular-nums">
                  {score} / {activeQuestions.length} correct ({pctScore}%)
                </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-[#D5C3C7]">
                {score === activeQuestions.length
                  ? 'Excellent work — every question was answered accurately.'
                  : `${activeQuestions.length - score} missed ${
                      activeQuestions.length - score === 1 ? 'question' : 'questions'
                    } — review the explanations below.`}
              </p>
            </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRetake}
                className="h-9 px-4 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retake quiz</span>
              </button>
              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={loading}
                className="h-9 px-4 inline-flex items-center gap-1.5 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>New quiz</span>
              </button>
            </div>
          </div>

          {activeQuestions.map((q, qIdx) => {
            const pickedList = answers[q.id] ?? [];
            const correctList = getCorrectSet(q);
            const isCorrect = isQuestionCorrect(q, pickedList);

            return (
              <div
                key={q.id}
                className="rounded-3xl studymate-glass p-5 sm:p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-slate-400 dark:text-[#96838A] tabular-nums">
                      Question {qIdx + 1} of {activeQuestions.length} ·{' '}
                      {isCorrect ? (
                        <span className="text-emerald-600 dark:text-emerald-400">Correct</span>
                      ) : (
                        <span className="text-red-600 dark:text-red-400">Incorrect</span>
                      )}
                    </p>
                    <h3 className="text-[15px] font-semibold text-slate-900 dark:text-[#FAF5F2]">
                      {q.question}
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, oIdx) => {
                    const isPicked = pickedList.includes(oIdx);
                    const isRight = correctList.includes(oIdx);
                    let style =
                      'border-slate-200 dark:border-[#F5DAC3]/12 text-slate-400 dark:text-[#96838A]';
                    if (isRight) {
                      style =
                        'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/12 text-emerald-900 dark:text-emerald-200';
                    } else if (isPicked && !isRight) {
                      style =
                        'border-red-400 bg-red-50 dark:bg-red-500/12 text-red-900 dark:text-red-200';
                    }
                    return (
                      <div
                        key={`${q.id}-${oIdx}`}
                        className={`p-3 rounded-2xl border text-sm flex items-center justify-between gap-2 ${style}`}
                      >
                        <span>{opt}</span>
                        {isRight && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                        {isPicked && !isRight && (
                          <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-100 dark:border-[#F5DAC3]/12 p-4 text-sm text-slate-600 dark:text-[#EAD8D4]">
                  <span className="font-semibold text-slate-900 dark:text-[#FAF5F2]">
                    Explanation:{' '}
                  </span>
                  {q.explanation}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Attempt Review Modal / Inline Drawer */}
      {reviewedAttempt && reviewedAttempt.questions && reviewedAttempt.questions.length > 0 && (
        <section className="rounded-3xl studymate-card-crimson p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
                Attempt review · {reviewedAttempt.topic}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#BFAFB4] tabular-nums">
                {reviewedAttempt.subject} · {reviewedAttempt.difficulty} ·{' '}
                {formatFormatLabel(reviewedAttempt.format)} · {reviewedAttempt.score}/
                {reviewedAttempt.total} · {reviewedAttempt.createdAt}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReviewingAttemptId(null)}
              className="h-8 px-3.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-600 dark:text-[#FAF5F2] cursor-pointer whitespace-nowrap"
            >
              Close review
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#F5DAC3]/10">
            {reviewedAttempt.questions.map((q, idx) => {
              const userPicks = reviewedAttempt.userAnswers?.[q.id] ?? [];
              const rightList = getCorrectSet(q);
              const ok = isQuestionCorrect(q, userPicks);
              return (
                <div key={q.id} className="py-3.5 space-y-1.5 text-sm">
                  <p className="font-medium text-slate-900 dark:text-[#FAF5F2]">
                    {idx + 1}. {q.question}{' '}
                    <span
                      className={`text-xs font-medium ${
                        ok
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      ({ok ? 'Correct' : 'Incorrect'})
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 dark:text-[#C5B3B8]">
                    Your answer:{' '}
                    {userPicks.length > 0
                      ? userPicks.map((i) => q.options[i]).join(', ')
                      : 'Unanswered'}
                  </p>
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">
                    Correct answer: {rightList.map((i) => q.options[i]).join(', ')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">
                    {q.explanation}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Previous Quiz Attempts History */}
      {quizResults.length > 0 && (
        <section className="rounded-3xl studymate-glass overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-[#F5DAC3]/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
                Previous quiz attempts
              </h2>
              <span className="text-xs text-slate-400 dark:text-[#96838A] tabular-nums">
                · {quizResults.length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSummary((prev) => !prev)}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>{showSummary ? 'Hide stats' : 'Summary'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {showSummary && (
            <div className="px-6 py-4 bg-slate-50/70 dark:bg-white/[0.03] border-b border-slate-100 dark:border-[#F5DAC3]/10 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl studymate-card-explore p-4 flex items-center gap-3">
                <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                  <HelpCircle className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">Total attempts</p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-[#FAF5F2] tabular-nums">
                    {quizResults.length}
                  </p>
                </div>
              </div>
              <div className="rounded-2xl studymate-card-crimson p-4 flex items-center gap-3">
                <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">Average accuracy</p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-[#FAF5F2] tabular-nums">
                    {summaryStats.avgPct}%
                  </p>
                </div>
              </div>
              <div className="rounded-2xl studymate-glass p-4 flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">Strongest subject</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-[#FAF5F2] truncate tabular-nums">
                    {summaryStats.bestSubject}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-[#F5DAC3]/10">
            {quizResults.slice(0, 15).map((res) => {
              const pct = res.total > 0 ? Math.round((res.score / res.total) * 100) : 0;
              const hasReview = Boolean(res.questions && res.questions.length > 0);
              return (
                <div
                  key={res.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-[#FAF5F2] truncate">
                      {res.topic}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#BFAFB4] tabular-nums">
                      {res.subject} · {res.difficulty} · {formatFormatLabel(res.format)} ·{' '}
                      {res.language || 'English'} · {res.createdAt}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    {hasReview && (
                      <button
                        type="button"
                        onClick={() =>
                          setReviewingAttemptId((curr) =>
                            curr === res.id ? null : res.id
                          )
                        }
                        className="text-xs font-medium text-[#9E1C3C] dark:text-[#F0AE89] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        {reviewingAttemptId === res.id ? 'Hide' : 'Review'}
                      </button>
                    )}
                    <div className="text-right">
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
                        {res.score}/{res.total}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">{pct}%</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
