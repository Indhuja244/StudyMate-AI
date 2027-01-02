import { Router, type Request, type Response } from 'express';
import {
  ALLOWED_TUTOR_STYLES,
  CONFIG,
  type TutorStyleKey,
} from '../config.ts';
import {
  generateTutorChatReply,
  generateTutorChatReplyStream,
  mapGeminiError,
  type HistoryTurn,
} from '../services/gemini.ts';

export const chatRouter = Router();

interface ValidatedChatPayload {
  messages: HistoryTurn[];
  tutorStyle: TutorStyleKey;
  systemInstruction: string;
}

function validateChatRequest(
  req: Request,
  res: Response
): ValidatedChatPayload | null {
  const body = req.body as Record<string, unknown> | undefined;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Invalid request body.' });
    return null;
  }

  const rawMessages = body.messages;
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
    res
      .status(400)
      .json({ error: 'Please include at least one message to send.' });
    return null;
  }

  if (rawMessages.length > CONFIG.maxMessagesPerRequest) {
    res.status(400).json({
      error: `Conversation history exceeds the maximum of ${CONFIG.maxMessagesPerRequest} messages per request.`,
    });
    return null;
  }

  const validatedMessages: HistoryTurn[] = [];
  for (const item of rawMessages) {
    if (typeof item !== 'object' || item === null) {
      res.status(400).json({ error: 'Invalid message format.' });
      return null;
    }
    const msg = item as Record<string, unknown>;
    const role = msg.role;
    const content = msg.content;
    if (role !== 'user' && role !== 'assistant') {
      res.status(400).json({ error: 'Invalid message role.' });
      return null;
    }
    if (typeof content !== 'string' || !content.trim()) {
      res.status(400).json({ error: 'Message content cannot be empty.' });
      return null;
    }
    if (content.length > CONFIG.maxMessageLength) {
      res.status(400).json({
        error: `Each message must be under ${CONFIG.maxMessageLength} characters.`,
      });
      return null;
    }
    validatedMessages.push({
      role,
      content: content.trim(),
    });
  }

  const lastMessage = validatedMessages[validatedMessages.length - 1];
  if (lastMessage.role !== 'user') {
    res
      .status(400)
      .json({ error: 'The latest message in the request must be from the user.' });
    return null;
  }

  const rawStyle = body.tutorStyle;
  const tutorStyle: TutorStyleKey =
    typeof rawStyle === 'string' &&
    (ALLOWED_TUTOR_STYLES as readonly string[]).includes(rawStyle)
      ? (rawStyle as TutorStyleKey)
      : 'clear';

  const rawInstruction = body.systemInstruction;
  const systemInstruction =
    typeof rawInstruction === 'string'
      ? rawInstruction.slice(0, CONFIG.maxSystemInstructionLength)
      : '';

  return {
    messages: validatedMessages,
    tutorStyle,
    systemInstruction,
  };
}

function attachAbortSignal(res: Response): AbortController {
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });
  return controller;
}

chatRouter.post('/', async (req: Request, res: Response) => {
  const payload = validateChatRequest(req, res);
  if (!payload) return;

  const controller = attachAbortSignal(res);
  try {
    const result = await generateTutorChatReply({
      ...payload,
      signal: controller.signal,
    });

    if (!res.writableEnded) {
      res.status(200).json(result);
    }
  } catch (error) {
    if (controller.signal.aborted || res.writableEnded) return;
    console.error('[api/chat] error:', error instanceof Error ? error.message : error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

chatRouter.post('/stream', async (req: Request, res: Response) => {
  const payload = validateChatRequest(req, res);
  if (!payload) return;

  const controller = attachAbortSignal(res);

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const writeEvent = (eventName: string, data: unknown) => {
    if (res.writableEnded || controller.signal.aborted) return;
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const result = await generateTutorChatReplyStream(
      {
        ...payload,
        signal: controller.signal,
      },
      (replySoFar) => {
        writeEvent('partial', { reply: replySoFar });
      }
    );

    if (!controller.signal.aborted && !res.writableEnded) {
      writeEvent('done', result);
      res.end();
    }
  } catch (error) {
    if (controller.signal.aborted || res.writableEnded) return;
    console.error(
      '[api/chat/stream] error:',
      error instanceof Error ? error.message : error
    );
    const mapped = mapGeminiError(error);
    writeEvent('error', { status: mapped.status, error: mapped.message });
    res.end();
  }
});

