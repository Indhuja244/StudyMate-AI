import type { QuizQuestion, StructuredNote, TutorStyle } from '../types';

export interface ApiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ApiChatResponse {
  reply: string;
  followUps: string[];
  subject: string;
  model: string;
}

export type PdfProcessingStatus =
  | 'IDLE'
  | 'UPLOADING'
  | 'EXTRACTING'
  | 'INDEXING'
  | 'READY'
  | 'ERROR';

export interface ApiPdfChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: number[];
  grounded?: boolean;
  excerpts?: Array<{ page: number; snippet: string }>;
  timestamp: string;
}

export interface ApiPdfDocument {
  id: string;
  name: string;
  subject: string;
  pages: number;
  sizeLabel: string;
  status?: PdfProcessingStatus;
  errorMessage?: string | null;
  ocrUsed?: boolean;
  emptyPagesCount?: number;
  uploadedAt: string;
  summary: string;
  sampleQuestions: string[];
  chunkCount: number;
  chatHistory?: ApiPdfChatTurn[];
  isSample?: boolean;
}

export interface ApiPdfAnswerResponse {
  answer: string;
  citations: number[];
  grounded: boolean;
  excerpts: Array<{ page: number; snippet: string }>;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function parseError(response: Response): Promise<ApiError> {
  let message =
    response.status === 413
      ? 'File exceeds the 15 MB upload limit. Please choose a smaller PDF.'
      : response.status === 502 || response.status === 504
      ? 'The upload timed out or the server could not be reached. Please try again.'
      : `Request failed with status ${response.status}.`;
  try {
    const data = (await response.json()) as Record<string, unknown>;
    if (typeof data.error === 'string' && data.error.trim()) {
      message = data.error;
    }
  } catch {
    // non-JSON response
  }
  return new ApiError(message, response.status);
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 60_000
): Promise<Response> {
  if (init.signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function sendChatMessage(
  payload: {
    messages: ApiChatMessage[];
    tutorStyle: TutorStyle;
    systemInstruction: string;
  },
  signal?: AbortSignal
): Promise<ApiChatResponse> {
  const response = await fetchWithTimeout(
    '/api/chat',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    },
    65_000
  );

  if (!response.ok) {
    throw await parseError(response);
  }

  const data = (await response.json()) as Record<string, unknown>;
  return {
    reply: typeof data.reply === 'string' ? data.reply : '',
    followUps: Array.isArray(data.followUps)
      ? data.followUps.filter((item): item is string => typeof item === 'string')
      : [],
    subject: typeof data.subject === 'string' ? data.subject : 'General Study',
    model: typeof data.model === 'string' ? data.model : 'gemini-helium',
  };
}

export async function streamChatMessage(
  payload: {
    messages: ApiChatMessage[];
    tutorStyle: TutorStyle;
    systemInstruction: string;
  },
  onPartialReply: (replySoFar: string) => void,
  signal?: AbortSignal
): Promise<ApiChatResponse> {
  let response: Response;
  try {
    response = await fetchWithTimeout(
      '/api/chat/stream',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      },
      75_000
    );
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return sendChatMessage(payload, signal);
  }

  if (!response.ok) {
    throw await parseError(response);
  }

  if (!response.body) {
    return sendChatMessage(payload, signal);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: ApiChatResponse | null = null;
  let receivedAnyPartial = false;

  const processBlock = (block: string) => {
    const lines = block.split('\n');
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const rawLine of lines) {
      const line = rawLine.replace(/\r$/, '');
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    const jsonStr = dataLines.join('\n');
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonStr) as Record<string, unknown>;
    } catch {
      return;
    }

    if (eventName === 'partial' && typeof parsed.reply === 'string') {
      receivedAnyPartial = true;
      onPartialReply(parsed.reply);
    } else if (eventName === 'done') {
      finalResult = {
        reply: typeof parsed.reply === 'string' ? parsed.reply : '',
        followUps: Array.isArray(parsed.followUps)
          ? parsed.followUps.filter((item): item is string => typeof item === 'string')
          : [],
        subject: typeof parsed.subject === 'string' ? parsed.subject : 'General Study',
        model: typeof parsed.model === 'string' ? parsed.model : 'gemini-helium',
      };
    } else if (eventName === 'error') {
      const status = typeof parsed.status === 'number' ? parsed.status : 500;
      const errMsg =
        typeof parsed.error === 'string' && parsed.error.trim()
          ? parsed.error
          : 'Unable to reach StudyMate AI backend.';
      throw new ApiError(errMsg, status);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sepIdx = buffer.indexOf('\n\n');
    while (sepIdx !== -1) {
      const block = buffer.slice(0, sepIdx).trim();
      buffer = buffer.slice(sepIdx + 2);
      if (block) processBlock(block);
      sepIdx = buffer.indexOf('\n\n');
    }
  }

  if (buffer.trim()) {
    processBlock(buffer.trim());
  }

  if (finalResult) {
    return finalResult;
  }

  if (!receivedAnyPartial && !signal?.aborted) {
    return sendChatMessage(payload, signal);
  }

  throw new ApiError('Stream ended unexpectedly before finishing the response.', 502);
}

const PDF_CACHE_TTL_MS = 30_000;
let cachedPdfDocs: ApiPdfDocument[] | null = null;
let cachedPdfDocsAt = 0;
let inFlightPdfDocsPromise: Promise<ApiPdfDocument[]> | null = null;

export function invalidatePdfDocumentsCache(): void {
  cachedPdfDocs = null;
  cachedPdfDocsAt = 0;
  inFlightPdfDocsPromise = null;
}

export async function fetchPdfDocuments(forceRefresh = false): Promise<ApiPdfDocument[]> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedPdfDocs &&
    now - cachedPdfDocsAt < PDF_CACHE_TTL_MS
  ) {
    return cachedPdfDocs;
  }
  if (!forceRefresh && inFlightPdfDocsPromise) {
    return inFlightPdfDocsPromise;
  }

  const reqPromise = (async () => {
    const response = await fetchWithTimeout('/api/pdf', {}, 20_000);
    if (!response.ok) {
      throw await parseError(response);
    }
    const data = (await response.json()) as { documents?: ApiPdfDocument[] };
    const docs = Array.isArray(data.documents) ? data.documents : [];
    cachedPdfDocs = docs;
    cachedPdfDocsAt = Date.now();
    return docs;
  })().finally(() => {
    inFlightPdfDocsPromise = null;
  });

  inFlightPdfDocsPromise = reqPromise;
  return reqPromise;
}

export interface UploadPdfResult {
  document: ApiPdfDocument;
  duplicate?: boolean;
}

export function uploadPdfDocument(
  file: File,
  subject?: string,
  onProgress?: (percent: number) => void
): Promise<UploadPdfResult> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', file);
    if (subject) {
      formData.append('subject', subject);
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/pdf/upload');
    xhr.responseType = 'json';
    xhr.timeout = 90_000;

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
          onProgress(pct);
        }
      };
    }

    xhr.onload = () => {
      const data =
        xhr.response && typeof xhr.response === 'object'
          ? (xhr.response as Record<string, unknown>)
          : null;

      if (xhr.status >= 200 && xhr.status < 300 && data?.document) {
        invalidatePdfDocumentsCache();
        resolve({
          document: data.document as ApiPdfDocument,
          duplicate: Boolean(data.duplicate),
        });
        return;
      }

      const fallback =
        xhr.status === 413
          ? 'File exceeds the 15 MB upload limit. Please choose a smaller PDF.'
          : xhr.status === 502 || xhr.status === 504
          ? 'The upload timed out or the server could not be reached. Please try again.'
          : `Upload failed with status ${xhr.status}.`;
      const message =
        typeof data?.error === 'string' && data.error.trim()
          ? data.error
          : fallback;
      reject(new ApiError(message, xhr.status));
    };

    xhr.onerror = () => {
      reject(new ApiError('Network error while uploading the PDF. Please try again.', 0));
    };

    xhr.ontimeout = () => {
      reject(new ApiError('PDF processing timed out. Please try a smaller file.', 504));
    };

    xhr.send(formData);
  });
}

export async function fetchPdfStatus(documentId: string): Promise<{
  id: string;
  status: PdfProcessingStatus;
  pages: number;
  chunkCount: number;
  ocrUsed: boolean;
  errorMessage: string | null;
}> {
  const response = await fetchWithTimeout(
    `/api/pdf/${encodeURIComponent(documentId)}/status`,
    {},
    15_000
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  return (await response.json()) as {
    id: string;
    status: PdfProcessingStatus;
    pages: number;
    chunkCount: number;
    ocrUsed: boolean;
    errorMessage: string | null;
  };
}

export async function askPdfDocument(
  documentId: string,
  question: string,
  signal?: AbortSignal
): Promise<ApiPdfAnswerResponse> {
  const response = await fetchWithTimeout(
    `/api/pdf/${encodeURIComponent(documentId)}/ask`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
      signal,
    },
    60_000
  );

  if (!response.ok) {
    throw await parseError(response);
  }

  invalidatePdfDocumentsCache();
  return (await response.json()) as ApiPdfAnswerResponse;
}

export async function clearPdfChat(documentId: string): Promise<void> {
  const response = await fetchWithTimeout(
    `/api/pdf/${encodeURIComponent(documentId)}/chat`,
    {
      method: 'DELETE',
    },
    15_000
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  invalidatePdfDocumentsCache();
}

export async function deletePdfDocument(documentId: string): Promise<void> {
  const response = await fetchWithTimeout(
    `/api/pdf/${encodeURIComponent(documentId)}`,
    {
      method: 'DELETE',
    },
    15_000
  );
  if (!response.ok) {
    throw await parseError(response);
  }
  invalidatePdfDocumentsCache();
}

export async function generateQuizApi(
  payload: {
    topic: string;
    subject: string;
    subtopic?: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    count: number;
    format?: 'mcq' | 'true_false' | 'multi_select';
    language?: string;
    documentId?: string;
  },
  signal?: AbortSignal
): Promise<{
  topic: string;
  subject: string;
  subtopic?: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  format?: 'mcq' | 'true_false' | 'multi_select';
  language?: string;
  questions: QuizQuestion[];
}> {
  const response = await fetchWithTimeout(
    '/api/quiz/generate',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    },
    75_000
  );

  if (!response.ok) {
    throw await parseError(response);
  }

  return (await response.json()) as {
    topic: string;
    subject: string;
    subtopic?: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    format?: 'mcq' | 'true_false' | 'multi_select';
    language?: string;
    questions: QuizQuestion[];
  };
}

export async function generateNotesApi(
  payload: {
    topic: string;
    subject: string;
    documentId?: string;
  },
  signal?: AbortSignal
): Promise<StructuredNote> {
  const response = await fetchWithTimeout(
    '/api/notes/generate',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    },
    75_000
  );

  if (!response.ok) {
    throw await parseError(response);
  }

  const data = (await response.json()) as { note: StructuredNote };
  return data.note;
}

export type StudyPreference = 'morning' | 'afternoon' | 'evening' | 'balanced';

export interface TimetableSubjectInput {
  subject: string;
  topics: string; // comma or newline separated in UI
  completedTopics?: string; // comma or newline separated in UI
  examDate: string;
  priority: 'High' | 'Medium' | 'Low';
  difficulty: 'Easy' | 'Medium' | 'Hard';
}

export interface GeneratedStudyTaskItem {
  subject: string;
  topic: string;
  examDate: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  priority: 'High' | 'Medium' | 'Low';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  activityType: 'Study' | 'Revision' | 'Practice' | 'Buffer';
  scheduledDay: string;
  scheduledSlot: string;
}

export interface TimetableApiResponse {
  studentName?: string;
  sessions: GeneratedStudyTaskItem[];
  warnings: string[];
  recommendations: string[];
  insufficientTime: boolean;
  stats: {
    totalSessions: number;
    totalMinutes: number;
    studyDaysUsed: number;
    pendingTopicsCount: number;
    completedTopicsCount: number;
    insufficientTime: boolean;
    requiredMinutesEstimate: number;
    availableMinutesTotal: number;
  };
}

export async function generateTimetableApi(
  payload: {
    studentName?: string;
    subjects: TimetableSubjectInput[];
    availableDays: string[];
    dailyMinutes: number;
    startTime: string;
    endTime: string;
    breakMinutes: number;
    sessionLength: number;
  },
  signal?: AbortSignal
): Promise<TimetableApiResponse> {
  const response = await fetchWithTimeout(
    '/api/planner/generate',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    },
    30_000
  );

  if (!response.ok) {
    throw await parseError(response);
  }

  return (await response.json()) as TimetableApiResponse;
}

export async function validateTimetableSlotApi(payload: {
  candidate: {
    date?: string;
    scheduledDay: string;
    startTime?: string;
    endTime?: string;
    scheduledSlot: string;
    durationMinutes: number;
    topic?: string;
    subject?: string;
  };
  existing: Array<{
    id?: string;
    date?: string;
    scheduledDay: string;
    startTime?: string;
    endTime?: string;
    scheduledSlot: string;
    durationMinutes: number;
    topic?: string;
    subject?: string;
  }>;
  excludeId?: string;
}): Promise<{ valid: boolean; message?: string }> {
  const response = await fetch('/api/planner/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await response.json()) as { valid?: boolean; message?: string };
  return { valid: Boolean(data.valid), message: data.message };
}
