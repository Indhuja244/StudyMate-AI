import { memo, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Circle,
  FileText,
  HelpCircle,
  History,
  Lightbulb,
  LogIn,
  MessageSquarePlus,
  NotebookPen,
  Plus,
  Send,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  Conversation,
  NavRoute,
  RobotMood,
  StudyTask,
  TutorStyle,
  UserProfile,
} from '../types';
import { useVoiceTutor } from '../hooks/useVoiceTutor';
import { MiniGameSearchBar } from './MiniGameSearchBar';
import { RobotMascot } from './RobotMascot';

interface DashboardViewProps {
  user: UserProfile;
  authUser: User | null;
  tutorStyle: TutorStyle;
  conversations: Conversation[];
  tasks: StudyTask[];
  onNavigate: (route: NavRoute) => void;
  onStartChatWithPrompt: (prompt: string) => void;
  onOpenConversation: (id: string) => void;
  onToggleTask: (id: string) => void;
  onSelectTutorStyle: (style: TutorStyle) => void;
  onSignIn: () => void;
  onNewChat: () => void;
}

const EXPLORE_MODULES: Array<{
  route: NavRoute;
  title: string;
  subtitle: string;
  icon: typeof Lightbulb;
  variant: 'explore' | 'crimson' | 'glass';
}> = [
  {
    route: 'chat',
    title: 'Quick Questions',
    subtitle: 'Step-by-step AI explanations & code help',
    icon: Lightbulb,
    variant: 'explore',
  },
  {
    route: 'pdf',
    title: 'PDF Assistant',
    subtitle: 'Upload study files & ask with citations',
    icon: FileText,
    variant: 'glass',
  },
  {
    route: 'quiz',
    title: 'Practice Quizzes',
    subtitle: 'MCQ, True/False & multi-answer tests',
    icon: HelpCircle,
    variant: 'crimson',
  },
  {
    route: 'notes',
    title: 'Smart Notes',
    subtitle: 'Definitions, examples & exam prompts',
    icon: NotebookPen,
    variant: 'glass',
  },
  {
    route: 'planner',
    title: 'Study Timetable',
    subtitle: 'Conflict-free daily & weekly schedules',
    icon: CalendarDays,
    variant: 'crimson',
  },
  {
    route: 'history',
    title: 'Saved Sessions',
    subtitle: 'Browse, rename & resume past chats',
    icon: History,
    variant: 'glass',
  },
];

const TUTOR_MODES: Array<{
  id: TutorStyle;
  label: string;
  shortDesc: string;
  icon: typeof Lightbulb;
}> = [
  {
    id: 'clear',
    label: 'Clear',
    shortDesc: 'Plain language',
    icon: BookOpen,
  },
  {
    id: 'detailed',
    label: 'Detailed',
    shortDesc: 'Deep theory',
    icon: FileText,
  },
  {
    id: 'socratic',
    label: 'Socratic',
    shortDesc: 'Guided hints',
    icon: HelpCircle,
  },
  {
    id: 'concise',
    label: 'Concise',
    shortDesc: 'Exam bullets',
    icon: SlidersHorizontal,
  },
];

export const DashboardView = memo(function DashboardView({
  user,
  authUser,
  tutorStyle,
  conversations,
  tasks,
  onNavigate,
  onStartChatWithPrompt,
  onOpenConversation,
  onToggleTask,
  onSelectTutorStyle,
  onSignIn,
  onNewChat,
}: DashboardViewProps) {
  const [searchOrAsk, setSearchOrAsk] = useState('');
  const { voiceState } = useVoiceTutor();

  const mascotMood: RobotMood =
    voiceState === 'listening'
      ? 'listening'
      : voiceState === 'processing'
      ? 'thinking'
      : voiceState === 'speaking'
      ? 'speaking'
      : 'greeting';

  const { completedTasks, completedMinutes } = useMemo(() => {
    let count = 0;
    let mins = 0;
    for (const t of tasks) {
      if (t.completed) {
        count += 1;
        mins += t.durationMinutes;
      }
    }
    return { completedTasks: count, completedMinutes: mins };
  }, [tasks]);
  const firstName = (user.name || 'Student').split(' ')[0];

  const filteredConversations = useMemo(() => {
    const q = searchOrAsk.trim().toLowerCase();
    if (!q) return conversations.slice(0, 4);
    return conversations
      .filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.subject.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [conversations, searchOrAsk]);

  const handleSearchOrAskSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchOrAsk.trim();
    if (!trimmed) return;
    onStartChatWithPrompt(trimmed);
    setSearchOrAsk('');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-8 studymate-enter">
      {/* Greeting Header matching Screen 2 */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-full overflow-hidden studymate-icon-orb shrink-0 flex items-center justify-center">
            <img
              src={user.avatarUrl}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          </div>
          <div className="min-w-0">
            <p className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2] truncate">
              Hi, {firstName}!
            </p>
            <p className="text-xs text-slate-500 dark:text-[#BFAFB4] truncate">
              How can I assist you today?
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('history')}
            aria-label="Open chat history"
            title="Chat History"
            className="w-10 h-10 rounded-full studymate-icon-orb flex items-center justify-center hover:brightness-110 transition-all cursor-pointer"
          >
            <History className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label="Open settings"
            title="Settings & Profile"
            className="w-10 h-10 rounded-full studymate-icon-orb flex items-center justify-center hover:brightness-110 transition-all cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Hero Row: Spotlight Banner + Quick Actions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Headline + Spotlight AI Tutor Card */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-tight text-slate-900 dark:text-[#FAF5F2] leading-tight">
              Explore new concepts clearly.
            </h1>
            <span className="text-xs text-slate-500 dark:text-[#C5B3B8] tabular-nums whitespace-nowrap">
              {completedMinutes} / {user.dailyGoalMinutes} min today
            </span>
          </div>

          <div className="flex-1 rounded-3xl studymate-card-amber p-6 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-6 overflow-hidden">
            <div className="space-y-4 flex-1 min-w-0">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#9E1C3C] dark:text-[#F0AE89]">
                  StudyMate AI Workspace
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#FAF5F2] leading-snug">
                  Your Personal AI Learning Tutor
                </h2>
                <p className="text-sm text-slate-600 dark:text-[#D5C5C9] leading-relaxed max-w-md">
                  Answers questions step by step, extracts insights from your PDFs, and builds quizzes, notes, and exam plans.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onNewChat}
                  className="h-10 px-5 rounded-full studymate-btn-primary text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                {!authUser ? (
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="h-10 px-4 rounded-full border border-slate-300 dark:border-[#F5DAC3]/25 bg-white/70 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.1] text-slate-800 dark:text-[#FAF5F2] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('planner')}
                    className="h-10 px-4 rounded-full border border-slate-300 dark:border-[#F5DAC3]/25 bg-white/70 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.1] text-slate-800 dark:text-[#FAF5F2] text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums"
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>
                      {completedTasks}/{tasks.length} tasks done
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Animated Burgundy & Champagne-Gold Robot Mascot */}
            <RobotMascot size="md" mood={mascotMood} className="shrink-0" />
          </div>
        </div>

        {/* Right: Quick Action Bar + Two Highlighted Action Tiles */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          {/* Pill + 4 Circular Shortcut Orbs matching Screen 2 */}
          <div className="rounded-3xl studymate-glass p-4 flex items-center justify-between gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={onNewChat}
              className="h-11 px-4 rounded-full studymate-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New Chat</span>
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('pdf')}
                aria-label="PDF Assistant"
                title="PDF Assistant"
                className="w-11 h-11 rounded-full studymate-icon-orb flex items-center justify-center hover:brightness-110 transition-all cursor-pointer"
              >
                <FileText className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('quiz')}
                aria-label="Quiz Generator"
                title="Quiz Generator"
                className="w-11 h-11 rounded-full studymate-icon-orb flex items-center justify-center hover:brightness-110 transition-all cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('notes')}
                aria-label="Notes Generator"
                title="Notes Generator"
                className="w-11 h-11 rounded-full studymate-icon-orb flex items-center justify-center hover:brightness-110 transition-all cursor-pointer"
              >
                <NotebookPen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                aria-label="Study Planner"
                title="Study Planner"
                className="w-11 h-11 rounded-full studymate-icon-orb flex items-center justify-center hover:brightness-110 transition-all cursor-pointer"
              >
                <CalendarDays className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 2-Card Action Split matching Screen 2 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
            <button
              type="button"
              onClick={() => onNavigate('pdf')}
              className="group rounded-3xl studymate-card-crimson p-5 text-left flex flex-col justify-between gap-6 hover:-translate-y-0.5 hover:brightness-105 transition-all cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full studymate-icon-orb flex items-center justify-center group-hover:scale-105 transition-transform">
                <FileText className="w-4.5 h-4.5" />
              </div>
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2] leading-snug">
                    PDF Study Q&amp;A
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-[#C5B3B8]">
                    Ask with page citations
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 dark:text-[#F2D2A9] shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('notes')}
              className="group rounded-3xl studymate-glass p-5 text-left flex flex-col justify-between gap-6 hover:-translate-y-0.5 hover:border-rose-300 dark:hover:border-[#F2D2A9]/35 transition-all cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full studymate-icon-orb flex items-center justify-center group-hover:scale-105 transition-transform">
                <NotebookPen className="w-4.5 h-4.5" />
              </div>
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2] leading-snug">
                    Topic to Notes
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-[#C5B3B8]">
                    Structured exam sheets
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 dark:text-[#F2D2A9] shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Explore Section matching Screen 3 ("Let's Learn Something Awesome!") */}
      <section className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#FAF5F2]">
              Let&apos;s Learn Something Awesome!
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-[#BFAFB4]">
              Launch any StudyMate AI tool directly or ask a study question right here.
            </p>
          </div>

          {/* Interactive Mini-Game Animated Search / Instant Ask Bar */}
          <form
            onSubmit={handleSearchOrAskSubmit}
            className="w-full md:w-[500px] lg:w-[540px]"
          >
            <MiniGameSearchBar
              value={searchOrAsk}
              onChange={setSearchOrAsk}
              placeholder="Search chats or ask AI Tutor..."
              ariaLabel="Search chats or ask AI Tutor"
              rightAction={
                <button
                  type="submit"
                  disabled={!searchOrAsk.trim()}
                  aria-label="Ask AI Tutor"
                  className={`w-9 h-9 rounded-full studymate-btn-primary flex items-center justify-center cursor-pointer disabled:cursor-not-allowed shrink-0 transition-transform duration-200 ${
                    searchOrAsk.trim() ? 'scale-105' : ''
                  }`}
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              }
            />
          </form>
        </div>

        {/* 6 Bento Function Cards matching Screen 3 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {EXPLORE_MODULES.map((mod) => {
            const Icon = mod.icon;
            const cardClass =
              mod.variant === 'explore'
                ? 'studymate-card-explore hover:-translate-y-0.5 hover:brightness-105'
                : mod.variant === 'crimson'
                ? 'studymate-card-crimson hover:-translate-y-0.5 hover:brightness-105'
                : 'studymate-glass hover:-translate-y-0.5 hover:border-rose-300 dark:hover:border-[#F2D2A9]/35';
            return (
              <button
                key={mod.route}
                type="button"
                onClick={() => onNavigate(mod.route)}
                className={`group rounded-3xl p-5 text-left flex flex-col justify-between gap-7 transition-all cursor-pointer ${cardClass}`}
              >
                <div className="w-10 h-10 rounded-full studymate-icon-orb flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Icon className="w-4.5 h-4.5" />
                </div>
                <div className="flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2] truncate">
                      {mod.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-[#C5B3B8] line-clamp-1">
                      {mod.subtitle}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 dark:text-[#F2D2A9] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tutor Modes Strip (circular portraits/orbs like Screen 2) + Recent Activity / Up Next */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Interactive Tutor Modes */}
          <div className="rounded-3xl studymate-glass p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
                Tutor Modes
              </h2>
              <span className="text-xs text-slate-500 dark:text-[#BFAFB4]">
                Active:{' '}
                <strong className="text-slate-900 dark:text-[#FAD9C8] capitalize">
                  {tutorStyle}
                </strong>
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {TUTOR_MODES.map((mode) => {
                const Icon = mode.icon;
                const active = tutorStyle === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onSelectTutorStyle(mode.id)}
                    className={`p-3.5 rounded-2xl border text-center flex flex-col items-center gap-2.5 transition-all cursor-pointer ${
                      active
                        ? 'studymate-card-crimson border-rose-300 dark:border-[#F5DAC3]/35'
                        : 'border-slate-200 dark:border-[#F5DAC3]/12 hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                        active
                          ? 'studymate-btn-primary ring-2 ring-[#F5DAC3]/40'
                          : 'studymate-icon-orb'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-[#FAF5F2]">
                        {mode.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#BFAFB4]">
                        {mode.shortDesc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recent Conversations */}
          <div className="rounded-3xl studymate-glass overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-[#F5DAC3]/10 flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
                {searchOrAsk.trim() ? 'Matching conversations' : 'Recent activity'}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-medium text-[#9E1C3C] dark:text-[#F0AE89] hover:underline cursor-pointer whitespace-nowrap"
              >
                View all
              </button>
            </div>
            {filteredConversations.length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-slate-500 dark:text-[#BFAFB4] space-y-3">
                <p>No matching conversations yet.</p>
                <button
                  type="button"
                  onClick={() =>
                    searchOrAsk.trim()
                      ? onStartChatWithPrompt(searchOrAsk.trim())
                      : onNewChat()
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>
                    {searchOrAsk.trim()
                      ? `Ask "${searchOrAsk.trim().slice(0, 28)}"`
                      : 'Start new chat'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#F5DAC3]/10">
                {filteredConversations.map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onOpenConversation(conv.id)}
                    className="group w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                        <BookOpen className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-[#FAF5F2] truncate">
                          {conv.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-[#BFAFB4] tabular-nums">
                          {conv.subject} · {conv.messageCount ?? conv.messages.length} messages ·{' '}
                          {conv.updatedAt}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#E5C9BE] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Up Next Study Schedule */}
        <div className="lg:col-span-5 rounded-3xl studymate-glass overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-[#F5DAC3]/10 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-full studymate-icon-orb flex items-center justify-center">
                <CalendarDays className="w-4 h-4" />
              </span>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
                Up next
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs font-medium text-[#9E1C3C] dark:text-[#F0AE89] hover:underline cursor-pointer whitespace-nowrap"
            >
              Open planner
            </button>
          </div>
          {tasks.length === 0 ? (
            <div className="px-6 py-10 text-center space-y-3">
              <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">
                No study sessions scheduled yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="h-9 px-4 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer"
              >
                Build Timetable
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#F5DAC3]/10">
              {tasks.slice(0, 5).map((task) => (
                <div
                  key={task.id}
                  className="px-6 py-3.5 flex items-start gap-3 hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    aria-label={`Mark ${task.topic} as ${
                      task.completed ? 'incomplete' : 'complete'
                    }`}
                    className="mt-0.5 text-slate-400 hover:text-[#9E1C3C] dark:hover:text-[#F0AE89] transition-colors cursor-pointer shrink-0"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="w-4.5 h-4.5 text-[#9E1C3C] dark:text-[#F0AE89]" />
                    ) : (
                      <Circle className="w-4.5 h-4.5" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        task.completed
                          ? 'line-through text-slate-400 dark:text-[#7D6C73]'
                          : 'text-slate-900 dark:text-[#FAF5F2]'
                      }`}
                    >
                      {task.topic}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-[#BFAFB4] tabular-nums">
                      {task.subject} · {task.scheduledDay} {task.scheduledSlot} ·{' '}
                      {task.durationMinutes} min
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
});
