import { Router, type NextFunction, type Request, type Response } from 'express';
import multer, { MulterError } from 'multer';
import { extractText, getDocumentProxy } from 'unpdf';
import {
  chunkDocumentPages,
  computeSha256,
  getRepresentativeChunks,
  pdfStore,
  retrieveRelevantChunks,
  sanitizeFilename,
  toPublicDocument,
  type PdfChatTurn,
} from '../services/pdfStore.ts';
import {
  extractScannedPdfPages,
  generatePdfAnswer,
  generatePdfSummary,
  mapGeminiError,
} from '../services/gemini.ts';

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_OCR_BYTES = 10 * 1024 * 1024; // 10 MB inline limit for scanned PDF OCR
const SUMMARY_TIMEOUT_MS = 10_000;
const DOC_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

const PDF_MIME_TYPES = new Set([
  'application/pdf',
  'application/x-pdf',
  'application/acrobat',
  'applications/vnd.pdf',
  'text/pdf',
  'text/x-pdf',
]);

function isPdfHeaderPresent(buffer: Buffer): boolean {
  const probe = buffer.subarray(0, Math.min(1024, buffer.length));
  return probe.includes('%PDF-');
}

function isValidDocId(raw: string): boolean {
  return DOC_ID_RE.test(raw);
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (val) => {
        if (timer) clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (timer) clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function buildFallbackSummary(
  pageTexts: string[],
  totalPages: number,
  chunkCount: number
): string {
  const firstSnippet = pageTexts
    .map((p) => (typeof p === 'string' ? p.replace(/\s+/g, ' ').trim() : ''))
    .find((p) => p.length > 0);
  if (!firstSnippet) {
    return `Extracted ${totalPages} ${totalPages === 1 ? 'page' : 'pages'} (${chunkCount} indexed chunks). Ready for document-grounded Q&A.`;
  }
  const preview =
    firstSnippet.length > 180
      ? `${firstSnippet.slice(0, 180).trim()}…`
      : firstSnippet;
  return `Indexed ${totalPages} ${totalPages === 1 ? 'page' : 'pages'} (${chunkCount} chunks). Preview: “${preview}”`;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    const isPdfMime = PDF_MIME_TYPES.has(mime);
    const isPdfExt = (file.originalname || '').toLowerCase().endsWith('.pdf');
    if (isPdfMime || isPdfExt) {
      cb(null, true);
      return;
    }
    cb(new Error('Only PDF files (.pdf) are allowed.'));
  },
});

export const pdfRouter = Router();

pdfRouter.get('/', (_req: Request, res: Response) => {
  res.json({
    documents: pdfStore.list().map(toPublicDocument),
  });
});

pdfRouter.get('/:id', (req: Request, res: Response) => {
  const docId = String(req.params.id || '');
  if (!isValidDocId(docId)) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }
  const doc = pdfStore.get(docId);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  res.json({ document: toPublicDocument(doc) });
});

pdfRouter.get('/:id/status', (req: Request, res: Response) => {
  const docId = String(req.params.id || '');
  if (!isValidDocId(docId)) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }
  const doc = pdfStore.get(docId);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  res.json({
    id: doc.id,
    status: doc.status,
    pages: doc.pages,
    chunkCount: doc.chunkCount,
    ocrUsed: Boolean(doc.ocrUsed),
    errorMessage: doc.errorMessage ?? null,
  });
});

pdfRouter.post(
  '/upload',
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err instanceof MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: 'PDF exceeds the 15 MB maximum file size.',
          });
          return;
        }
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof Error) {
        res.status(400).json({ error: err.message });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    try {
      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({ error: 'Please select a non-empty PDF file to upload.' });
        return;
      }

      // Per ISO 32000-1, %PDF- header may appear anywhere in the first 1024 bytes
      if (!isPdfHeaderPresent(file.buffer)) {
        res.status(400).json({
          error: 'The uploaded file does not appear to be a valid PDF document.',
        });
        return;
      }

      // Avoid duplicate reprocessing if the exact same PDF is already ready
      const sha256 = computeSha256(file.buffer);
      const existing = pdfStore.findByHash(sha256);
      if (existing) {
        res.status(200).json({
          document: toPublicDocument(existing),
          duplicate: true,
        });
        return;
      }

      const safeName = sanitizeFilename(file.originalname);
      const rawSubject = req.body?.subject;
      const subject =
        typeof rawSubject === 'string' && rawSubject.trim()
          ? rawSubject.trim().slice(0, 80)
          : 'Uploaded Material';

      let totalPages = 0;
      let pageTexts: string[] = [];

      // Isolated copy avoids shared Node Buffer pool byteOffset quirks in PDF.js
      const pdfBytes = Uint8Array.from(file.buffer);
      let pdfProxy: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
      try {
        pdfProxy = await getDocumentProxy(pdfBytes);
        const extracted = await extractText(pdfProxy, { mergePages: false });
        totalPages = Math.max(1, extracted.totalPages || 0);
        pageTexts = Array.isArray(extracted.text)
          ? extracted.text
          : [String(extracted.text || '')];
      } catch (parseErr) {
        const msg =
          parseErr instanceof Error ? parseErr.message.toLowerCase() : '';
        if (msg.includes('password') || msg.includes('encrypted')) {
          res.status(422).json({
            error:
              'This PDF is password-protected. Please remove the password and upload it again.',
          });
          return;
        }
        res.status(422).json({
          error:
            'This PDF appears corrupted or unreadable. Please try exporting a fresh copy.',
        });
        return;
      } finally {
        try {
          const closable = pdfProxy as {
            destroy?: () => Promise<void> | void;
            cleanup?: () => Promise<void> | void;
          } | null;
          if (typeof closable?.destroy === 'function') {
            await closable.destroy();
          } else if (typeof closable?.cleanup === 'function') {
            await closable.cleanup();
          }
        } catch {
          // ignore cleanup errors
        }
      }

      const docId = `doc-${Date.now()}-${sha256.slice(0, 6)}`;
      let { chunks, emptyPages } = chunkDocumentPages(pageTexts, docId);
      let usedOcrFallback = false;

      // Fallback for scanned / image-only PDFs using Gemini multimodal transcription
      if (chunks.length === 0 && file.buffer.length <= MAX_OCR_BYTES) {
        try {
          const ocrPages = await extractScannedPdfPages({
            pdfBuffer: file.buffer,
            docName: safeName,
          });
          const ocrRes = chunkDocumentPages(ocrPages, docId);
          if (ocrRes.chunks.length > 0) {
            pageTexts = ocrPages;
            totalPages = Math.max(totalPages, ocrPages.length);
            chunks = ocrRes.chunks;
            emptyPages = ocrRes.emptyPages;
            usedOcrFallback = true;
          }
        } catch (ocrErr) {
          console.warn(
            '[api/pdf/upload] OCR fallback failed:',
            ocrErr instanceof Error ? ocrErr.message : ocrErr
          );
        }
      }

      if (chunks.length === 0) {
        res.status(422).json({
          error:
            file.buffer.length > MAX_OCR_BYTES
              ? 'No selectable text was found in this scanned PDF, and it exceeds the 10 MB limit for automatic OCR. Please upload a smaller or OCR-processed PDF.'
              : 'No readable text could be extracted from this PDF. Please verify it is not blank or an unreadable scan.',
        });
        return;
      }

      let summary = buildFallbackSummary(pageTexts, totalPages, chunks.length);
      if (usedOcrFallback) {
        summary = `Transcribed ${totalPages} scanned ${
          totalPages === 1 ? 'page' : 'pages'
        } (${chunks.length} indexed chunks). ${summary}`;
      }
      let sampleQuestions: string[] = [
        'What are the main concepts covered in this document?',
        'Summarize the key definitions from these notes.',
      ];

      // Cap summary generation time so large/slow AI calls never stall uploads
      try {
        const repChunks = getRepresentativeChunks({ chunks }, 3600);
        const generated = await withTimeout(
          generatePdfSummary({
            docName: safeName,
            excerpts: repChunks.map((c) => ({ page: c.page, text: c.text })),
          }),
          SUMMARY_TIMEOUT_MS,
          'PDF summary generation'
        );
        summary = generated.summary;
        if (generated.sampleQuestions.length > 0) {
          sampleQuestions = generated.sampleQuestions;
        }
      } catch (summaryErr) {
        console.warn(
          '[api/pdf/upload] summary skipped:',
          summaryErr instanceof Error ? summaryErr.message : summaryErr
        );
      }

      const sizeMb = Math.max(0.01, file.size / (1024 * 1024)).toFixed(2);
      const today = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      const storedDoc = {
        id: docId,
        name: safeName,
        subject,
        pages: totalPages,
        sizeBytes: file.size,
        sizeLabel: `${sizeMb} MB`,
        sha256,
        status: 'READY' as const,
        ocrUsed: usedOcrFallback,
        emptyPages,
        uploadedAt: today,
        summary,
        sampleQuestions,
        chunkCount: chunks.length,
        chunks,
        chatHistory: [] as PdfChatTurn[],
        isSample: false,
      };

      pdfStore.add(storedDoc);

      res.status(201).json({
        document: toPublicDocument(storedDoc),
        duplicate: false,
      });
    } catch (error) {
      console.error(
        '[api/pdf/upload] error:',
        error instanceof Error ? error.message : error
      );
      res.status(500).json({
        error:
          'Unable to process this PDF file. Please verify the file is not corrupted and try again.',
      });
    }
  }
);

pdfRouter.post('/:id/ask', async (req: Request, res: Response) => {
  try {
    const docId = String(req.params.id || '');
    if (!isValidDocId(docId)) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }
    const doc = pdfStore.get(docId);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (doc.status !== 'READY') {
      res.status(409).json({ error: 'This document is not ready for questions yet.' });
      return;
    }

    const question = req.body?.question;
    if (typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: 'Please enter a question about this PDF.' });
      return;
    }
    if (question.length > 2000) {
      res.status(400).json({ error: 'Question must be under 2,000 characters.' });
      return;
    }

    const trimmedQuestion = question.trim();
    const retrieval = retrieveRelevantChunks(doc, trimmedQuestion, 5);
    const historyTurns = doc.chatHistory.slice(-6).map((t) => ({
      role: t.role,
      content: t.content,
    }));

    // If follow-up phrasing is used and retrieval returned nothing, reuse previous answer's referenced pages
    let contextExcerpts = retrieval.chunks.map((c) => ({ page: c.page, text: c.text }));
    const isFollowUp =
      historyTurns.length > 0 &&
      /\b(it|that|this|those|these|more|example|simpler|elaborate|why|how so|clarify|step)\b/i.test(
        trimmedQuestion
      );
    if (contextExcerpts.length === 0 && isFollowUp) {
      const lastGrounded = [...doc.chatHistory]
        .reverse()
        .find((t) => t.role === 'assistant' && t.grounded && t.citations && t.citations.length > 0);
      if (lastGrounded?.citations?.length) {
        const prevPages = new Set(lastGrounded.citations);
        contextExcerpts = doc.chunks
          .filter((c) => prevPages.has(c.page))
          .slice(0, 4)
          .map((c) => ({ page: c.page, text: c.text }));
      }
    }

    // Fast grounded rejection when nothing in the document matches a standalone question
    if (contextExcerpts.length === 0) {
      const notFoundAnswer =
        'That information is not available in the uploaded document. Try rephrasing with keywords from the file or ask a question about one of its indexed topics.';
      const nowTime = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      pdfStore.appendChatTurn(doc.id, {
        id: `u-${Date.now()}`,
        role: 'user',
        content: trimmedQuestion,
        timestamp: nowTime,
      });
      pdfStore.appendChatTurn(doc.id, {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: notFoundAnswer,
        citations: [],
        grounded: false,
        excerpts: [],
        timestamp: nowTime,
      });
      res.json({
        answer: notFoundAnswer,
        citations: [],
        grounded: false,
        excerpts: [],
      });
      return;
    }

    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on('close', onClose);

    let result;
    try {
      result = await generatePdfAnswer({
        docName: doc.name,
        excerpts: contextExcerpts,
        question: trimmedQuestion,
        history: historyTurns,
        signal: controller.signal,
      });
    } finally {
      res.off('close', onClose);
    }

    if (controller.signal.aborted || res.writableEnded) return;

    const citedSet = new Set(result.citations);
    const supportingExcerpts = result.grounded
      ? contextExcerpts
          .filter((c) => citedSet.size === 0 || citedSet.has(c.page))
          .slice(0, 3)
          .map((c) => ({
            page: c.page,
            snippet: c.text.length > 220 ? `${c.text.slice(0, 220).trim()}...` : c.text,
          }))
      : [];

    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
    pdfStore.appendChatTurn(doc.id, {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmedQuestion,
      timestamp: nowTime,
    });
    pdfStore.appendChatTurn(doc.id, {
      id: `a-${Date.now()}`,
      role: 'assistant',
      content: result.answer,
      citations: result.citations,
      grounded: result.grounded,
      excerpts: supportingExcerpts,
      timestamp: nowTime,
    });

    res.json({
      answer: result.answer,
      citations: result.citations,
      grounded: result.grounded,
      excerpts: supportingExcerpts,
    });
  } catch (error) {
    if (res.writableEnded) return;
    console.error(
      '[api/pdf/ask] error:',
      error instanceof Error ? error.message : error
    );
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

pdfRouter.delete('/:id/chat', (req: Request, res: Response) => {
  const docId = String(req.params.id || '');
  if (!isValidDocId(docId)) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }
  const cleared = pdfStore.clearChatHistory(docId);
  if (!cleared) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  res.json({ cleared: true });
});

pdfRouter.delete('/:id', (req: Request, res: Response) => {
  const docId = String(req.params.id || '');
  if (!isValidDocId(docId)) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }
  const removed = pdfStore.delete(docId);
  if (!removed) {
    res.status(404).json({
      error: 'Uploaded document not found (sample library documents cannot be deleted).',
    });
    return;
  }
  res.json({ deleted: true });
});
