import { ChevronLeft, Menu, Moon, Plus, Sun } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { NavRoute, StudyTask, ThemeMode, UserProfile } from '../types';
import { ProfileMenu } from './ProfileMenu';

interface TopBarProps {
  activeRoute: NavRoute;
  activeChatTitle?: string;
  theme: ThemeMode;
  user: UserProfile;
  authUser: User | null;
  tasks: StudyTask[];
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  onBackToDashboard: () => void;
  onNewChat: () => void;
  onNavigateToSection: (route: NavRoute, sectionId?: string) => void;
  onOpenWelcome: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

const ROUTE_TITLES: Record<NavRoute, string> = {
  dashboard: 'Explore',
  chat: 'AI Tutor Chat',
  history: 'Chat History',
  pdf: 'PDF Assistant',
  quiz: 'Quiz Generator',
  notes: 'Notes Generator',
  planner: 'Study Planner',
  settings: 'Settings & Profile',
};

export function TopBar({
  activeRoute,
  activeChatTitle,
  theme,
  user,
  authUser,
  tasks,
  onToggleTheme,
  onOpenMobileMenu,
  onBackToDashboard,
  onNewChat,
  onNavigateToSection,
  onOpenWelcome,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  const isSubPage = activeRoute !== 'dashboard';

  return (
    <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-white/85 dark:bg-[#12060D]/80 backdrop-blur-xl border-b border-slate-200 dark:border-[#F2D2A9]/14 shrink-0">
      {/* Left: mobile menu + circular Back orb on sub-pages + title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center hover:brightness-110 transition-all cursor-pointer shrink-0"
        >
          <Menu className="w-4.5 h-4.5" />
        </button>

        {isSubPage && (
          <button
            type="button"
            onClick={onBackToDashboard}
            aria-label="Back to Explore dashboard"
            title="Back to Explore"
            className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center hover:brightness-110 transition-all cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4.5 h-4.5" />
          </button>
        )}

        <div className="flex items-center gap-2 min-w-0 text-sm">
          <span className="text-slate-400 dark:text-[#96838A] hidden sm:inline whitespace-nowrap shrink-0">
            StudyMate AI
          </span>
          <span
            className="text-slate-300 dark:text-[#57454D] hidden sm:inline shrink-0"
            aria-hidden="true"
          >
            /
          </span>
          <span className="font-semibold text-slate-900 dark:text-[#FAF5F2] truncate">
            {activeRoute === 'chat' && activeChatTitle
              ? activeChatTitle
              : ROUTE_TITLES[activeRoute]}
          </span>
        </div>
      </div>

      {/* Right: circular theme orb + New Chat capsule + Animated Profile Menu */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          className="h-9 w-9 flex items-center justify-center rounded-full studymate-icon-orb hover:brightness-110 transition-all cursor-pointer shrink-0"
        >
          {theme === 'light' ? (
            <Moon className="w-4 h-4" />
          ) : (
            <Sun className="w-4 h-4" />
          )}
        </button>

        {activeRoute !== 'chat' && (
          <button
            type="button"
            onClick={onNewChat}
            className="h-9 px-3.5 sm:px-4 inline-flex items-center gap-1.5 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Chat</span>
          </button>
        )}

        <ProfileMenu
          user={user}
          authUser={authUser}
          theme={theme}
          tasks={tasks}
          onToggleTheme={onToggleTheme}
          onNavigateToSection={onNavigateToSection}
          onOpenWelcome={onOpenWelcome}
          onSignIn={onSignIn}
          onSignOut={onSignOut}
        />
      </div>
    </header>
  );
}
