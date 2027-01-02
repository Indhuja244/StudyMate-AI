import {
  BookOpen,
  CalendarDays,
  FileText,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
  MessageSquarePlus,
  NotebookPen,
  Settings,
  X,
  HelpCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Conversation, NavRoute, UserProfile } from '../types';
import { BrandMark } from './BrandMark';

interface SidebarProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  onNewChat: () => void;
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  user: UserProfile;
  authUser: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  route: NavRoute;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { route: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { route: 'history', label: 'Chat History', icon: History },
  { route: 'pdf', label: 'PDF Assistant', icon: FileText },
  { route: 'quiz', label: 'Quiz Generator', icon: HelpCircle },
  { route: 'notes', label: 'Notes Generator', icon: NotebookPen },
  { route: 'planner', label: 'Study Planner', icon: CalendarDays },
  { route: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeRoute,
  onNavigate,
  onNewChat,
  conversations,
  activeConversationId,
  onSelectConversation,
  user,
  authUser,
  onSignIn,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelectNav = (route: NavRoute) => {
    onNavigate(route);
    onCloseMobile();
  };

  const handleNewChat = () => {
    onNewChat();
    onCloseMobile();
  };

  const handleConversation = (id: string) => {
    onSelectConversation(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white/95 dark:bg-[#12060D]/95 backdrop-blur-xl border-r border-slate-200 dark:border-[#F2D2A9]/14 select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between h-16 px-5 border-b border-slate-100 dark:border-[#F5DAC3]/10 shrink-0">
        <button
          type="button"
          onClick={() => handleSelectNav('dashboard')}
          className="cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A82042] rounded-md"
        >
          <BrandMark />
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 -mr-2 rounded-full text-slate-500 hover:text-slate-900 dark:text-[#CBBBC0] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary New Chat capsule button */}
      <div className="px-4 pt-4 pb-2 shrink-0">
        <button
          type="button"
          onClick={handleNewChat}
          className="w-full flex items-center justify-center gap-2 h-10 px-4 rounded-full studymate-btn-primary text-sm font-medium cursor-pointer whitespace-nowrap"
        >
          <MessageSquarePlus className="w-4 h-4 shrink-0" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Scrollable navigation + recent chats */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 overflow-y-auto custom-scroll px-3 py-2 space-y-6"
      >
        <div className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleSelectNav(item.route)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-2xl text-sm font-medium transition-all cursor-pointer whitespace-nowrap border ${
                  isActive
                    ? 'studymate-card-crimson text-[#8F1936] dark:text-[#FAD9C8]'
                    : 'border-transparent text-slate-600 dark:text-[#C5B3B8] hover:bg-slate-100/70 dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-[#FAF5F2]'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                    isActive ? 'studymate-btn-primary' : 'studymate-icon-orb'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Recent Conversations */}
        {conversations.length > 0 && (
          <div>
            <div className="flex items-center justify-between px-3 mb-2">
              <span className="text-xs font-medium text-slate-400 dark:text-[#96838A]">
                Recent chats
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-[#96838A]">
                {conversations.length}
              </span>
            </div>
            <div className="space-y-1">
              {conversations.slice(0, 5).map((conv) => {
                const isSelected =
                  activeRoute === 'chat' && activeConversationId === conv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => handleConversation(conv.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-2xl text-left text-[13px] transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-rose-50/80 dark:bg-[#9E1C3C]/22 border border-rose-200/70 dark:border-[#F5DAC3]/20 text-[#8F1936] dark:text-[#FAD9C8] font-medium'
                        : 'border border-transparent text-slate-600 dark:text-[#BFAFB4] hover:bg-slate-100/70 dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-[#FAF5F2]'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                      <BookOpen className="w-3 h-3" />
                    </span>
                    <span className="truncate flex-1">{conv.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* User profile / Auth footer */}
      <div className="p-3 border-t border-slate-100 dark:border-[#F5DAC3]/10 shrink-0 space-y-2">
        {authUser ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelectNav('settings')}
              className="flex-1 min-w-0 flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-100/80 dark:hover:bg-white/[0.05] transition-colors cursor-pointer text-left"
            >
              <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-200 dark:bg-[#291726] border border-slate-200 dark:border-[#F5DAC3]/20 shrink-0">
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
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 dark:text-[#FAF5F2] truncate">
                  {user.name}
                </p>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 truncate">
                  Cloud sync active
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="p-2 rounded-full text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onSignIn}
              className="w-full flex items-center justify-center gap-2 h-9 px-3 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 bg-slate-50 dark:bg-white/[0.05] hover:border-rose-300 dark:hover:border-[#F5DAC3]/40 text-slate-800 dark:text-[#FAF5F2] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in with Google</span>
            </button>
            <p className="text-[11px] text-center text-slate-400 dark:text-[#96838A]">
              Sign in to sync chats & tasks
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 h-screen sticky top-0 z-20">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0d070e]/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
