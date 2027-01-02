import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  LogIn,
  LogOut,
  Moon,
  Palette,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  User as UserIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { NavRoute, StudyTask, ThemeMode, UserProfile } from '../types';
import { useVoiceTutor } from '../hooks/useVoiceTutor';

interface ProfileMenuProps {
  user: UserProfile;
  authUser: User | null;
  theme: ThemeMode;
  tasks: StudyTask[];
  onToggleTheme: () => void;
  onNavigateToSection: (route: NavRoute, sectionId?: string) => void;
  onOpenWelcome: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function ProfileMenu({
  user,
  authUser,
  theme,
  tasks,
  onToggleTheme,
  onNavigateToSection,
  onOpenWelcome,
  onSignIn,
  onSignOut,
}: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const { voiceSettings, toggleVoiceEnabled } = useVoiceTutor();

  useEffect(() => {
    setAvatarBroken(false);
  }, [user.avatarUrl]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node | null)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const upcomingTasks = useMemo(
    () => tasks.filter((t) => !t.completed).slice(0, 4),
    [tasks]
  );

  const initials = (user.name || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const jumpTo = (route: NavRoute, sectionId?: string) => {
    setOpen(false);
    setShowNotifications(false);
    onNavigateToSection(route, sectionId);
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      {/* Animated Circular Profile Avatar Trigger */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open profile menu"
        className="group relative flex items-center gap-1.5 p-0.5 pr-2 rounded-full studymate-glass hover:border-[#B82348]/50 dark:hover:border-[#F2D2A9]/45 transition-all duration-200 cursor-pointer"
      >
        <span className="relative w-9 h-9 rounded-full p-[2px] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
          {/* Rotating gradient halo ring */}
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full studymate-profile-ring opacity-90 group-hover:opacity-100"
          />
          {/* Subtle ambient glow */}
          <span
            aria-hidden="true"
            className="absolute -inset-0.5 rounded-full bg-[#B82348]/25 dark:bg-[#F2D2A9]/20 blur-xs opacity-60 group-hover:opacity-100 transition-opacity pointer-events-none"
          />
          <span className="relative w-full h-full rounded-full overflow-hidden bg-[#1D0914] flex items-center justify-center text-xs font-semibold text-[#FCEBD7]">
            {user.avatarUrl && !avatarBroken ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                onError={() => setAvatarBroken(true)}
              />
            ) : (
              <span>{initials || 'S'}</span>
            )}
          </span>
        </span>

        <span className="hidden md:inline-block max-w-[96px] truncate text-xs font-medium text-slate-800 dark:text-[#FAF5F2]">
          {(user.name || 'Student').split(' ')[0]}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-500 dark:text-[#D5C5C9] transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Smooth Animated Dropdown Menu */}
      {open && (
        <div
          role="menu"
          aria-label="Profile options"
          className="absolute right-0 mt-2.5 w-80 max-w-[calc(100vw-2rem)] rounded-3xl studymate-glass border border-slate-200 dark:border-[#F2D2A9]/28 shadow-2xl overflow-hidden z-50 studymate-dropdown-enter"
        >
          {/* User Identity Header */}
          <div className="p-4 studymate-card-amber border-b border-slate-200/80 dark:border-[#F2D2A9]/18 flex items-center gap-3">
            <div className="relative w-11 h-11 rounded-full p-[2px] shrink-0">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full studymate-profile-ring"
              />
              <div className="relative w-full h-full rounded-full overflow-hidden bg-[#1D0914] flex items-center justify-center text-sm font-semibold text-[#FCEBD7]">
                {user.avatarUrl && !avatarBroken ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    onError={() => setAvatarBroken(true)}
                  />
                ) : (
                  <span>{initials || 'S'}</span>
                )}
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2] truncate">
                {user.name || 'Student'}
              </p>
              <p className="text-xs text-slate-500 dark:text-[#D5C5C9] truncate">
                {authUser?.email || 'Guest workspace · Local storage'}
              </p>
              <p className="text-[11px] text-[#9E1C3C] dark:text-[#F2D2A9] truncate mt-0.5">
                {user.major} · {user.level}
              </p>
            </div>
          </div>

          {/* Menu Items */}
          <div className="p-2 space-y-0.5 max-h-[70vh] overflow-y-auto custom-scroll">
            {/* 1. My Profile */}
            <button
              type="button"
              role="menuitem"
              onClick={() => jumpTo('settings', 'profile-section')}
              className="w-full px-3 py-2 rounded-2xl flex items-center justify-between gap-3 text-left text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                  <UserIcon className="w-3.5 h-3.5" />
                </span>
                <span>My Profile</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-[#F2D2A9]/70 shrink-0" />
            </button>

            {/* 2. Account Information */}
            <button
              type="button"
              role="menuitem"
              onClick={() => jumpTo('settings', 'profile-section')}
              className="w-full px-3 py-2 rounded-2xl flex items-center justify-between gap-3 text-left text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
                <span className="min-w-0">
                  <span className="block">Account Information</span>
                  <span className="block text-[10px] text-slate-400 dark:text-[#96838A] truncate">
                    {authUser ? 'Google Cloud Sync Active' : 'Guest Mode (Local)'}
                  </span>
                </span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-[#F2D2A9]/70 shrink-0" />
            </button>

            {/* 3. Personal Settings */}
            <button
              type="button"
              role="menuitem"
              onClick={() => jumpTo('settings', 'tutor-behavior-section')}
              className="w-full px-3 py-2 rounded-2xl flex items-center justify-between gap-3 text-left text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </span>
                <span>Personal Settings</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-[#F2D2A9]/70 shrink-0" />
            </button>

            {/* 4. Appearance */}
            <div className="px-3 py-2 rounded-2xl flex items-center justify-between gap-3 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors">
              <button
                type="button"
                role="menuitem"
                onClick={() => jumpTo('settings', 'appearance-section')}
                className="flex-1 min-w-0 flex items-center gap-2.5 text-left text-xs font-medium text-slate-700 dark:text-[#FAF5F2] cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                  <Palette className="w-3.5 h-3.5" />
                </span>
                <span>Appearance</span>
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={`Toggle theme (currently ${theme})`}
                className="h-7 px-2.5 inline-flex items-center gap-1 rounded-full studymate-icon-orb text-[11px] font-medium cursor-pointer shrink-0"
              >
                {theme === 'light' ? (
                  <>
                    <Sun className="w-3 h-3" />
                    <span>Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3 h-3" />
                    <span>Dark</span>
                  </>
                )}
              </button>
            </div>

            {/* 5. Voice Settings */}
            <div className="px-3 py-2 rounded-2xl flex items-center justify-between gap-3 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors">
              <button
                type="button"
                role="menuitem"
                onClick={() => jumpTo('settings', 'voice-settings-section')}
                className="flex-1 min-w-0 flex items-center gap-2.5 text-left text-xs font-medium text-slate-700 dark:text-[#FAF5F2] cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                  <Settings className="w-3.5 h-3.5" />
                </span>
                <span>Voice Settings</span>
              </button>
              <button
                type="button"
                onClick={toggleVoiceEnabled}
                aria-label={voiceSettings.voiceEnabled ? 'Mute voice replies' : 'Enable voice replies'}
                className="h-7 px-2.5 inline-flex items-center gap-1 rounded-full studymate-icon-orb text-[11px] font-medium cursor-pointer shrink-0"
              >
                {voiceSettings.voiceEnabled ? (
                  <>
                    <Volume2 className="w-3 h-3" />
                    <span>On</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3 h-3" />
                    <span>Off</span>
                  </>
                )}
              </button>
            </div>

            {/* 6. Notifications (Real upcoming study tasks from Study Planner) */}
            <div className="rounded-2xl overflow-hidden">
              <button
                type="button"
                role="menuitem"
                aria-expanded={showNotifications}
                onClick={() => setShowNotifications((prev) => !prev)}
                className="w-full px-3 py-2 rounded-2xl flex items-center justify-between gap-3 text-left text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                    <Bell className="w-3.5 h-3.5" />
                  </span>
                  <span>Notifications</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[#9E1C3C] dark:text-[#F2D2A9]">
                  <span>{upcomingTasks.length}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      showNotifications ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              {showNotifications && (
                <div className="mx-2 mb-1.5 p-2 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-[#F2D2A9]/15 space-y-1.5">
                  {upcomingTasks.length === 0 ? (
                    <p className="text-[11px] text-slate-500 dark:text-[#BFAFB4] px-1 py-1">
                      All scheduled study tasks are complete.
                    </p>
                  ) : (
                    upcomingTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => jumpTo('planner')}
                        className="w-full px-2 py-1.5 rounded-xl flex items-start gap-2 text-left hover:bg-white dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                      >
                        <CalendarDays className="w-3.5 h-3.5 text-[#9E1C3C] dark:text-[#F2D2A9] shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-medium text-slate-800 dark:text-[#FAF5F2] truncate">
                            {t.topic}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-[#96838A] truncate tabular-nums">
                            {t.subject} · {t.scheduledDay} {t.scheduledSlot}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* 7. Help and Support */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenWelcome();
              }}
              className="w-full px-3 py-2 rounded-2xl flex items-center justify-between gap-3 text-left text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                  <HelpCircle className="w-3.5 h-3.5" />
                </span>
                <span>Help and Support</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-[#F2D2A9]/70 shrink-0" />
            </button>

            <div className="my-1 border-t border-slate-100 dark:border-[#F5DAC3]/12" />

            {/* 8. Logout / Sign in with Google */}
            {authUser ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onSignOut();
                }}
                className="w-full px-3 py-2 rounded-2xl flex items-center gap-2.5 text-left text-xs font-medium text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full border border-red-200 dark:border-red-900/50 flex items-center justify-center shrink-0">
                  <LogOut className="w-3.5 h-3.5" />
                </span>
                <span>Logout</span>
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onSignIn();
                }}
                className="w-full px-3 py-2 rounded-2xl flex items-center gap-2.5 text-left text-xs font-semibold studymate-btn-primary cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
