import { Router, type Request, type Response } from 'express';
import {
  generateNotesDocument,
  generateQuizSet,
  mapGeminiError,
} from '../services/gemini.ts';
import { getRepresentativeChunks, pdfStore } from '../services/pdfStore.ts';

export const quizRouter = Router();
export const notesRouter = Router();

const ALLOWED_DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;
const ALLOWED_FORMATS = ['mcq', 'true_false', 'multi_select'] as const;

quizRouter.post('/generate', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown> | undefined;
    const topic = typeof body?.topic === 'string' ? body.topic.trim() : '';
    const subtopic =
      typeof body?.subtopic === 'string' && body.subtopic.trim()
        ? body.subtopic.trim().slice(0, 120)
        : undefined;
    const subject =
      typeof body?.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 80)
        : 'General Study';
    const rawDiff = body?.difficulty;
    const difficulty: 'Easy' | 'Medium' | 'Hard' =
      typeof rawDiff === 'string' &&
      (ALLOWED_DIFFICULTIES as readonly string[]).includes(rawDiff)
        ? (rawDiff as 'Easy' | 'Medium' | 'Hard')
        : 'Medium';

    const rawFormat = body?.format;
    const format: 'mcq' | 'true_false' | 'multi_select' =
      typeof rawFormat === 'string' &&
      (ALLOWED_FORMATS as readonly string[]).includes(rawFormat)
        ? (rawFormat as 'mcq' | 'true_false' | 'multi_select')
        : 'mcq';

    const language =
      typeof body?.language === 'string' && body.language.trim()
        ? body.language.trim().slice(0, 40)
        : 'English';

    const rawCount = Number(body?.count);
    const count = Number.isFinite(rawCount) ? Math.floor(rawCount) : 5;
    if (count < 1 || count > 15) {
      res
        .status(400)
        .json({ error: 'Number of questions must be between 1 and 15.' });
      return;
    }

    const documentId =
      typeof body?.documentId === 'string' && body.documentId.trim()
        ? body.documentId.trim()
        : undefined;

    let sourceContext: string | undefined;
    let resolvedTopic = topic;

    if (documentId) {
      const doc = pdfStore.get(documentId);
      if (!doc) {
        res.status(404).json({ error: 'Selected PDF document not found.' });
        return;
      }
      if (doc.status && doc.status !== 'READY') {
        res.status(422).json({
          error: 'The selected PDF is not ready yet. Please wait for processing to finish.',
        });
        return;
      }
      const chunks = getRepresentativeChunks(doc, 4600);
      const joined = chunks.map((c) => `[Page ${c.page}] ${c.text}`).join('\n\n').trim();
      if (joined.length < 40) {
        res.status(422).json({
          error: 'The selected PDF does not contain enough readable text to generate a quiz.',
        });
        return;
      }
      sourceContext = joined;
      if (!resolvedTopic) resolvedTopic = doc.name;
    }

    if (!resolvedTopic) {
      res
        .status(400)
        .json({ error: 'Please enter a quiz topic or select an uploaded PDF.' });
      return;
    }
    if (resolvedTopic.length > 200) {
      res.status(400).json({ error: 'Topic must be under 200 characters.' });
      return;
    }

    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on('close', onClose);
    try {
      const result = await generateQuizSet({
        topic: resolvedTopic,
        subject,
        subtopic,
        difficulty,
        count,
        format,
        language,
        sourceContext,
        signal: controller.signal,
      });

      if (!res.writableEnded) {
        res.json(result);
      }
    } finally {
      res.off('close', onClose);
    }
  } catch (error) {
    if (res.writableEnded) return;
    console.error(
      '[api/quiz/generate] error:',
      error instanceof Error ? error.message : error
    );
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

notesRouter.post('/generate', async (req: Request, res: Response) => {
  try {
    const body = req.body as Record<string, unknown> | undefined;
    const topic = typeof body?.topic === 'string' ? body.topic.trim() : '';
    const subject =
      typeof body?.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 80)
        : 'General Study';

    const documentId =
      typeof body?.documentId === 'string' && body.documentId.trim()
        ? body.documentId.trim()
        : undefined;

    let sourceContext: string | undefined;
    let resolvedTopic = topic;

    if (documentId) {
      const doc = pdfStore.get(documentId);
      if (!doc) {
        res.status(404).json({ error: 'Selected PDF document not found.' });
        return;
      }
      if (doc.status && doc.status !== 'READY') {
        res.status(422).json({
          error: 'The selected PDF is not ready yet. Please wait for processing to finish.',
        });
        return;
      }
      const chunks = getRepresentativeChunks(doc, 4800);
      const joined = chunks.map((c) => `[Page ${c.page}] ${c.text}`).join('\n\n').trim();
      if (joined.length < 40) {
        res.status(422).json({
          error: 'The selected PDF does not contain enough readable text to generate notes.',
        });
        return;
      }
      sourceContext = joined;
      if (!resolvedTopic) resolvedTopic = doc.name;
    }

    if (!resolvedTopic) {
      res
        .status(400)
        .json({ error: 'Please enter a topic or select an uploaded PDF.' });
      return;
    }
    if (resolvedTopic.length > 200) {
      res.status(400).json({ error: 'Topic must be under 200 characters.' });
      return;
    }

    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on('close', onClose);
    try {
      const note = await generateNotesDocument({
        topic: resolvedTopic,
        subject,
        sourceContext,
        signal: controller.signal,
      });

      if (!res.writableEnded) {
        res.json({ note });
      }
    } finally {
      res.off('close', onClose);
    }
  } catch (error) {
    if (res.writableEnded) return;
    console.error(
      '[api/notes/generate] error:',
      error instanceof Error ? error.message : error
    );
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
