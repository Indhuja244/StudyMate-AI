import { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronRight,
  FileText,
  HelpCircle,
  LogIn,
  LogOut,
  Moon,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Play,
  Square,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AppSettings,
  ThemeMode,
  TutorStyle,
  UserProfile,
} from '../types';
import { useVoiceTutor } from '../hooks/useVoiceTutor';
import { RobotMascot } from './RobotMascot';

interface SettingsViewProps {
  theme: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
  user: UserProfile;
  authUser: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateUser: (next: UserProfile) => void;
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onOpenWelcome?: () => void;
  scrollToSection?: string | null;
  onScrolled?: () => void;
}

const TUTOR_STYLES: Array<{
  id: TutorStyle;
  label: string;
  desc: string;
  icon: typeof BookOpen;
}> = [
  {
    id: 'clear',
    label: 'Clear & Simple',
    desc: 'Plain-language breakdowns with examples',
    icon: BookOpen,
  },
  {
    id: 'detailed',
    label: 'Detailed Academic',
    desc: 'Comprehensive explanations & edge cases',
    icon: FileText,
  },
  {
    id: 'socratic',
    label: 'Socratic Guide',
    desc: 'Guides you with hints before full answers',
    icon: HelpCircle,
  },
  {
    id: 'concise',
    label: 'Concise Revision',
    desc: 'Short bullet summaries for quick review',
    icon: SlidersHorizontal,
  },
];

export function SettingsView({
  theme,
  onSetTheme,
  user,
  authUser,
  onSignIn,
  onSignOut,
  onUpdateUser,
  settings,
  onUpdateSettings,
  onOpenWelcome,
  scrollToSection,
  onScrolled,
}: SettingsViewProps) {
  const [name, setName] = useState(user.name);
  const [major, setMajor] = useState(user.major);
  const [level, setLevel] = useState(user.level);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(
    user.dailyGoalMinutes
  );
  const [savedBanner, setSavedBanner] = useState(false);

  const {
    voiceSettings,
    updateVoiceSettings,
    availableVoices,
    ttsSupported,
    sttSupported,
    isSpeaking,
    speakText,
    stopSpeech,
  } = useVoiceTutor();

  useEffect(() => {
    setName(user.name);
    setMajor(user.major);
    setLevel(user.level);
    setDailyGoalMinutes(user.dailyGoalMinutes);
  }, [user.name, user.major, user.level, user.dailyGoalMinutes]);

  useEffect(() => {
    if (!scrollToSection) return;
    const el = document.getElementById(scrollToSection);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    onScrolled?.();
  }, [scrollToSection, onScrolled]);

  const handleSaveProfile = () => {
    onUpdateUser({
      ...user,
      name: name.trim() || user.name,
      major: major.trim() || user.major,
      level: level.trim() || user.level,
      dailyGoalMinutes: Math.min(600, Math.max(15, Number(dailyGoalMinutes) || 60)),
    });
    setSavedBanner(true);
    window.setTimeout(() => setSavedBanner(false), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 studymate-enter">
      <div className="rounded-3xl studymate-card-amber p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <RobotMascot
            size="sm"
            mood={isSpeaking ? 'speaking' : savedBanner ? 'happy' : 'idle'}
            className="shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#9E1C3C] dark:text-[#F2D2A9] shrink-0" />
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#FAF5F2]">
                Settings &amp; Profile
              </h1>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-[#D5C5C9]">
              Customize your learning assistant preferences, voice tutor, appearance, and study profile.
            </p>
          </div>
        </div>
        {onOpenWelcome && (
          <button
            type="button"
            onClick={onOpenWelcome}
            className="h-9 px-4 inline-flex items-center gap-1.5 rounded-full border border-slate-300 dark:border-[#F5DAC3]/25 bg-white/70 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.1] text-xs font-medium text-slate-800 dark:text-[#FAF5F2] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Welcome Screen</span>
          </button>
        )}
      </div>

      {/* Student profile */}
      <section id="profile-section" className="rounded-3xl studymate-glass p-6 space-y-5 scroll-mt-20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full studymate-mascot-aura p-0.5 shrink-0">
              <div className="w-full h-full rounded-full overflow-hidden bg-[#1B0E17]">
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
                Student profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">
                {authUser
                  ? `${authUser.email} · Synced to your cloud account`
                  : 'Local guest mode · Sign in with Google to save across devices'}
              </p>
            </div>
          </div>

          {authUser ? (
            <button
              type="button"
              onClick={onSignOut}
              className="h-9 px-4 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="h-9 px-4 inline-flex items-center gap-1.5 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in with Google</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="prof-name" className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]">
              Full name
            </label>
            <input
              id="prof-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="prof-major" className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]">
              Major / Stream
            </label>
            <input
              id="prof-major"
              type="text"
              value={major}
              onChange={(e) => setMajor(e.target.value)}
              className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="prof-level" className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]">
              Academic level
            </label>
            <input
              id="prof-level"
              type="text"
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="prof-goal" className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]">
              Daily study goal (minutes)
            </label>
            <input
              id="prof-goal"
              type="number"
              min={15}
              max={600}
              step={15}
              value={dailyGoalMinutes}
              onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
              className="w-full h-10 px-3.5 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleSaveProfile}
            className="h-9 px-5 rounded-full studymate-btn-primary text-sm font-medium cursor-pointer"
          >
            Save profile
          </button>
          {savedBanner && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" />
              {authUser ? 'Saved to cloud' : 'Saved locally'}
            </span>
          )}
        </div>
      </section>

      {/* Appearance */}
      <section id="appearance-section" className="rounded-3xl studymate-glass p-6 space-y-4 scroll-mt-20">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
            Appearance
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#BFAFB4] mt-0.5">
            Choose between a bright daylight canvas or the deep obsidian-crimson workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
          <button
            type="button"
            onClick={() => onSetTheme('light')}
            className={`group p-4 rounded-2xl border flex items-center justify-between gap-3 text-left transition-all hover:-translate-y-0.5 cursor-pointer ${
              theme === 'light'
                ? 'studymate-card-crimson border-rose-300'
                : 'border-slate-200 dark:border-[#F2D2A9]/15 text-slate-600 dark:text-[#C5B3B8] hover:bg-slate-50 dark:hover:bg-white/[0.04]'
            }`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  theme === 'light' ? 'studymate-btn-primary' : 'studymate-icon-orb'
                }`}
              >
                <Sun className="w-4 h-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
                  Light
                </p>
                <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">
                  Warm porcelain daylight
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#F2D2A9]/80 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </button>

          <button
            type="button"
            onClick={() => onSetTheme('dark')}
            className={`group p-4 rounded-2xl border flex items-center justify-between gap-3 text-left transition-all hover:-translate-y-0.5 cursor-pointer ${
              theme === 'dark'
                ? 'studymate-card-crimson border-[#F2D2A9]/40'
                : 'border-slate-200 dark:border-[#F2D2A9]/15 text-slate-600 dark:text-[#C5B3B8] hover:bg-slate-50 dark:hover:bg-white/[0.04]'
            }`}
          >
            <div className="flex items-center gap-3">
              <span
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  theme === 'dark' ? 'studymate-btn-primary' : 'studymate-icon-orb'
                }`}
              >
                <Moon className="w-4 h-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
                  Dark
                </p>
                <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">
                  Obsidian plum &amp; crimson
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#F2D2A9]/80 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </section>

      {/* AI Tutor configuration */}
      <section id="tutor-behavior-section" className="rounded-3xl studymate-glass p-6 space-y-5 scroll-mt-20">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
            Tutor behavior
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#BFAFB4] mt-0.5">
            These preferences and system instructions are applied directly to your live AI Tutor chat sessions.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {TUTOR_STYLES.map((style) => {
            const active = settings.tutorStyle === style.id;
            const Icon = style.icon;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, tutorStyle: style.id })
                }
                className={`group p-4 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all hover:-translate-y-0.5 cursor-pointer ${
                  active
                    ? 'studymate-card-crimson border-rose-300 dark:border-[#F2D2A9]/40'
                    : 'border-slate-200 dark:border-[#F2D2A9]/14 hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      active ? 'studymate-btn-primary' : 'studymate-icon-orb'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
                      {style.label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-[#BFAFB4]">
                      {style.desc}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#F2D2A9]/80 shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="system-instruction"
            className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
          >
            Tutor system instruction
          </label>
          <textarea
            id="system-instruction"
            rows={4}
            value={settings.systemInstruction}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                systemInstruction: e.target.value,
              })
            }
            className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-sm text-slate-900 dark:text-[#FAF5F2] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#A82042]/40"
          />
        </div>

        {/* Accessible pill toggle switches */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-[#F5DAC3]/10">
          <div className="flex items-center justify-between gap-4 py-1">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-[#FAF5F2]">
                Enter to send message
              </p>
              <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">
                Use Shift+Enter to insert a line break inside the chat box.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.enterToSend}
              aria-label="Enter to send message"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  enterToSend: !settings.enterToSend,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                settings.enterToSend
                  ? 'bg-[#A82042] border-[#F5DAC3]/30'
                  : 'bg-slate-200 dark:bg-[#241421] border-slate-300 dark:border-[#F5DAC3]/20'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  settings.enterToSend ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 py-1">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-[#FAF5F2]">
                Show follow-up question prompts
              </p>
              <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">
                Display contextual next-step questions after AI responses.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.showFollowUps}
              aria-label="Show follow-up question prompts"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  showFollowUps: !settings.showFollowUps,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                settings.showFollowUps
                  ? 'bg-[#A82042] border-[#F5DAC3]/30'
                  : 'bg-slate-200 dark:bg-[#241421] border-slate-300 dark:border-[#F5DAC3]/20'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                  settings.showFollowUps ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Voice Interaction Settings */}
      <section
        id="voice-settings-section"
        className="rounded-3xl studymate-glass p-6 space-y-5 scroll-mt-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2]">
              Voice Tutor Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#BFAFB4] mt-0.5">
              Configure spoken AI Tutor responses, playback speed, and natural voice output.
            </p>
          </div>
          {ttsSupported && (
            <button
              type="button"
              onClick={() =>
                isSpeaking
                  ? stopSpeech()
                  : speakText(
                      `Hello ${user.name || 'Student'}! Voice playback is ready for your next study session.`
                    )
              }
              className="h-9 px-4 inline-flex items-center gap-1.5 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
            >
              {isSpeaking ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop Preview</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Test Voice</span>
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 py-1">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
              {voiceSettings.voiceEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </span>
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-[#FAF5F2]">
                Auto-speak AI replies
              </p>
              <p className="text-xs text-slate-500 dark:text-[#BFAFB4]">
                Automatically read newly generated Gemini replies aloud in AI Tutor Chat.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={voiceSettings.voiceEnabled}
            aria-label="Auto-speak AI replies"
            onClick={() =>
              updateVoiceSettings({ voiceEnabled: !voiceSettings.voiceEnabled })
            }
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
              voiceSettings.voiceEnabled
                ? 'bg-[#A82042] border-[#F5DAC3]/30'
                : 'bg-slate-200 dark:bg-[#241421] border-slate-300 dark:border-[#F5DAC3]/20'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                voiceSettings.voiceEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-[#F5DAC3]/10">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="voice-rate"
                className="font-medium text-slate-600 dark:text-[#C5B3B8]"
              >
                Speaking speed
              </label>
              <span className="font-mono tabular-nums text-[#9E1C3C] dark:text-[#F2D2A9]">
                {voiceSettings.speechRate.toFixed(2)}x
              </span>
            </div>
            <input
              id="voice-rate"
              type="range"
              min={0.75}
              max={1.5}
              step={0.05}
              value={voiceSettings.speechRate}
              onChange={(e) =>
                updateVoiceSettings({ speechRate: Number(e.target.value) })
              }
              className="w-full accent-[#A82042] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="voice-select"
              className="text-xs font-medium text-slate-600 dark:text-[#C5B3B8]"
            >
              Browser speech voice
            </label>
            <select
              id="voice-select"
              value={voiceSettings.preferredVoiceURI}
              onChange={(e) =>
                updateVoiceSettings({ preferredVoiceURI: e.target.value })
              }
              disabled={!ttsSupported || availableVoices.length === 0}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#241421] border border-slate-200 dark:border-[#F5DAC3]/15 text-xs text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/40 disabled:opacity-60"
            >
              <option value="">Automatic natural English voice</option>
              {availableVoices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-[#96838A]">
          Voice input support:{' '}
          <strong className="text-slate-700 dark:text-[#EAD8D4]">
            {sttSupported ? 'Available in this browser' : 'Not supported in this browser'}
          </strong>{' '}
          · Text-to-speech:{' '}
          <strong className="text-slate-700 dark:text-[#EAD8D4]">
            {ttsSupported ? 'Available' : 'Unavailable'}
          </strong>
        </p>
      </section>
    </div>
  );
}
