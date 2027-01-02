import { ArrowRight, LogIn, Moon, Sparkles, Sun } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ThemeMode } from '../types';
import { BrandMark } from './BrandMark';
import { RobotMascot } from './RobotMascot';

interface WelcomeViewProps {
  theme: ThemeMode;
  authUser: User | null;
  onToggleTheme: () => void;
  onGetStarted: () => void;
  onSignIn: () => void;
}

export function WelcomeView({
  theme,
  authUser,
  onToggleTheme,
  onGetStarted,
  onSignIn,
}: WelcomeViewProps) {
  return (
    <div className="min-h-screen studymate-canvas text-slate-900 dark:text-[#FAF5F2] flex flex-col justify-between px-5 sm:px-8 lg:px-12 py-6">
      {/* Top Bar matching Screen 1: Brand left, step dots + theme orb right */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <BrandMark />

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-white/25" />
            <span className="w-5 h-1.5 rounded-full bg-[#A82042] dark:bg-[#F0AE89]" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-white/25" />
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center hover:brightness-110 transition-all cursor-pointer"
          >
            {theme === 'light' ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Sun className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Hero Canvas mirroring Screen 1 */}
      <main className="max-w-5xl w-full mx-auto py-8 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center studymate-enter">
        {/* Visual Animated Robot Mascot Orb Showcase */}
        <div className="lg:col-span-6 lg:order-2 flex items-center justify-center relative py-4">
          <div
            className="hidden sm:flex absolute left-4 md:left-10 bottom-12 w-10 h-10 rounded-full studymate-icon-orb items-center justify-center"
            aria-hidden="true"
          >
            <Sparkles className="w-5 h-5 text-[#A82042] dark:text-[#F2D2A9]" />
          </div>

          <RobotMascot size="lg" mood="greeting" />
        </div>

        {/* Copy & Dual Capsule Actions */}
        <div className="lg:col-span-6 lg:order-1 space-y-7 max-w-lg mx-auto lg:mx-0">
          <div className="space-y-4">
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-[#FAF5F2] leading-[1.08]">
              Your Personal AI Learning Tutor
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-[#C5B3B8] leading-relaxed">
              A smart study companion that explains tough concepts clearly, grounds answers in your PDFs, and builds quizzes, notes, and timetables anytime.
            </p>
          </div>

          <div className="space-y-3 max-w-md">
            <button
              type="button"
              onClick={onGetStarted}
              className="w-full h-12 px-6 rounded-full studymate-btn-primary text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Get Started</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {authUser ? (
              <button
                type="button"
                onClick={onGetStarted}
                className="w-full h-12 px-6 rounded-full studymate-glass hover:border-rose-300 dark:hover:border-[#F5DAC3]/35 text-sm sm:text-base font-medium text-slate-800 dark:text-[#FAF5F2] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <span>Continue as {authUser.displayName?.split(' ')[0] || 'Student'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="w-full h-12 px-6 rounded-full studymate-glass hover:border-rose-300 dark:hover:border-[#F5DAC3]/35 text-sm sm:text-base font-medium text-slate-800 dark:text-[#FAF5F2] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center lg:text-left text-xs text-slate-400 dark:text-[#8E7B82]">
        StudyMate AI · Tutor Chat · PDF Assistant · Quiz &amp; Notes · Study Planner
      </footer>
    </div>
  );
}
