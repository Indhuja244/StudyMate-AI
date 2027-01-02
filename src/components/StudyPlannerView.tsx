import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  LayoutList,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  generateTimetableApi,
  type TimetableApiResponse,
  type TimetableSubjectInput,
} from '../services/api';
import type { DifficultyLevel, StudyActivityType, StudyTask } from '../types';
import { RobotMascot } from './RobotMascot';

interface StudyPlannerViewProps {
  tasks: StudyTask[];
  defaultStudentName?: string;
  onAddTask: (task: Omit<StudyTask, 'id' | 'completed'>) => void;
  onAddTasksBulk: (
    tasks: Array<Omit<StudyTask, 'id' | 'completed'>>,
    replaceExisting?: boolean
  ) => void;
  onUpdateTask: (task: StudyTask) => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onResetTasks: () => void;
}

type TaskFilter = 'all' | 'upcoming' | 'completed';
type ViewMode = 'daily' | 'weekly';

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const ACTIVITIES: StudyActivityType[] = ['Study', 'Practice', 'Revision', 'Buffer'];

const DEFAULT_EXAM_DATE = (offsetDays = 14) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};

const TODAY_ISO = () => new Date().toISOString().slice(0, 10);

function parseTimeToMins(raw: string): number | null {
  const s = (raw || '').trim();
  const m24 = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (m24) {
    const h = Number(m24[1]);
    const m = Number(m24[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
    return null;
  }
  const m12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(s);
  if (m12) {
    let h = Number(m12[1]);
    const m = Number(m12[2]);
    const mer = m12[3].toUpperCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) return null;
    if (mer === 'AM' && h === 12) h = 0;
    if (mer === 'PM' && h !== 12) h += 12;
    return h * 60 + m;
  }
  return null;
}

function formatMins12h(total: number): string {
  const c = ((Math.round(total) % 1440) + 1440) % 1440;
  const h24 = Math.floor(c / 60);
  const m = c % 60;
  const mer = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${mer}`;
}

function extractSlotRange(task: Pick<StudyTask, 'startTime' | 'endTime' | 'scheduledSlot' | 'durationMinutes'>): { start: number; end: number } | null {
  if (task.startTime && task.endTime) {
    const s = parseTimeToMins(task.startTime);
    const e = parseTimeToMins(task.endTime);
    if (s !== null && e !== null && e > s) return { start: s, end: e };
  }
  const parts = (task.scheduledSlot || '').split(/\s*[-–]\s*/);
  if (parts.length === 2) {
    const s = parseTimeToMins(parts[0]);
    const e = parseTimeToMins(parts[1]);
    if (s !== null && e !== null && e > s) return { start: s, end: e };
  }
  const single = parseTimeToMins(task.scheduledSlot || '');
  if (single !== null) {
    return { start: single, end: Math.min(1440, single + Math.max(5, task.durationMinutes || 45)) };
  }
  return null;
}

function checkConflict(
  candidate: Pick<StudyTask, 'date' | 'scheduledDay' | 'startTime' | 'endTime' | 'scheduledSlot' | 'durationMinutes'>,
  existing: StudyTask[],
  excludeId?: string
): string | null {
  const candRange = extractSlotRange(candidate);
  if (!candRange) {
    return 'Please enter a valid time slot (e.g., 09:00 AM - 09:45 AM or 17:00).';
  }
  const candKey = (candidate.date || candidate.scheduledDay || '').trim().toLowerCase();
  if (!candKey) return 'Please specify a scheduled day or date.';

  for (const other of existing) {
    if (excludeId && other.id === excludeId) continue;
    const otherKey = (other.date || other.scheduledDay || '').trim().toLowerCase();
    if (otherKey !== candKey) continue;
    const otherRange = extractSlotRange(other);
    if (!otherRange) continue;
    if (candRange.start < otherRange.end && candRange.end > otherRange.start) {
      return `Time conflict with "${other.topic}" (${formatMins12h(otherRange.start)} – ${formatMins12h(otherRange.end)}) on ${other.scheduledDay || other.date}.`;
    }
  }
  return null;
}

function daysUntil(isoDate: string): number {
  const today = new Date();
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return 0;
  const target = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  return Math.round((target - base) / 86_400_000);
}

function formatTotalHours(minutes: number): string {
  const hrs = minutes / 60;
  return hrs >= 1 ? `${hrs.toFixed(hrs % 1 === 0 ? 0 : 1)}h` : `${minutes}m`;
}

export function StudyPlannerView({
  tasks,
  defaultStudentName = '',
  onAddTask,
  onAddTasksBulk,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
  onResetTasks,
}: StudyPlannerViewProps) {
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('weekly');
  const [selectedDateKey, setSelectedDateKey] = useState<string>('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Manual add task state
  const [subject, setSubject] = useState('Computer Science');
  const [topic, setTopic] = useState('');
  const [examDate, setExamDate] = useState(() => DEFAULT_EXAM_DATE(14));
  const [taskDate, setTaskDate] = useState(TODAY_ISO);
  const [startTimeInput, setStartTimeInput] = useState('17:00');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [priority, setPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [activityType, setActivityType] = useState<StudyActivityType>('Study');
  const [addError, setAddError] = useState<string | null>(null);

  // Inline task editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<StudyTask | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  // Deterministic timetable generator state
  const [showGenerator, setShowGenerator] = useState(false);
  const [studentName, setStudentName] = useState(defaultStudentName);
  const [subjects, setSubjects] = useState<TimetableSubjectInput[]>([
    {
      subject: 'Computer Science',
      topics: 'Binary Trees, Graph Traversal, Dynamic Programming',
      completedTopics: '',
      examDate: DEFAULT_EXAM_DATE(10),
      priority: 'High',
      difficulty: 'Hard',
    },
    {
      subject: 'Mathematics',
      topics: 'Linear Transformations, Eigenvalues',
      completedTopics: '',
      examDate: DEFAULT_EXAM_DATE(14),
      priority: 'Medium',
      difficulty: 'Medium',
    },
  ]);
  const [availableDays, setAvailableDays] = useState<string[]>([
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
  ]);
  const [dailyHours, setDailyHours] = useState(2.5);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [breakMinutes, setBreakMinutes] = useState(10);
  const [sessionLength, setSessionLength] = useState(45);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<TimetableApiResponse | null>(null);
  const genAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      genAbortRef.current?.abort();
    };
  }, []);

  const flashSaved = (msg: string) => {
    setSaveMessage(msg);
    window.setTimeout(() => {
      setSaveMessage((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const handleToggleDay = (day: string) => {
    setAvailableDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleCreateManual = (e: FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!topic.trim()) {
      setAddError('Please enter a topic or task description.');
      return;
    }
    const startMins = parseTimeToMins(startTimeInput);
    if (startMins === null) {
      setAddError('Please choose a valid start time.');
      return;
    }
    const endMins = Math.min(1440, startMins + durationMinutes);
    const endFormatted24 = `${String(Math.floor(endMins / 60)).padStart(2, '0')}:${String(
      endMins % 60
    ).padStart(2, '0')}`;
    const slotLabel = `${formatMins12h(startMins)} - ${formatMins12h(endMins)}`;
    const dayObj = new Date(`${taskDate}T00:00:00`);
    const dayLabel = Number.isNaN(dayObj.getTime())
      ? taskDate
      : dayObj.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        });

    const candidate: Omit<StudyTask, 'id' | 'completed'> = {
      subject: subject.trim() || 'General',
      topic: topic.trim(),
      examDate,
      date: taskDate,
      startTime: startTimeInput,
      endTime: endFormatted24,
      durationMinutes,
      priority,
      activityType,
      scheduledDay: dayLabel,
      scheduledSlot: slotLabel,
    };

    const conflict = checkConflict(candidate, tasks);
    if (conflict) {
      setAddError(conflict);
      return;
    }

    onAddTask(candidate);
    setTopic('');
    flashSaved('Session added and saved.');
  };

  const handleStartEdit = (task: StudyTask) => {
    setEditingId(task.id);
    setEditError(null);
    setEditDraft({ ...task });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditDraft(null);
    setEditError(null);
  };

  const handleSaveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editDraft) return;
    setEditError(null);
    if (!editDraft.topic.trim()) {
      setEditError('Topic cannot be empty.');
      return;
    }
    const cleanDuration = Math.min(
      600,
      Math.max(5, Math.round(editDraft.durationMinutes || 45))
    );

    let nextStart = editDraft.startTime;
    let nextEnd = editDraft.endTime;
    let nextSlot = editDraft.scheduledSlot.trim() || '05:00 PM';

    if (editDraft.startTime) {
      const sMins = parseTimeToMins(editDraft.startTime);
      if (sMins === null) {
        setEditError('Start time must be valid (HH:MM).');
        return;
      }
      const eMins = Math.min(1440, sMins + cleanDuration);
      nextStart = editDraft.startTime;
      nextEnd = `${String(Math.floor(eMins / 60)).padStart(2, '0')}:${String(
        eMins % 60
      ).padStart(2, '0')}`;
      nextSlot = `${formatMins12h(sMins)} - ${formatMins12h(eMins)}`;
    }

    const updated: StudyTask = {
      ...editDraft,
      subject: editDraft.subject.trim() || 'General',
      topic: editDraft.topic.trim(),
      durationMinutes: cleanDuration,
      startTime: nextStart,
      endTime: nextEnd,
      scheduledDay: editDraft.scheduledDay.trim() || 'Today',
      scheduledSlot: nextSlot,
    };

    const conflict = checkConflict(updated, tasks, updated.id);
    if (conflict) {
      setEditError(conflict);
      return;
    }

    onUpdateTask(updated);
    setEditingId(null);
    setEditDraft(null);
    flashSaved('Session updated.');
  };

  const handleAddSubjectRow = () => {
    if (subjects.length >= 12) return;
    setSubjects((prev) => [
      ...prev,
      {
        subject: '',
        topics: '',
        completedTopics: '',
        examDate: DEFAULT_EXAM_DATE(14),
        priority: 'Medium',
        difficulty: 'Medium',
      },
    ]);
  };

  const handleUpdateSubjectRow = (
    idx: number,
    field: keyof TimetableSubjectInput,
    value: string
  ) => {
    setSubjects((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveSubjectRow = (idx: number) => {
    setSubjects((prev) => prev.filter((_, i) => i !== idx));
  };

  const runGenerate = async (e?: FormEvent) => {
    e?.preventDefault();
    if (generating) return;
    setGenError(null);

    if (subjects.length === 0 || subjects.some((s) => !s.subject.trim())) {
      setGenError('Please enter a subject name for every row.');
      return;
    }
    const today = TODAY_ISO();
    for (const s of subjects) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s.examDate)) {
        setGenError(`Please choose a valid exam date for "${s.subject}".`);
        return;
      }
      if (s.examDate < today) {
        setGenError(
          `Exam date for "${s.subject}" (${s.examDate}) is in the past. Please choose today or a future date.`
        );
        return;
      }
    }
    if (availableDays.length === 0) {
      setGenError('Please select at least one available study day.');
      return;
    }
    const sMins = parseTimeToMins(startTime);
    const eMins = parseTimeToMins(endTime);
    if (sMins === null || eMins === null || eMins <= sMins) {
      setGenError('Preferred study end time must be after the start time.');
      return;
    }
    if (dailyHours <= 0 || dailyHours > 12) {
      setGenError('Daily available study hours must be between 0.5 and 12.');
      return;
    }
    if (breakMinutes < 0 || breakMinutes > 60) {
      setGenError('Break duration must be between 0 and 60 minutes.');
      return;
    }

    genAbortRef.current?.abort();
    const controller = new AbortController();
    genAbortRef.current = controller;

    setGenerating(true);
    try {
      const result = await generateTimetableApi(
        {
          studentName: studentName.trim() || undefined,
          subjects: subjects.map((s) => ({
            ...s,
            subject: s.subject.trim(),
            topics: s.topics.trim(),
            completedTopics: (s.completedTopics || '').trim(),
          })),
          availableDays,
          dailyMinutes: Math.round(dailyHours * 60),
          startTime,
          endTime,
          breakMinutes,
          sessionLength,
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setPreviewResult(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setGenError(
        err instanceof Error ? err.message : 'Unable to generate timetable right now.'
      );
    } finally {
      if (genAbortRef.current === controller) {
        genAbortRef.current = null;
        setGenerating(false);
      }
    }
  };

  const handleApplyPreview = (replaceExisting: boolean) => {
    if (!previewResult || previewResult.sessions.length === 0) return;
    onAddTasksBulk(previewResult.sessions, replaceExisting);
    setPreviewResult(null);
    setShowGenerator(false);
    flashSaved(
      replaceExisting
        ? 'Timetable replaced and saved.'
        : 'Generated sessions added and saved.'
    );
  };

  // Summary metrics
  const stats = useMemo(() => {
    const totalMinutes = tasks.reduce((acc, t) => acc + t.durationMinutes, 0);
    const completedCount = tasks.filter((t) => t.completed).length;
    const pendingCount = tasks.length - completedCount;

    const examMap = new Map<string, string>();
    for (const t of tasks) {
      if (!t.examDate) continue;
      if (!examMap.has(t.subject) || t.examDate < (examMap.get(t.subject) || '')) {
        examMap.set(t.subject, t.examDate);
      }
    }
    const upcomingExams = Array.from(examMap.entries())
      .map(([subj, date]) => ({ subject: subj, date, days: daysUntil(date) }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return { totalMinutes, completedCount, pendingCount, upcomingExams };
  }, [tasks]);

  const visibleTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (filter === 'upcoming') return !t.completed;
        if (filter === 'completed') return t.completed;
        return true;
      })
      .sort((a, b) => {
        const da = a.date || a.scheduledDay || '';
        const db = b.date || b.scheduledDay || '';
        if (da !== db) return da.localeCompare(db);
        const sa = parseTimeToMins(a.startTime || a.scheduledSlot) ?? 0;
        const sb = parseTimeToMins(b.startTime || b.scheduledSlot) ?? 0;
        return sa - sb;
      });
  }, [tasks, filter]);

  const groupedByDay = useMemo(() => {
    const groups = new Map<string, { label: string; dateKey: string; items: StudyTask[] }>();
    for (const t of visibleTasks) {
      const key = t.date || t.scheduledDay || 'Unscheduled';
      const label = t.scheduledDay || t.date || 'Unscheduled';
      if (!groups.has(key)) {
        groups.set(key, { label, dateKey: key, items: [] });
      }
      groups.get(key)!.items.push(t);
    }
    return Array.from(groups.values());
  }, [visibleTasks]);

  const activeDailyKey =
    selectedDateKey && groupedByDay.some((g) => g.dateKey === selectedDateKey)
      ? selectedDateKey
      : groupedByDay[0]?.dateKey || '';

  const displayedGroups =
    viewMode === 'daily'
      ? groupedByDay.filter((g) => g.dateKey === activeDailyKey)
      : groupedByDay;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 studymate-enter">
      {/* Header */}
      <div className="rounded-3xl studymate-card-amber p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <RobotMascot
            size="sm"
            mood={generating ? 'thinking' : saveMessage ? 'happy' : 'idle'}
            className="shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#9E1C3C] dark:text-[#F2D2A9] shrink-0" />
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#FAF5F2]">
                Study Planner
              </h1>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-[#D5C5C9]">
              Build conflict-free schedules around your exam dates, daily hours, and study preferences.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {saveMessage && (
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
              {saveMessage}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowGenerator((prev) => !prev)}
            className="h-9 px-4 inline-flex items-center gap-1.5 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{showGenerator ? 'Hide Planner' : 'Generate Timetable'}</span>
          </button>
          {tasks.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/25 bg-white/60 dark:bg-white/[0.05] text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-white dark:hover:bg-white/[0.1] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline reset confirmation */}
      {confirmReset && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-sm text-amber-900 dark:text-amber-200">
            Clear all {tasks.length} scheduled study sessions from your timetable?
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="h-8 px-3.5 rounded-full border border-amber-300 dark:border-amber-800 text-xs font-medium text-amber-900 dark:text-amber-200 cursor-pointer whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onResetTasks();
                setConfirmReset(false);
                flashSaved('Timetable cleared.');
              }}
              className="h-8 px-4 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              Clear timetable
            </button>
          </div>
        </div>
      )}

      {/* Overview Metrics Bento Strip */}
      {tasks.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-3xl studymate-card-explore p-5 space-y-3 hover:-translate-y-0.5 transition-all">
            <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
            <div>
              <p className="text-xs text-slate-600 dark:text-[#C5B3B8]">Planned study time</p>
              <p className="mt-1 text-xl font-bold text-slate-900 dark:text-[#FAF5F2] tabular-nums">
                {formatTotalHours(stats.totalMinutes)}
              </p>
            </div>
          </div>

          <div className="rounded-3xl studymate-card-crimson p-5 space-y-3 hover:-translate-y-0.5 transition-all">
            <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div>
              <p className="text-xs text-slate-600 dark:text-[#C5B3B8]">Completed sessions</p>
              <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {stats.completedCount}
              </p>
            </div>
          </div>

          <div className="rounded-3xl studymate-glass p-5 space-y-3 hover:-translate-y-0.5 transition-all">
            <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center">
              <Circle className="w-4 h-4" />
            </span>
            <div>
              <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">Pending sessions</p>
              <p className="mt-1 text-xl font-bold text-slate-900 dark:text-[#FAF5F2] tabular-nums">
                {stats.pendingCount}
              </p>
            </div>
          </div>

          <div className="rounded-3xl studymate-glass p-5 space-y-3 min-w-0 hover:-translate-y-0.5 transition-all">
            <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">Next exam</p>
              {stats.upcomingExams.length > 0 ? (
                <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-[#FAF5F2] truncate tabular-nums">
                  {stats.upcomingExams[0].subject} ·{' '}
                  <span className="font-normal text-[#9E1C3C] dark:text-[#F2D2A9]">
                    {stats.upcomingExams[0].days === 0
                      ? 'Today'
                      : stats.upcomingExams[0].days === 1
                      ? 'Tomorrow'
                      : stats.upcomingExams[0].days > 0
                      ? `in ${stats.upcomingExams[0].days}d`
                      : stats.upcomingExams[0].date}
                  </span>
                </p>
              ) : (
                <p className="mt-1 text-sm text-slate-400 dark:text-[#96838A]">—</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Deterministic Timetable Generator Panel */}
      {showGenerator && (
        <section className="rounded-3xl studymate-card-crimson p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
                Generate Personalized Study Timetable
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#D5C3C7]">
                Uses conflict-free scheduling with breaks, exam urgency weighting, revision blocks, and optional study tips.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGenerator(false)}
              aria-label="Close timetable generator"
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:text-[#BFAFB4] dark:hover:text-[#FAF5F2] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={runGenerate} className="space-y-5">
            {/* Optional student name */}
            <div className="max-w-xs space-y-1">
              <label
                htmlFor="gen-student-name"
                className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
              >
                Student name (optional)
              </label>
              <input
                id="gen-student-name"
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="e.g., Alex"
                className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
              />
            </div>

            {/* Subjects list */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-[#FAF5F2]">
                  Subjects &amp; exams
                </span>
                <button
                  type="button"
                  onClick={handleAddSubjectRow}
                  disabled={subjects.length >= 12}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#9E1C3C] dark:text-[#F0AE89] hover:brightness-110 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add subject</span>
                </button>
              </div>

              <div className="space-y-3">
                {subjects.map((row, idx) => (
                  <div
                    key={`subj-${idx}`}
                    className="rounded-2xl border border-slate-200 dark:border-[#F5DAC3]/14 bg-slate-50/70 dark:bg-white/[0.04] p-3.5 space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                      <input
                        type="text"
                        value={row.subject}
                        onChange={(e) => handleUpdateSubjectRow(idx, 'subject', e.target.value)}
                        placeholder="Subject (e.g., Physics)"
                        aria-label={`Subject ${idx + 1}`}
                        className="sm:col-span-4 h-9 px-3 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                      />
                      <input
                        type="date"
                        value={row.examDate}
                        onChange={(e) => handleUpdateSubjectRow(idx, 'examDate', e.target.value)}
                        aria-label={`Exam date ${idx + 1}`}
                        className="sm:col-span-3 h-9 px-2.5 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                      />
                      <select
                        value={row.priority}
                        onChange={(e) =>
                          handleUpdateSubjectRow(
                            idx,
                            'priority',
                            e.target.value as 'High' | 'Medium' | 'Low'
                          )
                        }
                        aria-label={`Priority ${idx + 1}`}
                        className="sm:col-span-2 h-9 px-2 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-xs text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                      >
                        <option value="High">High priority</option>
                        <option value="Medium">Medium priority</option>
                        <option value="Low">Low priority</option>
                      </select>
                      <select
                        value={row.difficulty}
                        onChange={(e) =>
                          handleUpdateSubjectRow(
                            idx,
                            'difficulty',
                            e.target.value as DifficultyLevel
                          )
                        }
                        aria-label={`Difficulty ${idx + 1}`}
                        className="sm:col-span-2 h-9 px-2 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-xs text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                      >
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Hard">Hard</option>
                      </select>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleRemoveSubjectRow(idx)}
                          disabled={subjects.length <= 1}
                          aria-label={`Remove subject ${idx + 1}`}
                          className="p-1.5 rounded-full text-slate-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={row.topics}
                        onChange={(e) => handleUpdateSubjectRow(idx, 'topics', e.target.value)}
                        placeholder="Pending topics (optional, comma-separated)"
                        aria-label={`Topics ${idx + 1}`}
                        className="h-9 px-3 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-xs text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                      />
                      <input
                        type="text"
                        value={row.completedTopics || ''}
                        onChange={(e) =>
                          handleUpdateSubjectRow(idx, 'completedTopics', e.target.value)
                        }
                        placeholder="Already completed topics (optional, comma-separated)"
                        aria-label={`Completed topics ${idx + 1}`}
                        className="h-9 px-3 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-xs text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Study days */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#F5DAC3]/10">
              <span className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8] block">
                Available study days
              </span>
              <div className="flex flex-wrap gap-2">
                {ALL_DAYS.map((day) => {
                  const active = availableDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleToggleDay(day)}
                      className={`h-8 px-3.5 rounded-full text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'studymate-btn-primary border-transparent'
                          : 'bg-white dark:bg-[#241421] border-slate-200 dark:border-[#F5DAC3]/15 text-slate-600 dark:text-[#C5B3B8] hover:border-slate-300 dark:hover:border-[#F5DAC3]/30'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Time constraints */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="space-y-1">
                <label htmlFor="gen-daily-hrs" className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]">
                  Daily hours
                </label>
                <input
                  id="gen-daily-hrs"
                  type="number"
                  min={0.5}
                  max={12}
                  step={0.5}
                  value={dailyHours}
                  onChange={(e) => setDailyHours(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="gen-start-time" className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]">
                  Start time
                </label>
                <input
                  id="gen-start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="gen-end-time" className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]">
                  End time
                </label>
                <input
                  id="gen-end-time"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="gen-break" className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]">
                  Break (min)
                </label>
                <select
                  id="gen-break"
                  value={breakMinutes}
                  onChange={(e) => setBreakMinutes(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                >
                  {[0, 5, 10, 15, 20, 30].map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 col-span-2 sm:col-span-1">
                <label htmlFor="gen-session-len" className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]">
                  Session (min)
                </label>
                <select
                  id="gen-session-len"
                  value={sessionLength}
                  onChange={(e) => setSessionLength(Number(e.target.value))}
                  className="w-full h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                >
                  {[25, 30, 45, 60, 90].map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {genError && (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{genError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3">
              {previewResult && (
                <button
                  type="button"
                  onClick={() => void runGenerate()}
                  disabled={generating}
                  className="h-10 px-4 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Regenerate</span>
                </button>
              )}
              <button
                type="submit"
                disabled={generating}
                className="h-10 px-5 inline-flex items-center gap-2 rounded-full studymate-btn-primary text-sm font-medium cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                {generating && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{generating ? 'Building timetable...' : 'Build Timetable'}</span>
              </button>
            </div>
          </form>

          {/* Preview generated timetable */}
          {previewResult && (
            <div className="pt-5 border-t border-slate-100 dark:border-[#F5DAC3]/12 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2] tabular-nums">
                    {previewResult.studentName
                      ? `${previewResult.studentName}'s suggested plan`
                      : 'Suggested schedule'}{' '}
                    · {previewResult.stats.totalSessions} sessions ·{' '}
                    {formatTotalHours(previewResult.stats.totalMinutes)} across{' '}
                    {previewResult.stats.studyDaysUsed} day
                    {previewResult.stats.studyDaysUsed === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewResult(null)}
                    className="h-8 px-3.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-600 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
                  >
                    Discard
                  </button>
                  {tasks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleApplyPreview(true)}
                      className="h-8 px-3.5 rounded-full border border-[#A82042]/40 dark:border-[#F0AE89]/40 text-xs font-medium text-[#9E1C3C] dark:text-[#F0AE89] hover:bg-rose-50 dark:hover:bg-[#A82042]/20 cursor-pointer whitespace-nowrap"
                    >
                      Replace current
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleApplyPreview(false)}
                    className="h-8 px-4 inline-flex items-center gap-1.5 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>Save to planner</span>
                  </button>
                </div>
              </div>

              {previewResult.warnings.length > 0 && (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-500/10 p-3.5 space-y-1 text-xs text-amber-900 dark:text-amber-200">
                  {previewResult.warnings.map((w, i) => (
                    <p key={`warn-${i}`} className="flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              )}

              {previewResult.recommendations.length > 0 && (
                <div className="rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-transparent dark:border-[#F5DAC3]/12 p-3.5 space-y-1 text-xs text-slate-600 dark:text-[#EAD8D4]">
                  <p className="font-semibold text-slate-800 dark:text-[#FAF5F2]">
                    Study recommendations
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {previewResult.recommendations.map((tip, i) => (
                      <li key={`tip-${i}`}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 dark:border-[#F5DAC3]/15 overflow-x-auto max-h-80 overflow-y-auto custom-scroll">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#241421] text-slate-500 dark:text-[#C5B3B8] sticky top-0">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Date</th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Time</th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Subject</th>
                      <th className="px-3.5 py-2.5 font-medium">Topic</th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Activity</th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Duration</th>
                      <th className="px-3.5 py-2.5 font-medium whitespace-nowrap">Priority</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#F5DAC3]/10">
                    {previewResult.sessions.map((pt, i) => (
                      <tr key={`prev-${i}`}>
                        <td className="px-3.5 py-2.5 text-slate-700 dark:text-[#EAD8D4] tabular-nums whitespace-nowrap">
                          {pt.scheduledDay}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600 dark:text-[#BFAFB4] tabular-nums whitespace-nowrap">
                          {pt.scheduledSlot}
                        </td>
                        <td className="px-3.5 py-2.5 font-medium text-slate-900 dark:text-[#FAF5F2] whitespace-nowrap">
                          {pt.subject}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700 dark:text-[#EAD8D4] min-w-[180px]">
                          {pt.topic}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-500 dark:text-[#BFAFB4] whitespace-nowrap">
                          {pt.activityType}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600 dark:text-[#BFAFB4] tabular-nums whitespace-nowrap">
                          {pt.durationMinutes} min
                        </td>
                        <td
                          className={`px-3.5 py-2.5 font-medium whitespace-nowrap ${
                            pt.priority === 'High'
                              ? 'text-red-600 dark:text-red-400'
                              : pt.priority === 'Medium'
                              ? 'text-amber-600 dark:text-[#F0AE89]'
                              : 'text-slate-500 dark:text-[#96838A]'
                          }`}
                        >
                          {pt.priority}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Manual add session form */}
      <form
        onSubmit={handleCreateManual}
        className="rounded-3xl studymate-glass p-5 sm:p-6 space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
          Add study session
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            aria-label="Subject"
            className="h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
          />
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic or task description"
            aria-label="Topic"
            className="h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] sm:col-span-2 lg:col-span-2 focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
          />
          <select
            value={activityType}
            onChange={(e) => setActivityType(e.target.value as StudyActivityType)}
            aria-label="Activity type"
            className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
          >
            {ACTIVITIES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={taskDate}
            onChange={(e) => setTaskDate(e.target.value)}
            aria-label="Session date"
            className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
          />
          <input
            type="time"
            value={startTimeInput}
            onChange={(e) => setStartTimeInput(e.target.value)}
            aria-label="Start time"
            className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
          />
          <div className="flex items-center gap-2">
            <select
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              aria-label="Duration"
              className="flex-1 h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
            >
              <option value={25}>25 min</option>
              <option value={45}>45 min</option>
              <option value={60}>60 min</option>
              <option value={90}>90 min</option>
            </select>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'High' | 'Medium' | 'Low')}
              aria-label="Priority"
              className="flex-1 h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
            >
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              aria-label="Exam date"
              title="Target exam date"
              className="flex-1 min-w-0 h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-xs text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
            />
            <button
              type="submit"
              disabled={!topic.trim()}
              className="h-10 px-5 inline-flex items-center gap-1.5 rounded-full studymate-btn-primary text-sm font-medium cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>
        </div>
        {addError && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{addError}</span>
          </p>
        )}
      </form>

      {/* Filter, Daily/Weekly toggle, and Structured Schedule */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-[#241421] border border-transparent dark:border-[#F5DAC3]/12">
              {(['all', 'upcoming', 'completed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium capitalize transition-colors cursor-pointer ${
                    filter === tab
                      ? 'studymate-btn-primary'
                      : 'text-slate-600 dark:text-[#C5B3B8] hover:text-slate-900 dark:hover:text-[#FAF5F2]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-[#241421] border border-transparent dark:border-[#F5DAC3]/12">
              <button
                type="button"
                onClick={() => setViewMode('weekly')}
                className={`px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  viewMode === 'weekly'
                    ? 'studymate-btn-primary'
                    : 'text-slate-600 dark:text-[#C5B3B8] hover:text-slate-900 dark:hover:text-[#FAF5F2]'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Weekly</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('daily')}
                className={`px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  viewMode === 'daily'
                    ? 'studymate-btn-primary'
                    : 'text-slate-600 dark:text-[#C5B3B8] hover:text-slate-900 dark:hover:text-[#FAF5F2]'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>Daily</span>
              </button>
            </div>
          </div>
          <span className="text-xs text-slate-500 dark:text-[#BFAFB4] tabular-nums">
            {visibleTasks.length} {visibleTasks.length === 1 ? 'session' : 'sessions'}
          </span>
        </div>

        {/* Daily selector strip when in Daily view */}
        {viewMode === 'daily' && groupedByDay.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {groupedByDay.map((g) => (
              <button
                key={g.dateKey}
                type="button"
                onClick={() => setSelectedDateKey(g.dateKey)}
                className={`h-8 px-3.5 rounded-full border text-xs font-medium tabular-nums cursor-pointer whitespace-nowrap ${
                  activeDailyKey === g.dateKey
                    ? 'studymate-btn-primary border-transparent'
                    : 'border-slate-200 dark:border-[#F5DAC3]/15 text-slate-600 dark:text-[#C5B3B8] hover:bg-slate-50 dark:hover:bg-white/[0.05]'
                }`}
              >
                {g.label} · {g.items.length}
              </button>
            ))}
          </div>
        )}

        {displayedGroups.length === 0 ? (
          <div className="rounded-3xl studymate-glass p-10 text-center text-sm text-slate-500 dark:text-[#BFAFB4]">
            No study sessions in this view. Use Generate Timetable or add a session above.
          </div>
        ) : (
          <div className="space-y-4">
            {displayedGroups.map((group) => {
              const dayTotal = group.items.reduce((s, t) => s + t.durationMinutes, 0);
              return (
                <div
                  key={group.dateKey}
                  className="rounded-3xl studymate-glass overflow-hidden"
                >
                  <div className="px-5 py-3 bg-slate-50/80 dark:bg-white/[0.03] border-b border-slate-100 dark:border-[#F5DAC3]/10 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-[#FAF5F2] tabular-nums">
                      {group.label}
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-[#F2D2A9] tabular-nums">
                      {group.items.length} {group.items.length === 1 ? 'session' : 'sessions'} ·{' '}
                      {formatTotalHours(dayTotal)}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-[#F5DAC3]/10">
                    {group.items.map((task) => {
                      const isEditing = editingId === task.id && editDraft !== null;
                      if (isEditing && editDraft) {
                        return (
                          <form
                            key={task.id}
                            onSubmit={handleSaveEdit}
                            className="p-4 sm:px-5 bg-slate-50/80 dark:bg-white/[0.04] space-y-3"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                              <input
                                type="text"
                                value={editDraft.subject}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, subject: e.target.value })
                                }
                                aria-label="Edit subject"
                                placeholder="Subject"
                                className="h-9 px-3 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                              />
                              <input
                                type="text"
                                value={editDraft.topic}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, topic: e.target.value })
                                }
                                aria-label="Edit topic"
                                placeholder="Topic"
                                className="h-9 px-3 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] sm:col-span-2 lg:col-span-2 focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                              />
                              <select
                                value={editDraft.activityType || 'Study'}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    activityType: e.target.value as StudyActivityType,
                                  })
                                }
                                aria-label="Edit activity type"
                                className="h-9 px-3 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                              >
                                {ACTIVITIES.map((a) => (
                                  <option key={a} value={a}>
                                    {a}
                                  </option>
                                ))}
                              </select>

                              <input
                                type="date"
                                value={editDraft.date || ''}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    date: e.target.value,
                                    scheduledDay: e.target.value
                                      ? new Date(`${e.target.value}T00:00:00`).toLocaleDateString(
                                          'en-US',
                                          { weekday: 'short', month: 'short', day: 'numeric' }
                                        )
                                      : editDraft.scheduledDay,
                                  })
                                }
                                aria-label="Edit session date"
                                className="h-9 px-3 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                              />
                              <input
                                type="time"
                                value={editDraft.startTime || ''}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, startTime: e.target.value })
                                }
                                aria-label="Edit start time"
                                className="h-9 px-3 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                              />
                              <input
                                type="number"
                                min={5}
                                max={600}
                                value={editDraft.durationMinutes}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    durationMinutes: Number(e.target.value),
                                  })
                                }
                                aria-label="Edit duration minutes"
                                className="h-9 px-3 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                              />
                              <select
                                value={editDraft.priority}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    priority: e.target.value as 'High' | 'Medium' | 'Low',
                                  })
                                }
                                aria-label="Edit priority"
                                className="h-9 px-3 rounded-xl bg-white dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
                              >
                                <option value="High">High</option>
                                <option value="Medium">Medium</option>
                                <option value="Low">Low</option>
                              </select>
                            </div>
                            {editError && (
                              <p
                                role="alert"
                                className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5"
                              >
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>{editError}</span>
                              </p>
                            )}
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={handleCancelEdit}
                                className="h-8 px-3.5 inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-600 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Cancel</span>
                              </button>
                              <button
                                type="submit"
                                className="h-8 px-4 inline-flex items-center gap-1 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Save</span>
                              </button>
                            </div>
                          </form>
                        );
                      }

                      return (
                        <div
                          key={task.id}
                          className="p-4 sm:px-5 flex items-start sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.03] transition-colors"
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onToggleTask(task.id)}
                              aria-label={`Toggle ${task.topic}`}
                              className="mt-0.5 text-slate-400 hover:text-[#A82042] dark:text-[#96838A] dark:hover:text-[#F0AE89] cursor-pointer shrink-0"
                            >
                              {task.completed ? (
                                <CheckCircle2 className="w-5 h-5 text-[#A82042] dark:text-[#F0AE89]" />
                              ) : (
                                <Circle className="w-5 h-5" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <p
                                className={`text-sm font-medium ${
                                  task.completed
                                    ? 'line-through text-slate-400 dark:text-[#8E7B82]'
                                    : 'text-slate-900 dark:text-[#FAF5F2]'
                                }`}
                              >
                                {task.topic}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#BFAFB4] tabular-nums">
                                {task.subject} · {task.scheduledSlot} · {task.durationMinutes} min ·{' '}
                                {task.activityType || 'Study'} · Exam {task.examDate} ·{' '}
                                <span
                                  className={
                                    task.priority === 'High'
                                      ? 'text-red-600 dark:text-red-400 font-medium'
                                      : task.priority === 'Medium'
                                      ? 'text-amber-600 dark:text-[#F0AE89] font-medium'
                                      : 'text-slate-500 dark:text-[#96838A]'
                                  }
                                >
                                  {task.priority}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(task)}
                              aria-label={`Edit ${task.topic}`}
                              className="p-2 rounded-full text-slate-400 hover:text-[#9E1C3C] dark:text-[#96838A] dark:hover:text-[#F0AE89] hover:bg-rose-50 dark:hover:bg-[#A82042]/20 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTask(task.id)}
                              aria-label={`Delete ${task.topic}`}
                              className="p-2 rounded-full text-slate-400 hover:text-red-600 dark:text-[#96838A] dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/12 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upcoming exams strip */}
      {stats.upcomingExams.length > 0 && (
        <section className="rounded-3xl studymate-glass p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
            Upcoming examinations
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-[#F5DAC3]/10">
            {stats.upcomingExams.map((ex) => (
              <div
                key={`${ex.subject}-${ex.date}`}
                className="py-2.5 flex items-center justify-between gap-4 text-sm"
              >
                <span className="font-medium text-slate-900 dark:text-[#FAF5F2]">
                  {ex.subject}
                </span>
                <span className="text-xs text-slate-500 dark:text-[#F0AE89] tabular-nums whitespace-nowrap">
                  {ex.date} ·{' '}
                  {ex.days === 0
                    ? 'Today'
                    : ex.days === 1
                    ? 'Tomorrow'
                    : ex.days > 0
                    ? `${ex.days} days left`
                    : 'Past date'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
