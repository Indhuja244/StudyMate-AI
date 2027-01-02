export type PriorityLevel = 'High' | 'Medium' | 'Low';
export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';
export type StudyActivityType = 'Study' | 'Revision' | 'Practice' | 'Buffer';

export interface SubjectScheduleInput {
  subject: string;
  topics?: string[];
  completedTopics?: string[];
  examDate: string;
  priority?: PriorityLevel;
  difficulty?: DifficultyLevel;
}

export interface TimetableGenerationInput {
  studentName?: string;
  subjects: SubjectScheduleInput[];
  availableDays: string[];
  dailyMinutes: number;
  startTime: string; // HH:MM (24-hour)
  endTime: string; // HH:MM (24-hour)
  breakMinutes: number;
  sessionLength: number;
  today?: string; // Optional override (YYYY-MM-DD) for deterministic testing
}

export interface ScheduledStudySession {
  subject: string;
  topic: string;
  examDate: string;
  date: string; // YYYY-MM-DD
  scheduledDay: string; // e.g., "Mon, Dec 30"
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  scheduledSlot: string; // e.g., "09:00 AM - 09:45 AM"
  durationMinutes: number;
  priority: PriorityLevel;
  difficulty: DifficultyLevel;
  activityType: StudyActivityType;
}

export interface TimetableStats {
  totalSessions: number;
  totalMinutes: number;
  studyDaysUsed: number;
  pendingTopicsCount: number;
  completedTopicsCount: number;
  insufficientTime: boolean;
  requiredMinutesEstimate: number;
  availableMinutesTotal: number;
}

export interface TimetableResult {
  studentName?: string;
  sessions: ScheduledStudySession[];
  warnings: string[];
  recommendations: string[];
  insufficientTime: boolean;
  stats: TimetableStats;
}

export interface ExistingSessionSlot {
  id?: string;
  date?: string;
  scheduledDay: string;
  startTime?: string;
  endTime?: string;
  scheduledSlot: string;
  durationMinutes: number;
  topic?: string;
  subject?: string;
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const DAY_NAME_TO_INDEX: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

const PRIORITY_WEIGHT: Record<PriorityLevel, number> = {
  High: 1.5,
  Medium: 1.0,
  Low: 0.7,
};

const DIFFICULTY_WEIGHT: Record<DifficultyLevel, number> = {
  Hard: 1.5,
  Medium: 1.15,
  Easy: 0.85,
};

const BASE_SESSIONS_BY_DIFFICULTY: Record<DifficultyLevel, number> = {
  Hard: 3,
  Medium: 2,
  Easy: 1,
};

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseTimeToMinutes(timeStr: string): number | null {
  const trimmed = timeStr.trim();
  const match24 = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (match24) {
    const h = Number(match24[1]);
    const m = Number(match24[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
    return null;
  }
  const match12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(trimmed);
  if (match12) {
    let h = Number(match12[1]);
    const m = Number(match12[2]);
    const mer = match12[3].toUpperCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (mer === 'AM' && h === 12) h = 0;
    if (mer === 'PM' && h !== 12) h += 12;
    return h * 60 + m;
  }
  return null;
}

export function formatMinutesTo24h(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatMinutesTo12h(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(clamped / 60);
  const m = clamped % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix}`;
}

function parseUtcDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDayLabel(dateStr: string): string {
  const dt = parseUtcDate(dateStr);
  return `${WEEKDAY_NAMES[dt.getUTCDay()]}, ${MONTH_NAMES[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
}

function daysBetween(fromIso: string, toIso: string): number {
  const diffMs = parseUtcDate(toIso).getTime() - parseUtcDate(fromIso).getTime();
  return Math.round(diffMs / 86_400_000);
}

function normalizeAvailableDays(rawDays: string[]): number[] {
  const set = new Set<number>();
  for (const raw of rawDays) {
    const key = raw.trim().toLowerCase();
    if (key in DAY_NAME_TO_INDEX) {
      set.add(DAY_NAME_TO_INDEX[key]);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

function extractTimeRange(slot: ExistingSessionSlot): { start: number; end: number } | null {
  if (slot.startTime && slot.endTime) {
    const s = parseTimeToMinutes(slot.startTime);
    const e = parseTimeToMinutes(slot.endTime);
    if (s !== null && e !== null && e > s) return { start: s, end: e };
  }
  const slotStr = slot.scheduledSlot || '';
  const parts = slotStr.split(/\s*[-–]\s*/);
  if (parts.length === 2) {
    const s = parseTimeToMinutes(parts[0]);
    const e = parseTimeToMinutes(parts[1]);
    if (s !== null && e !== null && e > s) return { start: s, end: e };
  }
  const singleStart = parseTimeToMinutes(slotStr);
  if (singleStart !== null) {
    const dur = Math.max(5, Math.min(600, Math.round(slot.durationMinutes || 45)));
    return { start: singleStart, end: Math.min(1440, singleStart + dur) };
  }
  return null;
}

export function validateNoOverlap(
  candidate: ExistingSessionSlot,
  existing: ExistingSessionSlot[],
  excludeId?: string
): { valid: boolean; conflict?: ExistingSessionSlot; message?: string } {
  const candidateRange = extractTimeRange(candidate);
  if (!candidateRange) {
    return {
      valid: false,
      message: 'Please provide a valid time slot (e.g., 09:00 AM - 09:45 AM or 09:00).',
    };
  }

  const candKey = (candidate.date || candidate.scheduledDay || '').trim().toLowerCase();
  if (!candKey) {
    return { valid: false, message: 'Please specify a date or day for the session.' };
  }

  for (const other of existing) {
    if (excludeId && other.id && other.id === excludeId) continue;
    const otherKey = (other.date || other.scheduledDay || '').trim().toLowerCase();
    if (otherKey !== candKey) continue;

    const otherRange = extractTimeRange(other);
    if (!otherRange) continue;

    if (candidateRange.start < otherRange.end && candidateRange.end > otherRange.start) {
      const label = other.topic ? `"${other.topic}"` : other.subject || 'another session';
      return {
        valid: false,
        conflict: other,
        message: `Time conflict with ${label} (${formatMinutesTo12h(
          otherRange.start
        )} - ${formatMinutesTo12h(otherRange.end)}) on ${
          other.scheduledDay || other.date
        }.`,
      };
    }
  }

  return { valid: true };
}

interface WorkItem {
  subject: string;
  topic: string;
  examDate: string;
  priority: PriorityLevel;
  difficulty: DifficultyLevel;
  activityType: StudyActivityType;
  score: number;
  subjectOrder: number;
}

export class TimetableValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'TimetableValidationError';
    this.statusCode = statusCode;
  }
}

export function buildStudyTimetable(input: TimetableGenerationInput): TimetableResult {
  const todayIso = input.today && isValidIsoDate(input.today)
    ? input.today
    : new Date().toISOString().slice(0, 10);

  if (!Array.isArray(input.subjects) || input.subjects.length === 0) {
    throw new TimetableValidationError('Please add at least one subject to generate a timetable.');
  }
  if (input.subjects.length > 12) {
    throw new TimetableValidationError('Please include at most 12 subjects per timetable.');
  }

  const availableDayIndices = normalizeAvailableDays(input.availableDays || []);
  if (availableDayIndices.length === 0) {
    throw new TimetableValidationError('Please select at least one available study day.');
  }

  const startMins = parseTimeToMinutes(input.startTime || '');
  const endMins = parseTimeToMinutes(input.endTime || '');
  if (startMins === null || endMins === null) {
    throw new TimetableValidationError('Preferred start and end times must be valid (HH:MM).');
  }
  if (endMins <= startMins) {
    throw new TimetableValidationError('Preferred study end time must be after the start time.');
  }

  const windowMinutes = endMins - startMins;
  const breakMinutes = Math.round(input.breakMinutes);
  const sessionLength = Math.round(input.sessionLength);
  const dailyMinutes = Math.round(input.dailyMinutes);

  if (!Number.isFinite(dailyMinutes) || dailyMinutes <= 0) {
    throw new TimetableValidationError('Daily available study time must be a positive duration.');
  }
  if (dailyMinutes > 720) {
    throw new TimetableValidationError('Daily available study time cannot exceed 12 hours (720 minutes).');
  }
  if (!Number.isFinite(sessionLength) || sessionLength < 20 || sessionLength > 120) {
    throw new TimetableValidationError('Session length must be between 20 and 120 minutes.');
  }
  if (!Number.isFinite(breakMinutes) || breakMinutes < 0 || breakMinutes > 60) {
    throw new TimetableValidationError('Break duration must be between 0 and 60 minutes.');
  }
  if (sessionLength > windowMinutes) {
    throw new TimetableValidationError(
      `Your daily time window (${windowMinutes} min) is shorter than one study session (${sessionLength} min). Please widen your time range or shorten session length.`
    );
  }
  if (breakMinutes >= windowMinutes) {
    throw new TimetableValidationError('Break duration must be shorter than your daily study window.');
  }

  const warnings: string[] = [];
  const effectiveDailyStudyCap = Math.min(dailyMinutes, windowMinutes);
  if (dailyMinutes > windowMinutes) {
    warnings.push(
      `Your preferred time window provides ${windowMinutes} min/day, so daily study time was capped from ${dailyMinutes} min to fit inside ${formatMinutesTo12h(
        startMins
      )} – ${formatMinutesTo12h(endMins)}.`
    );
  }

  // Validate and normalize subjects
  let totalPendingTopics = 0;
  let totalCompletedTopics = 0;
  const normalizedSubjects = input.subjects.map((raw, idx) => {
    const subject = (raw.subject || '').trim().slice(0, 80);
    if (!subject) {
      throw new TimetableValidationError(`Subject #${idx + 1} cannot be empty.`);
    }
    const examDate = (raw.examDate || '').trim();
    if (!isValidIsoDate(examDate)) {
      throw new TimetableValidationError(
        `Exam date for "${subject}" is invalid. Please use YYYY-MM-DD format.`
      );
    }
    const daysLeft = daysBetween(todayIso, examDate);
    if (daysLeft < 0) {
      throw new TimetableValidationError(
        `Exam date for "${subject}" (${examDate}) is in the past. Please choose today or a future date.`
      );
    }

    const priority: PriorityLevel =
      raw.priority === 'High' || raw.priority === 'Low' ? raw.priority : 'Medium';
    const difficulty: DifficultyLevel =
      raw.difficulty === 'Hard' || raw.difficulty === 'Easy' ? raw.difficulty : 'Medium';

    const rawTopics = Array.isArray(raw.topics)
      ? raw.topics.map((t) => t.trim()).filter(Boolean)
      : [];
    const completedSet = new Set(
      (Array.isArray(raw.completedTopics) ? raw.completedTopics : [])
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
    );

    const uniqueTopics: string[] = [];
    const seen = new Set<string>();
    for (const t of rawTopics) {
      const k = t.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        uniqueTopics.push(t.slice(0, 140));
      }
    }

    const completedTopics = uniqueTopics.filter((t) => completedSet.has(t.toLowerCase()));
    const pendingTopics = uniqueTopics.filter((t) => !completedSet.has(t.toLowerCase()));
    totalCompletedTopics += completedTopics.length;
    totalPendingTopics += pendingTopics.length;

    if (uniqueTopics.length > 0 && pendingTopics.length === 0) {
      warnings.push(
        `All topics for "${subject}" are marked completed — added one light revision session before its exam.`
      );
    }

    return {
      subject,
      examDate,
      daysLeft,
      priority,
      difficulty,
      pendingTopics,
      allCompleted: uniqueTopics.length > 0 && pendingTopics.length === 0,
      subjectOrder: idx,
    };
  });

  const latestDaysLeft = Math.max(...normalizedSubjects.map((s) => s.daysLeft));
  const horizonDays = Math.min(28, Math.max(1, latestDaysLeft + 1));

  // Collect available calendar dates up to the horizon (before/on latest exam date)
  const availableDates: string[] = [];
  const startDate = parseUtcDate(todayIso);
  for (let offset = 0; offset < horizonDays; offset++) {
    const dt = new Date(startDate.getTime() + offset * 86_400_000);
    const iso = formatUtcIsoDate(dt);
    if (availableDayIndices.includes(dt.getUTCDay())) {
      availableDates.push(iso);
    }
  }

  if (availableDates.length === 0) {
    throw new TimetableValidationError(
      'None of your selected study days fall before your earliest/latest exam dates. Please select additional study days or adjust your exam dates.'
    );
  }

  // Check if any subject exam occurs before any available study day
  for (const subj of normalizedSubjects) {
    const eligibleDays = availableDates.filter((d) => d <= subj.examDate);
    if (eligibleDays.length === 0) {
      warnings.push(
        `No selected study days occur on or before the "${subj.subject}" exam (${subj.examDate}). Consider enabling today or additional weekdays.`
      );
    }
  }

  // Build same-exam-date detection note
  const examsByDate = new Map<string, string[]>();
  for (const s of normalizedSubjects) {
    const list = examsByDate.get(s.examDate) ?? [];
    list.push(s.subject);
    examsByDate.set(s.examDate, list);
  }
  examsByDate.forEach((names, date) => {
    if (names.length > 1) {
      warnings.push(
        `Multiple exams share ${date}: ${names.join(', ')}. Sessions were interleaved to balance preparation.`
      );
    }
  });

  // Build work queue deterministically
  const workQueue: WorkItem[] = [];
  for (const subj of normalizedSubjects) {
    const urgencyFactor = 1 / Math.max(1, Math.min(subj.daysLeft + 1, 21));
    const baseScore =
      PRIORITY_WEIGHT[subj.priority] *
      DIFFICULTY_WEIGHT[subj.difficulty] *
      (1 + urgencyFactor * 8);

    if (subj.allCompleted) {
      workQueue.push({
        subject: subj.subject,
        topic: `Quick revision: ${subj.subject}`,
        examDate: subj.examDate,
        priority: subj.priority,
        difficulty: subj.difficulty,
        activityType: 'Revision',
        score: baseScore * 0.8,
        subjectOrder: subj.subjectOrder,
      });
      continue;
    }

    if (subj.pendingTopics.length > 0) {
      for (const topic of subj.pendingTopics) {
        workQueue.push({
          subject: subj.subject,
          topic,
          examDate: subj.examDate,
          priority: subj.priority,
          difficulty: subj.difficulty,
          activityType: 'Study',
          score: baseScore * 1.15,
          subjectOrder: subj.subjectOrder,
        });
      }
      // Practice session for pending topics
      workQueue.push({
        subject: subj.subject,
        topic: `Practice problems: ${subj.pendingTopics.slice(0, 2).join(', ')}`,
        examDate: subj.examDate,
        priority: subj.priority,
        difficulty: subj.difficulty,
        activityType: 'Practice',
        score: baseScore * 0.95,
        subjectOrder: subj.subjectOrder,
      });
      // Revision session before exam
      workQueue.push({
        subject: subj.subject,
        topic: `Exam revision: ${subj.subject}`,
        examDate: subj.examDate,
        priority: subj.priority,
        difficulty: subj.difficulty,
        activityType: 'Revision',
        score: baseScore * 0.85,
        subjectOrder: subj.subjectOrder,
      });
    } else {
      const studyCount = BASE_SESSIONS_BY_DIFFICULTY[subj.difficulty];
      for (let i = 1; i <= studyCount; i++) {
        workQueue.push({
          subject: subj.subject,
          topic:
            studyCount === 1
              ? `Core concepts review`
              : `Core concepts — Part ${i}`,
          examDate: subj.examDate,
          priority: subj.priority,
          difficulty: subj.difficulty,
          activityType: 'Study',
          score: baseScore * (1.1 - i * 0.05),
          subjectOrder: subj.subjectOrder,
        });
      }
      if (subj.difficulty === 'Hard' || subj.priority === 'High') {
        workQueue.push({
          subject: subj.subject,
          topic: `Problem-solving & practice`,
          examDate: subj.examDate,
          priority: subj.priority,
          difficulty: subj.difficulty,
          activityType: 'Practice',
          score: baseScore * 0.92,
          subjectOrder: subj.subjectOrder,
        });
      }
      workQueue.push({
        subject: subj.subject,
        topic: `Pre-exam revision summary`,
        examDate: subj.examDate,
        priority: subj.priority,
        difficulty: subj.difficulty,
        activityType: 'Revision',
        score: baseScore * 0.82,
        subjectOrder: subj.subjectOrder,
      });
    }
  }

  // Sort strictly by exam urgency + priority/difficulty weight
  workQueue.sort((a, b) => {
    if (a.examDate !== b.examDate) return a.examDate.localeCompare(b.examDate);
    if (Math.abs(b.score - a.score) > 0.001) return b.score - a.score;
    return a.subjectOrder - b.subjectOrder;
  });

  // Estimate maximum slots per day respecting window, break, and daily cap
  let maxSlotsPerDay = 0;
  {
    let cursor = startMins;
    let used = 0;
    while (cursor + sessionLength <= endMins && used + sessionLength <= effectiveDailyStudyCap) {
      maxSlotsPerDay += 1;
      used += sessionLength;
      cursor += sessionLength + breakMinutes;
    }
  }

  // Also calculate remaining capacity per day dynamically allowing final shorter session (>=20 min)
  const requiredMinutesEstimate = workQueue.length * sessionLength;
  const availableMinutesTotal = availableDates.length * Math.max(sessionLength, maxSlotsPerDay * sessionLength);

  // Schedule sessions chronologically avoiding overlaps & excessive consecutive repeats
  const sessions: ScheduledStudySession[] = [];
  const remaining = [...workQueue];
  let studyDaysUsed = 0;

  for (const dateIso of availableDates) {
    if (remaining.length === 0) break;
    let cursor = startMins;
    let usedStudyMins = 0;
    let consecutiveSameSubject = 0;
    let lastSubject = '';
    let placedToday = 0;

    while (usedStudyMins < effectiveDailyStudyCap && cursor < endMins) {
      const remainingWindow = endMins - cursor;
      const remainingDaily = effectiveDailyStudyCap - usedStudyMins;
      const maxFit = Math.min(remainingWindow, remainingDaily);
      if (maxFit < 20) break;

      const blockDuration = maxFit >= sessionLength ? sessionLength : maxFit;

      // Pick eligible item whose examDate >= dateIso
      const eligibleIndices = remaining
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => item.examDate >= dateIso);

      if (eligibleIndices.length === 0) break;

      // Prefer a different subject if lastSubject ran consecutively
      let chosen = eligibleIndices[0];
      if (lastSubject && consecutiveSameSubject >= 1 && eligibleIndices.length > 1) {
        const alternative = eligibleIndices.find((e) => e.item.subject !== lastSubject);
        if (alternative) {
          // Only switch if urgent exam isn't today
          const topDaysLeft = daysBetween(dateIso, chosen.item.examDate);
          if (topDaysLeft >= 1) {
            chosen = alternative;
          }
        }
      }

      // If exam is within 1 day and we have revision queued, prioritize study before revision
      const [picked] = remaining.splice(chosen.idx, 1);

      const sessionStart = cursor;
      const sessionEnd = sessionStart + blockDuration;
      sessions.push({
        subject: picked.subject,
        topic: picked.topic,
        examDate: picked.examDate,
        date: dateIso,
        scheduledDay: formatDayLabel(dateIso),
        startTime: formatMinutesTo24h(sessionStart),
        endTime: formatMinutesTo24h(sessionEnd),
        scheduledSlot: `${formatMinutesTo12h(sessionStart)} - ${formatMinutesTo12h(sessionEnd)}`,
        durationMinutes: blockDuration,
        priority: picked.priority,
        difficulty: picked.difficulty,
        activityType: picked.activityType,
      });

      usedStudyMins += blockDuration;
      placedToday += 1;

      if (picked.subject === lastSubject) {
        consecutiveSameSubject += 1;
      } else {
        lastSubject = picked.subject;
        consecutiveSameSubject = 1;
      }

      // Insert break (add extra 5 min recovery after 2 consecutive sessions)
      const restBonus = placedToday >= 2 && breakMinutes > 0 ? 5 : 0;
      cursor = sessionEnd + breakMinutes + restBonus;
    }

    if (placedToday > 0) {
      studyDaysUsed += 1;
    }
  }

  // Add a buffer session if there is slack time on the last day used and plan spans >= 2 days
  if (remaining.length === 0 && studyDaysUsed >= 2) {
    const lastDate = sessions[sessions.length - 1]?.date;
    if (lastDate) {
      const sameDaySessions = sessions.filter((s) => s.date === lastDate);
      const dayStudyMins = sameDaySessions.reduce((acc, s) => acc + s.durationMinutes, 0);
      const lastEnd = Math.max(...sameDaySessions.map((s) => parseTimeToMinutes(s.endTime) ?? 0));
      const bufferStart = lastEnd + breakMinutes;
      const bufferDur = Math.min(30, effectiveDailyStudyCap - dayStudyMins, endMins - bufferStart);
      if (bufferDur >= 20) {
        sessions.push({
          subject: normalizedSubjects[0].subject,
          topic: 'Buffer & catch-up review',
          examDate: normalizedSubjects[0].examDate,
          date: lastDate,
          scheduledDay: formatDayLabel(lastDate),
          startTime: formatMinutesTo24h(bufferStart),
          endTime: formatMinutesTo24h(bufferStart + bufferDur),
          scheduledSlot: `${formatMinutesTo12h(bufferStart)} - ${formatMinutesTo12h(
            bufferStart + bufferDur
          )}`,
          durationMinutes: bufferDur,
          priority: 'Low',
          difficulty: 'Easy',
          activityType: 'Buffer',
        });
      }
    }
  }

  const insufficientTime = remaining.length > 0;
  if (insufficientTime) {
    const missedSubjects = Array.from(new Set(remaining.map((r) => r.subject))).join(', ');
    warnings.push(
      `Insufficient available study time: ${remaining.length} planned session${
        remaining.length === 1 ? '' : 's'
      } (${missedSubjects}) could not fit before the exam dates. Increase daily hours, enable more study days, or shorten session length.`
    );
  }

  // Final overlap invariant check (defensive guarantee)
  for (let i = 0; i < sessions.length; i++) {
    const check = validateNoOverlap(
      { ...sessions[i], id: `s-${i}` },
      sessions.slice(0, i).map((s, idx) => ({ ...s, id: `s-${idx}` }))
    );
    if (!check.valid) {
      throw new TimetableValidationError(
        'Internal scheduling overlap detected. Please adjust your study window and retry.',
        500
      );
    }
  }

  const totalMinutes = sessions.reduce((acc, s) => acc + s.durationMinutes, 0);

  const recommendations: string[] = [];
  const nearest = [...normalizedSubjects].sort((a, b) => a.daysLeft - b.daysLeft)[0];
  if (nearest) {
    recommendations.push(
      `Prioritize "${nearest.subject}" first — its exam is ${
        nearest.daysLeft === 0
          ? 'today'
          : nearest.daysLeft === 1
          ? 'tomorrow'
          : `in ${nearest.daysLeft} days`
      }.`
    );
  }
  const hardSubjects = normalizedSubjects.filter((s) => s.difficulty === 'Hard');
  if (hardSubjects.length > 0) {
    recommendations.push(
      `Use active recall and timed practice sets for ${hardSubjects
        .map((s) => s.subject)
        .join(', ')} rather than passive rereading.`
    );
  }
  if (breakMinutes >= 10) {
    recommendations.push(
      `Step away from screens during your ${breakMinutes}-minute breaks to prevent fatigue and improve retention.`
    );
  } else {
    recommendations.push(
      'Consider adding at least a 10-minute break between consecutive sessions for sustained focus.'
    );
  }

  return {
    studentName: input.studentName?.trim() || undefined,
    sessions,
    warnings,
    recommendations,
    insufficientTime,
    stats: {
      totalSessions: sessions.length,
      totalMinutes,
      studyDaysUsed,
      pendingTopicsCount: totalPendingTopics,
      completedTopicsCount: totalCompletedTopics,
      insufficientTime,
      requiredMinutesEstimate,
      availableMinutesTotal,
    },
  };
}
