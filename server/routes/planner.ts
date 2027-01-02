import { Router, type Request, type Response } from 'express';
import {
  buildStudyTimetable,
  TimetableValidationError,
  validateNoOverlap,
  type DifficultyLevel,
  type ExistingSessionSlot,
  type PriorityLevel,
  type SubjectScheduleInput,
} from '../services/scheduler.ts';
import { generateTimetableTips } from '../services/gemini.ts';

export const plannerRouter = Router();

const DEFAULT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function parseTopicList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
      .slice(0, 30);
  }
  if (typeof raw === 'string') {
    return raw
      .split(/[\n,;]+/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 30);
  }
  return [];
}

function normalizeSubjects(body: Record<string, unknown>): SubjectScheduleInput[] {
  // Support both new `subjects` array and legacy `entries` array
  const rawList = Array.isArray(body.subjects)
    ? body.subjects
    : Array.isArray(body.entries)
    ? body.entries
    : [];

  return rawList
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((obj) => {
      const subject = typeof obj.subject === 'string' ? obj.subject.trim() : '';
      const examDate = typeof obj.examDate === 'string' ? obj.examDate.trim() : '';
      const priority: PriorityLevel =
        obj.priority === 'High' || obj.priority === 'Low' ? obj.priority : 'Medium';
      const difficulty: DifficultyLevel =
        obj.difficulty === 'Hard' || obj.difficulty === 'Easy' ? obj.difficulty : 'Medium';

      const topics = Array.isArray(obj.topics) || typeof obj.topics === 'string'
        ? parseTopicList(obj.topics)
        : typeof obj.topic === 'string' && obj.topic.trim()
        ? parseTopicList(obj.topic)
        : [];

      const completedTopics = parseTopicList(obj.completedTopics);

      return {
        subject,
        topics,
        completedTopics,
        examDate,
        priority,
        difficulty,
      };
    });
}

plannerRouter.post('/generate', async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const subjects = normalizeSubjects(body);

    const availableDays = Array.isArray(body.availableDays)
      ? body.availableDays.filter((d): d is string => typeof d === 'string')
      : DEFAULT_DAYS;

    const rawDaily = Number(
      body.dailyMinutes !== undefined
        ? body.dailyMinutes
        : body.dailyHours !== undefined
        ? Number(body.dailyHours) * 60
        : 120
    );
    const rawSession = Number(body.sessionLength ?? body.sessionMinutes ?? 45);
    const rawBreak = Number(body.breakMinutes ?? 10);

    // Map legacy time-of-day preference if startTime/endTime not explicitly supplied
    let startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
    let endTime = typeof body.endTime === 'string' ? body.endTime.trim() : '';
    if (!startTime || !endTime) {
      const pref = typeof body.preference === 'string' ? body.preference : 'balanced';
      if (pref === 'morning') {
        startTime = startTime || '08:00';
        endTime = endTime || '12:00';
      } else if (pref === 'afternoon') {
        startTime = startTime || '13:00';
        endTime = endTime || '18:00';
      } else if (pref === 'evening') {
        startTime = startTime || '17:00';
        endTime = endTime || '22:00';
      } else {
        startTime = startTime || '09:00';
        endTime = endTime || '20:00';
      }
    }

    const studentName =
      typeof body.studentName === 'string' ? body.studentName.trim().slice(0, 80) : undefined;

    const result = buildStudyTimetable({
      studentName,
      subjects,
      availableDays,
      dailyMinutes: rawDaily,
      startTime,
      endTime,
      breakMinutes: rawBreak,
      sessionLength: rawSession,
    });

    // Optional non-blocking AI recommendations — never fails or stalls timetable generation
    if (body.includeAiTips !== false && result.sessions.length > 0) {
      const tipsController = new AbortController();
      const onClose = () => {
        if (!res.writableEnded) tipsController.abort();
      };
      res.on('close', onClose);
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeoutPromise = new Promise<string[]>((resolve) => {
          timer = setTimeout(() => {
            tipsController.abort();
            resolve([]);
          }, 2000);
        });
        const aiTips = await Promise.race([
          generateTimetableTips({
            studentName,
            subjects: subjects.map((s) => ({
              subject: s.subject,
              examDate: s.examDate,
              priority: s.priority || 'Medium',
              difficulty: s.difficulty || 'Medium',
            })),
            insufficientTime: result.insufficientTime,
            signal: tipsController.signal,
          }),
          timeoutPromise,
        ]);
        if (aiTips.length > 0) {
          result.recommendations = aiTips;
        }
      } catch {
        // Keep deterministic recommendations silently
      } finally {
        if (timer !== undefined) clearTimeout(timer);
        res.off('close', onClose);
      }
    }

    if (!res.writableEnded) {
      res.json({
        ...result,
        // Backward compatibility for callers reading `tasks`
        tasks: result.sessions,
      });
    }
  } catch (error) {
    if (error instanceof TimetableValidationError) {
      res.status(error.statusCode).json({ error: error.message });
      return;
    }
    console.error(
      '[api/planner/generate] error:',
      error instanceof Error ? error.message : error
    );
    res.status(500).json({ error: 'Unable to build study timetable right now.' });
  }
});

plannerRouter.post('/validate', (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const candidate = body.candidate as ExistingSessionSlot | undefined;
  const existing = Array.isArray(body.existing)
    ? (body.existing as ExistingSessionSlot[])
    : [];
  const excludeId = typeof body.excludeId === 'string' ? body.excludeId : undefined;

  if (!candidate || typeof candidate !== 'object') {
    res.status(400).json({ valid: false, message: 'Candidate session is required.' });
    return;
  }

  const check = validateNoOverlap(candidate, existing, excludeId);
  if (!check.valid) {
    res.status(409).json(check);
    return;
  }
  res.json(check);
});
