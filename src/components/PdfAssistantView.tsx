import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  FileText,
  Lightbulb,
  Loader2,
  RotateCcw,
  Send,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  askPdfDocument,
  clearPdfChat,
  deletePdfDocument,
  fetchPdfDocuments,
  uploadPdfDocument,
  type ApiPdfChatTurn,
  type ApiPdfDocument,
  type PdfProcessingStatus,
} from '../services/api';
import { MarkdownContent } from './MarkdownContent';
import { MiniGameSearchBar } from './MiniGameSearchBar';
import { RobotMascot } from './RobotMascot';
import { SearchMiniGameStage } from './SearchMiniGameStage';

interface PdfAssistantViewProps {
  onDocumentUploaded?: (doc: ApiPdfDocument) => void;
}

const PDF_MIME_TYPES = new Set([
  'application/pdf',
  'application/x-pdf',
  'application/acrobat',
  'applications/vnd.pdf',
  'text/pdf',
  'text/x-pdf',
]);

const STATUS_LABELS: Record<PdfProcessingStatus, string> = {
  IDLE: 'Upload PDF study material',
  UPLOADING: 'Uploading PDF...',
  EXTRACTING: 'Extracting page text...',
  INDEXING: 'Indexing document chunks...',
  READY: 'Document ready for Q&A',
  ERROR: 'Upload failed',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PdfAssistantView({ onDocumentUploaded }: PdfAssistantViewProps) {
  const [documents, setDocuments] = useState<ApiPdfDocument[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [asking, setAsking] = useState(false);
  const [libraryQuery, setLibraryQuery] = useState('');

  const [uploadState, setUploadState] = useState<PdfProcessingStatus>('IDLE');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [subjectInput, setSubjectInput] = useState('Computer Science');
  const [question, setQuestion] = useState('');
  const [isAskFocused, setIsAskFocused] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [chatByDoc, setChatByDoc] = useState<Record<string, ApiPdfChatTurn[]>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const stageTimerRef = useRef<number | null>(null);
  const askAbortRef = useRef<AbortController | null>(null);

  const isProcessing =
    uploadState === 'UPLOADING' ||
    uploadState === 'EXTRACTING' ||
    uploadState === 'INDEXING';

  useEffect(() => {
    let active = true;
    fetchPdfDocuments()
      .then((docs) => {
        if (!active) return;
        setDocuments(docs);
        const initialChats: Record<string, ApiPdfChatTurn[]> = {};
        for (const d of docs) {
          initialChats[d.id] = Array.isArray(d.chatHistory) ? d.chatHistory : [];
        }
        setChatByDoc(initialChats);
        if (docs.length > 0) {
          setActiveDocId(docs[0].id);
        }
      })
      .catch((err) => {
        if (!active) return;
        setUploadError(
          err instanceof Error ? err.message : 'Unable to load PDF library.'
        );
      })
      .finally(() => {
        if (active) setLoadingDocs(false);
      });

    return () => {
      active = false;
      askAbortRef.current?.abort();
      if (stageTimerRef.current !== null) {
        window.clearTimeout(stageTimerRef.current);
      }
    };
  }, []);

  const activeDoc =
    documents.find((d) => d.id === activeDocId) ?? documents[0] ?? null;
  const currentTurns = activeDoc ? chatByDoc[activeDoc.id] ?? [] : [];

  const filteredDocuments = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(
      (doc) =>
        doc.name.toLowerCase().includes(q) || doc.subject.toLowerCase().includes(q)
    );
  }, [documents, libraryQuery]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentTurns.length, asking]);

  const clearStageTimer = () => {
    if (stageTimerRef.current !== null) {
      window.clearTimeout(stageTimerRef.current);
      stageTimerRef.current = null;
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    clearStageTimer();
    setUploadError(null);
    setUploadSuccess(null);
    if (!file) return;

    setSelectedFile(file);

    const mime = (file.type || '').toLowerCase();
    const hasPdfExt = file.name.toLowerCase().endsWith('.pdf');
    if (!PDF_MIME_TYPES.has(mime) && !hasPdfExt) {
      setUploadState('ERROR');
      setUploadError(
        'Only PDF files (.pdf) are supported. Please choose a valid PDF.'
      );
      return;
    }

    if (file.size === 0) {
      setUploadState('ERROR');
      setUploadError('The selected PDF file is empty. Please choose another file.');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setUploadState('ERROR');
      setUploadError(
        'File exceeds the 15 MB limit. Please upload a smaller PDF.'
      );
      return;
    }

    setUploadState('UPLOADING');
    setUploadProgress(0);

    try {
      const result = await uploadPdfDocument(
        file,
        subjectInput.trim(),
        (percent) => {
          setUploadProgress(percent);
          if (percent >= 100) {
            setUploadState((curr) => (curr === 'UPLOADING' ? 'EXTRACTING' : curr));
            clearStageTimer();
            stageTimerRef.current = window.setTimeout(() => {
              setUploadState((curr) => (curr === 'EXTRACTING' ? 'INDEXING' : curr));
            }, 900);
          }
        }
      );

      clearStageTimer();
      const uploaded = result.document;
      const isReady = uploaded.status === 'READY' || uploaded.chunkCount > 0;

      setDocuments((prev) => {
        const exists = prev.some((d) => d.id === uploaded.id);
        return exists
          ? prev.map((d) => (d.id === uploaded.id ? uploaded : d))
          : [uploaded, ...prev];
      });
      setChatByDoc((prev) => ({
        ...prev,
        [uploaded.id]: prev[uploaded.id] ?? uploaded.chatHistory ?? [],
      }));
      setActiveDocId(uploaded.id);
      setUploadProgress(100);
      setUploadState(isReady ? 'READY' : 'ERROR');

      if (!result.duplicate && isReady) {
        onDocumentUploaded?.(uploaded);
      }

      if (result.duplicate) {
        setUploadSuccess(
          `${uploaded.name} is already indexed (${uploaded.pages} ${
            uploaded.pages === 1 ? 'page' : 'pages'
          }). Opened existing document without reprocessing.`
        );
      } else {
        const ocrNote = uploaded.ocrUsed ? ' via OCR' : '';
        const emptyNote =
          uploaded.emptyPagesCount && uploaded.emptyPagesCount > 0
            ? ` · ${uploaded.emptyPagesCount} blank ${
                uploaded.emptyPagesCount === 1 ? 'page' : 'pages'
              } skipped`
            : '';
        setUploadSuccess(
          `Ready: extracted ${uploaded.pages} ${
            uploaded.pages === 1 ? 'page' : 'pages'
          }${ocrNote} (${uploaded.chunkCount} chunks${emptyNote}).`
        );
      }
    } catch (err) {
      clearStageTimer();
      setUploadState('ERROR');
      setUploadError(
        err instanceof Error ? err.message : 'Unable to process this PDF.'
      );
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isProcessing) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isProcessing) return;
    const droppedFile = e.dataTransfer.files?.[0];
    void handleFileChange(droppedFile);
  };

  const handleDelete = async (doc: ApiPdfDocument) => {
    setUploadError(null);
    try {
      await deletePdfDocument(doc.id);
      setDocuments((prev) => {
        const next = prev.filter((d) => d.id !== doc.id);
        if (activeDocId === doc.id) {
          setActiveDocId(next[0]?.id ?? null);
        }
        return next;
      });
      setChatByDoc((prev) => {
        const copy = { ...prev };
        delete copy[doc.id];
        return copy;
      });
      if (activeDocId === doc.id && uploadState === 'READY') {
        setUploadState('IDLE');
        setSelectedFile(null);
        setUploadSuccess(null);
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not delete document.'
      );
    }
  };

  const handleClearChat = async () => {
    if (!activeDoc) return;
    setAskError(null);
    try {
      await clearPdfChat(activeDoc.id);
      setChatByDoc((prev) => ({ ...prev, [activeDoc.id]: [] }));
    } catch (err) {
      setAskError(
        err instanceof Error ? err.message : 'Unable to clear conversation.'
      );
    }
  };

  const askDocument = async (qText: string) => {
    if (!activeDoc || asking) return;
    const trimmed = qText.trim();
    if (!trimmed) return;

    const targetDocId = activeDoc.id;
    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userTurn: ApiPdfChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: nowTime,
    };

    setAskError(null);
    setAsking(true);
    setQuestion('');
    setChatByDoc((prev) => ({
      ...prev,
      [targetDocId]: [...(prev[targetDocId] ?? []), userTurn],
    }));

    askAbortRef.current?.abort();
    const controller = new AbortController();
    askAbortRef.current = controller;

    try {
      const result = await askPdfDocument(targetDocId, trimmed, controller.signal);
      if (controller.signal.aborted) return;
      const assistantTurn: ApiPdfChatTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: result.answer,
        citations: result.citations,
        grounded: result.grounded,
        excerpts: result.excerpts,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setChatByDoc((prev) => ({
        ...prev,
        [targetDocId]: [...(prev[targetDocId] ?? []), assistantTurn],
      }));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setChatByDoc((prev) => ({
        ...prev,
        [targetDocId]: (prev[targetDocId] ?? []).filter((t) => t.id !== userTurn.id),
      }));
      setQuestion(trimmed);
      setAskError(
        err instanceof Error ? err.message : 'Failed to query the PDF document.'
      );
    } finally {
      if (askAbortRef.current === controller) {
        askAbortRef.current = null;
        setAsking(false);
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askDocument(question);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 studymate-enter">
      <div className="rounded-3xl studymate-card-amber p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <RobotMascot
            size="sm"
            mood={asking || isProcessing ? 'thinking' : uploadState === 'READY' ? 'happy' : 'idle'}
            className="shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#9E1C3C] dark:text-[#F2D2A9] shrink-0" />
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#FAF5F2]">
                PDF Learning Assistant
              </h1>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-[#D5C5C9]">
              Upload study PDFs for page-level extraction, chunk indexing, and grounded Gemini Q&amp;A with source citations.
            </p>
          </div>
        </div>
        <span className="text-xs font-medium text-[#9E1C3C] dark:text-[#F2D2A9] tabular-nums whitespace-nowrap shrink-0">
          {documents.length} {documents.length === 1 ? 'document' : 'documents'} indexed
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Upload + Library */}
        <div className="lg:col-span-4 space-y-4">
          <div
            onDragEnter={handleDragOver}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`rounded-3xl border border-dashed p-6 text-center space-y-3 transition-all ${
              isDragging
                ? 'studymate-card-explore border-[#A82042] dark:border-[#F0AE89]/60'
                : 'studymate-card-crimson border-rose-300/70 dark:border-[#F5DAC3]/25'
            }`}
          >
            <div className="w-12 h-12 rounded-full studymate-icon-orb flex items-center justify-center mx-auto">
              {isProcessing ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#A82042] dark:text-[#F0AE89]" />
              ) : uploadState === 'READY' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              ) : uploadState === 'ERROR' ? (
                <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
              ) : (
                <UploadCloud className="w-5 h-5" />
              )}
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
                {isDragging ? 'Drop your PDF here' : STATUS_LABELS[uploadState]}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#BFAFB4] truncate tabular-nums">
                {selectedFile
                  ? `${selectedFile.name} · ${formatFileSize(selectedFile.size)}`
                  : 'Drag & drop or browse · PDF up to 15 MB'}
              </p>
            </div>

            {/* Processing progress & explicit state text */}
            {isProcessing && (
              <div className="space-y-1.5 text-left">
                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-[#241421] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#B82348] to-[#F2D2A9] transition-all duration-300"
                    style={{
                      width: `${
                        uploadState === 'UPLOADING'
                          ? Math.max(8, uploadProgress)
                          : uploadState === 'EXTRACTING'
                          ? 68
                          : 90
                      }%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-[#BFAFB4] tabular-nums flex items-center justify-between">
                  <span>{uploadState}</span>
                  <span>
                    {uploadState === 'UPLOADING'
                      ? `${uploadProgress}%`
                      : uploadState === 'EXTRACTING'
                      ? 'Parsing pages'
                      : 'Building index'}
                  </span>
                </p>
              </div>
            )}

            <div className="text-left space-y-1">
              <label
                htmlFor="pdf-subject"
                className="text-xs font-medium text-slate-500 dark:text-[#C5B3B8]"
              >
                Subject label
              </label>
              <input
                id="pdf-subject"
                type="text"
                value={subjectInput}
                onChange={(e) => setSubjectInput(e.target.value)}
                disabled={isProcessing}
                className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-xs text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40 disabled:opacity-60"
              />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onClick={(e) => {
                e.currentTarget.value = '';
              }}
              onChange={(e) => void handleFileChange(e.target.files?.[0])}
              className="hidden"
            />
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => fileInputRef.current?.click()}
                className="h-9 px-5 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer disabled:cursor-not-allowed"
              >
                {isProcessing ? 'Processing...' : 'Choose PDF file'}
              </button>
              {uploadState === 'ERROR' && selectedFile && (
                <button
                  type="button"
                  onClick={() => void handleFileChange(selectedFile)}
                  className="h-9 px-3.5 inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
              )}
            </div>

            {uploadError && (
              <div
                role="alert"
                className="flex items-start gap-2 text-left text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-900/50 rounded-2xl p-3"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}
            {uploadSuccess && (
              <p className="text-left text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-900/50 rounded-2xl p-3">
                {uploadSuccess}
              </p>
            )}
          </div>

          <div className="rounded-3xl studymate-glass overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-[#F5DAC3]/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-[#FAF5F2]">
                  Study library
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-[#96838A]">
                  {documents.length}
                </span>
              </div>
              <MiniGameSearchBar
                compact
                value={libraryQuery}
                onChange={setLibraryQuery}
                placeholder="Search study PDFs..."
                ariaLabel="Search PDF library"
              />
            </div>
            {loadingDocs ? (
              <div className="p-6 text-center text-xs text-slate-400 dark:text-[#96838A]">
                Loading documents...
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#F5DAC3]/10">
                {filteredDocuments.map((doc) => {
                    const isSelected = activeDoc?.id === doc.id;
                    return (
                      <div
                        key={doc.id}
                        className={`p-3.5 flex items-start gap-2 transition-colors ${
                          isSelected
                            ? 'bg-rose-50/70 dark:bg-[#A82042]/18'
                            : 'hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveDocId(doc.id);
                            setAskError(null);
                          }}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                        >
                          <span
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                              isSelected ? 'studymate-btn-primary' : 'studymate-icon-orb'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-900 dark:text-[#FAF5F2] truncate">
                              {doc.name}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#BFAFB4] tabular-nums">
                              {doc.pages} pg · {doc.sizeLabel} · {doc.chunkCount} chunks
                              {doc.ocrUsed ? ' · OCR' : ''}
                            </p>
                          </div>
                        </button>
                        {!doc.isSample && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(doc)}
                            aria-label={`Delete ${doc.name}`}
                            className="p-1.5 rounded-full text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Document Q&A */}
        <div className="lg:col-span-8 rounded-3xl studymate-glass flex flex-col min-h-[560px] overflow-hidden">
          {!activeDoc ? (
            <div className="flex-1 flex items-center justify-center p-10 text-sm text-slate-500 dark:text-[#BFAFB4]">
              Select or upload a PDF document to start asking questions.
            </div>
          ) : (
            <>
              <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-[#F5DAC3]/12 bg-rose-50/40 dark:bg-white/[0.03] flex items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="w-10 h-10 rounded-full studymate-btn-primary flex items-center justify-center shrink-0 mt-0.5">
                    <BookOpen className="w-4.5 h-4.5" />
                  </span>
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#BFAFB4]">
                      <span className="font-medium text-[#9E1C3C] dark:text-[#F2D2A9]">
                        {activeDoc.subject}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{activeDoc.pages} pages</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{activeDoc.chunkCount} indexed chunks</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeDoc.sizeLabel}</span>
                      {activeDoc.ocrUsed && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-amber-600 dark:text-amber-400">
                            OCR extracted
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-[#FAF5F2] break-all">
                      {activeDoc.name}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-[#C5B3B8] leading-relaxed">
                      {activeDoc.summary}
                    </p>
                  </div>
                </div>

                {currentTurns.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearChat()}
                    className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-600 dark:text-[#C5B3B8] hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear chat</span>
                  </button>
                )}
              </div>

              <div className="flex-1 p-5 sm:p-6 space-y-5 overflow-y-auto custom-scroll">
                {activeDoc.sampleQuestions.length > 0 && currentTurns.length === 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeDoc.sampleQuestions.map((sq, idx) => (
                      <button
                        key={sq}
                        type="button"
                        disabled={asking}
                        onClick={() => void askDocument(sq)}
                        className={`group rounded-2xl p-4 text-left flex items-center justify-between gap-3 transition-all hover:-translate-y-0.5 cursor-pointer disabled:opacity-50 ${
                          idx === 0
                            ? 'studymate-card-explore hover:brightness-105'
                            : 'studymate-glass hover:border-rose-300 dark:hover:border-[#F2D2A9]/35'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-full studymate-icon-orb flex items-center justify-center shrink-0 mt-0.5">
                            <Lightbulb className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-xs font-medium text-slate-800 dark:text-[#EAD8D4] leading-snug">
                            {sq}
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#F2D2A9]/80 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                      </button>
                    ))}
                  </div>
                )}

                {askError && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-500/10 p-3.5 text-sm text-red-700 dark:text-red-300 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{askError}</span>
                  </div>
                )}

                {currentTurns.length === 0 && !asking ? (
                  <div className="py-12 text-center text-sm text-slate-500 dark:text-[#BFAFB4]">
                    Ask a question about this document to get an answer grounded strictly in its text, with page references.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {currentTurns.map((turn) =>
                      turn.role === 'user' ? (
                        <div key={turn.id} className="flex justify-end">
                          <div className="max-w-[85%] rounded-3xl rounded-br-sm studymate-btn-primary px-4 py-2.5 text-sm">
                            {turn.content}
                          </div>
                        </div>
                      ) : (
                        <div
                          key={turn.id}
                          className="rounded-2xl border border-slate-200 dark:border-[#F5DAC3]/12 bg-slate-50/80 dark:bg-white/[0.04] p-4 space-y-3"
                        >
                          <MarkdownContent content={turn.content} />
                          <p className="text-xs text-[#9E1C3C] dark:text-[#F0AE89] tabular-nums">
                            {turn.grounded && turn.citations && turn.citations.length > 0
                              ? `Cited pages: ${turn.citations.map((p) => `Page ${p}`).join(', ')}`
                              : 'Not found in the indexed document excerpts'}
                          </p>
                          {turn.excerpts && turn.excerpts.length > 0 && (
                            <div className="pt-2 border-t border-slate-200/70 dark:border-[#F5DAC3]/10 space-y-2">
                              {turn.excerpts.map((ex, idx) => (
                                <p
                                  key={`${turn.id}-${ex.page}-${idx}`}
                                  className="text-xs text-slate-500 dark:text-[#BFAFB4] leading-relaxed"
                                >
                                  <span className="font-medium text-slate-700 dark:text-[#FAF5F2] tabular-nums">
                                    Page {ex.page}:
                                  </span>{' '}
                                  “{ex.snippet}”
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    )}
                  </div>
                )}

                {asking && (
                  <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-[#BFAFB4]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#A82042] dark:text-[#F0AE89]" />
                    <span>Retrieving relevant chunks and checking page references...</span>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={handleSubmit}
                className="p-4 border-t border-slate-100 dark:border-[#F2D2A9]/12 flex items-center gap-2"
              >
                <div
                  onFocus={() => setIsAskFocused(true)}
                  onBlur={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      setIsAskFocused(false);
                    }
                  }}
                  className="relative flex-1 min-w-0 h-[52px] rounded-full studymate-minigame-composer flex items-center"
                >
                  <SearchMiniGameStage
                    variant="composer"
                    isFocused={isAskFocused}
                    hasValue={question.length > 0}
                    isLongInput={question.length > 75}
                    rightReservePx={24}
                  />
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    disabled={asking}
                    placeholder="Ask a question grounded in this PDF..."
                    className="relative z-20 w-full h-full px-4 pb-3 pt-1 rounded-full bg-transparent text-sm text-[#FFF8F1] placeholder:text-[#E8CBC1]/80 focus:outline-none disabled:opacity-60"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!question.trim() || asking}
                  className="h-11 px-5 inline-flex items-center gap-1.5 rounded-full studymate-btn-primary text-sm font-medium cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Ask</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
