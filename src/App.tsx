import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import {
  INITIAL_CONVERSATIONS,
  INITIAL_SETTINGS,
  INITIAL_STUDY_TASKS,
  INITIAL_USER,
} from './data/sampleData';
import { streamChatMessage, type ApiPdfDocument } from './services/api';
import {
  appendMessageToConversation,
  clearConversationMessages,
  createConversationWithMessage,
  createStudyTaskRemote,
  deleteConversationCascade,
  deleteSingleMessage,
  deleteStudyTaskRemote,
  loadConversationMessages,
  loadQuizResults,
  loadStudyTasks,
  loadUserConversations,
  loadUserProfile,
  renameConversationRemote,
  replaceStudyTasksBulkRemote,
  saveQuizResultRemote,
  saveUploadedDocumentMeta,
  saveUserProfile,
  toggleStudyTaskRemote,
  updateStudyTaskRemote,
} from './services/firestoreService';
import type {
  AppSettings,
  ChatMessage,
  Conversation,
  NavRoute,
  QuizResultRecord,
  StudyTask,
  ThemeMode,
  UserProfile,
} from './types';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardView } from './components/DashboardView';
import { VoiceTutorProvider } from './hooks/useVoiceTutor';

const WelcomeView = lazy(() =>
  import('./components/WelcomeView').then((m) => ({ default: m.WelcomeView }))
);
const ChatView = lazy(() =>
  import('./components/ChatView').then((m) => ({ default: m.ChatView }))
);
const HistoryView = lazy(() =>
  import('./components/HistoryView').then((m) => ({ default: m.HistoryView }))
);
const PdfAssistantView = lazy(() =>
  import('./components/PdfAssistantView').then((m) => ({
    default: m.PdfAssistantView,
  }))
);
const QuizGeneratorView = lazy(() =>
  import('./components/QuizGeneratorView').then((m) => ({
    default: m.QuizGeneratorView,
  }))
);
const NotesGeneratorView = lazy(() =>
  import('./components/NotesGeneratorView').then((m) => ({
    default: m.NotesGeneratorView,
  }))
);
const StudyPlannerView = lazy(() =>
  import('./components/StudyPlannerView').then((m) => ({
    default: m.StudyPlannerView,
  }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#BFAFB4]">
        <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#A82042] dark:bg-[#F0AE89]" />
        <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#A82042] dark:bg-[#F0AE89]" />
        <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#A82042] dark:bg-[#F0AE89]" />
      </div>
    </div>
  );
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function inferSubject(prompt: string): string {
  const lower = prompt.toLowerCase();
  if (
    lower.includes('python') ||
    lower.includes('code') ||
    lower.includes('binary') ||
    lower.includes('recursion') ||
    lower.includes('hash') ||
    lower.includes('algorithm')
  ) {
    return 'Computer Science';
  }
  if (
    lower.includes('mitosis') ||
    lower.includes('meiosis') ||
    lower.includes('cell') ||
    lower.includes('photo')
  ) {
    return 'Biology';
  }
  if (
    lower.includes('newton') ||
    lower.includes('force') ||
    lower.includes('velocity') ||
    lower.includes('physics')
  ) {
    return 'Physics';
  }
  if (
    lower.includes('demand') ||
    lower.includes('elastic') ||
    lower.includes('market') ||
    lower.includes('inflation')
  ) {
    return 'Economics';
  }
  return 'General Study';
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() =>
    readStored<ThemeMode>('studymate-theme', 'dark')
  );
  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [settingsSection, setSettingsSection] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState<boolean>(
    () => !readStored<boolean>('studymate-welcomed', false)
  );

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [conversations, setConversations] = useState<Conversation[]>(() =>
    readStored<Conversation[]>('studymate-conversations', INITIAL_CONVERSATIONS)
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    INITIAL_CONVERSATIONS[0].id
  );
  const [tasks, setTasks] = useState<StudyTask[]>(() =>
    readStored<StudyTask[]>('studymate-tasks', INITIAL_STUDY_TASKS)
  );
  const [quizResults, setQuizResults] = useState<QuizResultRecord[]>(() =>
    readStored<QuizResultRecord[]>('studymate-quiz-results', [])
  );
  const [user, setUser] = useState<UserProfile>(() =>
    readStored<UserProfile>('studymate-user', INITIAL_USER)
  );
  const [settings, setSettings] = useState<AppSettings>(() =>
    readStored<AppSettings>('studymate-settings', INITIAL_SETTINGS)
  );

  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingReply, setStreamingReply] = useState('');
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const saveSettingsTimerRef = useRef<number | null>(null);
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;

  // Sync theme to document root
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('studymate-theme', JSON.stringify(theme));
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Split localStorage persistence into independent per-key effects so toggling a task
  // never re-serializes all conversations and quiz histories synchronously.
  useEffect(() => {
    if (!authReady || authUser) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          'studymate-conversations',
          JSON.stringify(conversations)
        );
      } catch {
        // ignore storage errors
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [authReady, authUser, conversations]);

  useEffect(() => {
    if (!authReady || authUser) return;
    try {
      window.localStorage.setItem('studymate-tasks', JSON.stringify(tasks));
    } catch {
      // ignore storage errors
    }
  }, [authReady, authUser, tasks]);

  useEffect(() => {
    if (!authReady || authUser) return;
    try {
      window.localStorage.setItem(
        'studymate-quiz-results',
        JSON.stringify(quizResults)
      );
    } catch {
      // ignore storage errors
    }
  }, [authReady, authUser, quizResults]);

  useEffect(() => {
    if (!authReady || authUser) return;
    try {
      window.localStorage.setItem('studymate-user', JSON.stringify(user));
    } catch {
      // ignore storage errors
    }
  }, [authReady, authUser, user]);

  useEffect(() => {
    if (!authReady || authUser) return;
    try {
      window.localStorage.setItem('studymate-settings', JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [authReady, authUser, settings]);

  // Auth listener & per-user Firestore hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setAuthUser(fbUser);
      setAuthReady(true);

      if (!fbUser) {
        // Return cleanly to guest local state without leaking signed-in records
        setConversations(
          readStored<Conversation[]>('studymate-conversations', INITIAL_CONVERSATIONS)
        );
        setActiveConversationId(INITIAL_CONVERSATIONS[0].id);
        setTasks(readStored<StudyTask[]>('studymate-tasks', INITIAL_STUDY_TASKS));
        setQuizResults(
          readStored<QuizResultRecord[]>('studymate-quiz-results', [])
        );
        setUser(readStored<UserProfile>('studymate-user', INITIAL_USER));
        setSettings(
          readStored<AppSettings>('studymate-settings', INITIAL_SETTINGS)
        );
        return;
      }

      // Hydrate isolated per-user data from Firestore
      setShowWelcome(false);
      try {
        window.localStorage.setItem('studymate-welcomed', 'true');
      } catch {
        // ignore storage errors
      }
      try {
        const [profileData, remoteConvs, remoteTasks, remoteQuizzes] =
          await Promise.all([
            loadUserProfile(fbUser.uid),
            loadUserConversations(fbUser.uid),
            loadStudyTasks(fbUser.uid),
            loadQuizResults(fbUser.uid),
          ]);

        const baseUser: UserProfile = {
          name: profileData?.profile.name || fbUser.displayName || 'Student',
          email: fbUser.email || '',
          level: profileData?.profile.level || 'Undergraduate',
          major: profileData?.profile.major || 'General Studies',
          avatarUrl: fbUser.photoURL || INITIAL_USER.avatarUrl,
          dailyGoalMinutes: profileData?.profile.dailyGoalMinutes ?? 120,
        };
        const baseSettings: AppSettings = {
          tutorStyle: profileData?.settings.tutorStyle || INITIAL_SETTINGS.tutorStyle,
          systemInstruction:
            profileData?.settings.systemInstruction ||
            INITIAL_SETTINGS.systemInstruction,
          enterToSend:
            profileData?.settings.enterToSend ?? INITIAL_SETTINGS.enterToSend,
          showFollowUps:
            profileData?.settings.showFollowUps ?? INITIAL_SETTINGS.showFollowUps,
        };

        setUser(baseUser);
        setSettings(baseSettings);
        setConversations(remoteConvs);
        setActiveConversationId(remoteConvs[0]?.id ?? null);

        // Merge local-only extended scheduling metadata while preserving Firestore truth
        const taskMetaMap = readStored<Record<string, Partial<StudyTask>>>(
          `studymate-task-meta-${fbUser.uid}`,
          {}
        );
        const hydratedTasks = remoteTasks.map((t) => ({
          ...t,
          ...(taskMetaMap[t.id] || {}),
        }));
        setTasks(hydratedTasks);

        // Merge local-only full quiz review payloads (questions + userAnswers)
        const quizDetailMap = readStored<Record<string, Partial<QuizResultRecord>>>(
          `studymate-quiz-details-${fbUser.uid}`,
          {}
        );
        const hydratedQuizzes = remoteQuizzes.map((q) => ({
          ...q,
          ...(quizDetailMap[q.id] || {}),
        }));
        setQuizResults(hydratedQuizzes);

        // Ensure first-time profile document exists in Firestore
        if (!profileData) {
          void saveUserProfile(fbUser.uid, baseUser, baseSettings).catch(() => {});
        }
      } catch (err) {
        console.error('Failed to hydrate cloud profile:', err);
      }
    });

    return () => {
      unsubscribe();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (saveSettingsTimerRef.current !== null) {
        window.clearTimeout(saveSettingsTimerRef.current);
      }
    };
  }, []);

  const dismissWelcome = () => {
    setShowWelcome(false);
    try {
      window.localStorage.setItem('studymate-welcomed', 'true');
    } catch {
      // ignore storage errors
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      dismissWelcome();
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Google sign-in was cancelled or blocked.';
      setAuthError(msg);
      console.error('Sign-in error:', msg);
    }
  };

  const handleSignOut = async () => {
    cancelPendingGeneration();
    setChatError(null);
    setAuthError(null);
    try {
      await signOut(auth);
      setActiveRoute('dashboard');
    } catch (error) {
      console.error('Sign-out error:', error);
    }
  };

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ?? null;

  // Lazy-load messages for a selected Firestore conversation without re-triggering on every conversations array update
  useEffect(() => {
    if (!authUser || !activeConversationId || activeRoute !== 'chat') return;
    const conv = conversationsRef.current.find((c) => c.id === activeConversationId);
    if (!conv || conv.loaded) return;

    let cancelled = false;
    setLoadingMessages(true);
    loadConversationMessages(authUser.uid, activeConversationId)
      .then((msgs) => {
        if (cancelled) return;
        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConversationId
              ? { ...c, messages: msgs, loaded: true, messageCount: msgs.length }
              : c
          )
        );
      })
      .catch((err) => {
        console.error('Failed to load conversation messages:', err);
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authUser, activeConversationId, activeRoute]);

  const cancelPendingGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);
    setStreamingReply('');
  };

  const handleNewChat = () => {
    cancelPendingGeneration();
    setChatError(null);
    setActiveConversationId(null);
    setActiveRoute('chat');
  };

  const handleOpenConversation = (id: string) => {
    cancelPendingGeneration();
    setChatError(null);
    setActiveConversationId(id);
    setActiveRoute('chat');
  };

  const handleDeleteConversation = (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConversationId === id) {
      setActiveConversationId(null);
      setChatError(null);
    }
    if (authUser) {
      void deleteConversationCascade(authUser.uid, id).catch((err) =>
        console.error('Failed to delete cloud conversation:', err)
      );
    }
  };

  const handleRenameConversation = (id: string, title: string) => {
    const clean = title.trim().slice(0, 120);
    if (!clean) return;
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: clean } : c))
    );
    if (authUser) {
      void renameConversationRemote(authUser.uid, id, clean).catch((err) =>
        console.error('Failed to rename cloud conversation:', err)
      );
    }
  };

  const requestAssistantReply = async (
    conversationId: string,
    historyForApi: ChatMessage[],
    pendingWritePromise?: Promise<unknown>
  ) => {
    cancelPendingGeneration();
    setChatError(null);
    setIsGenerating(true);
    setStreamingReply('');

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let lastStreamPaint = 0;
    let pendingStreamText = '';
    let streamFlushTimer: number | null = null;

    const flushStreamText = () => {
      streamFlushTimer = null;
      if (!controller.signal.aborted && pendingStreamText) {
        lastStreamPaint = performance.now();
        setStreamingReply(pendingStreamText);
      }
    };

    try {
      const apiMessages = historyForApi
        .slice(-24)
        .map((m) => ({ role: m.role, content: m.content }));

      const result = await streamChatMessage(
        {
          messages: apiMessages,
          tutorStyle: settings.tutorStyle,
          systemInstruction: settings.systemInstruction,
        },
        (partialText) => {
          if (controller.signal.aborted) return;
          pendingStreamText = partialText;
          const elapsed = performance.now() - lastStreamPaint;
          if (elapsed >= 60) {
            if (streamFlushTimer !== null) {
              window.clearTimeout(streamFlushTimer);
              streamFlushTimer = null;
            }
            lastStreamPaint = performance.now();
            setStreamingReply(partialText);
          } else if (streamFlushTimer === null) {
            streamFlushTimer = window.setTimeout(
              flushStreamText,
              Math.max(16, 60 - elapsed)
            );
          }
        },
        controller.signal
      );

      if (streamFlushTimer !== null) {
        window.clearTimeout(streamFlushTimer);
        streamFlushTimer = null;
      }

      if (controller.signal.aborted) return;

      const replyMsg: ChatMessage = {
        id: `m-${Date.now()}-ai`,
        role: 'assistant',
        content: result.reply,
        timestamp: formatNowTime(),
        followUps: result.followUps,
        sourceNote: 'Gemini Tutor',
      };

      const nextCount = historyForApi.length + 1;
      let resolvedSubject: string | undefined;

      setStreamingReply('');
      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== conversationId) return conv;
          if (conv.subject === 'General Study' && result.subject) {
            resolvedSubject = result.subject;
          }
          return {
            ...conv,
            subject: resolvedSubject || conv.subject,
            updatedAt: `Today, ${replyMsg.timestamp}`,
            messageCount: nextCount,
            loaded: true,
            messages: [...conv.messages, replyMsg],
          };
        })
      );

      if (authUser) {
        if (pendingWritePromise) {
          await pendingWritePromise.catch(() => {});
        }
        void appendMessageToConversation(
          authUser.uid,
          conversationId,
          replyMsg,
          nextCount,
          resolvedSubject
        ).catch((err) => console.error('Failed to save AI reply:', err));
      }
    } catch (error) {
      if (streamFlushTimer !== null) {
        window.clearTimeout(streamFlushTimer);
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to reach StudyMate AI backend. Please try again.';
      setStreamingReply('');
      setChatError(message);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsGenerating(false);
        setStreamingReply('');
      }
    }
  };

  const handleSendMessage = (content: string) => {
    const trimmed = content.trim();
    if (!trimmed) return;

    const now = formatNowTime();
    const userMsg: ChatMessage = {
      id: `m-${Date.now()}-u`,
      role: 'user',
      content: trimmed,
      timestamp: now,
    };

    if (!activeConversationId) {
      const newId = `conv-${Date.now()}`;
      const newConv: Conversation = {
        id: newId,
        title: trimmed.length > 44 ? `${trimmed.slice(0, 44).trim()}...` : trimmed,
        subject: inferSubject(trimmed),
        updatedAt: `Today, ${now}`,
        messageCount: 1,
        loaded: true,
        messages: [userMsg],
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversationId(newId);
      setActiveRoute('chat');

      const writePromise = authUser
        ? createConversationWithMessage(authUser.uid, newConv, userMsg).catch(
            (err) => {
              console.error('Failed to persist conversation:', err);
            }
          )
        : undefined;

      void requestAssistantReply(newId, [userMsg], writePromise);
      return;
    }

    const existing = conversations.find((c) => c.id === activeConversationId);
    const nextMessages = [...(existing?.messages ?? []), userMsg];
    const targetId = activeConversationId;

    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === targetId
          ? {
              ...conv,
              updatedAt: `Today, ${now}`,
              messageCount: nextMessages.length,
              loaded: true,
              messages: nextMessages,
            }
          : conv
      )
    );

    const writePromise = authUser
      ? appendMessageToConversation(
          authUser.uid,
          targetId,
          userMsg,
          nextMessages.length
        ).catch((err) => {
          console.error('Failed to persist message:', err);
        })
      : undefined;

    void requestAssistantReply(targetId, nextMessages, writePromise);
  };

  const handleStartChatFromDashboard = (prompt: string) => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    const now = formatNowTime();
    const userMsg: ChatMessage = {
      id: `m-${Date.now()}-u`,
      role: 'user',
      content: trimmed,
      timestamp: now,
    };
    const newId = `conv-${Date.now()}`;
    const newConv: Conversation = {
      id: newId,
      title: trimmed.length > 44 ? `${trimmed.slice(0, 44).trim()}...` : trimmed,
      subject: inferSubject(trimmed),
      updatedAt: `Today, ${now}`,
      messageCount: 1,
      loaded: true,
      messages: [userMsg],
    };
    setConversations((prev) => [newConv, ...prev]);
    setActiveConversationId(newId);
    setActiveRoute('chat');

    const writePromise = authUser
      ? createConversationWithMessage(authUser.uid, newConv, userMsg).catch(
          (err) => {
            console.error('Failed to persist dashboard conversation:', err);
          }
        )
      : undefined;

    void requestAssistantReply(newId, [userMsg], writePromise);
  };

  const handleRegenerateLast = () => {
    if (!activeConversation || isGenerating) return;
    const hasUser = activeConversation.messages.some((m) => m.role === 'user');
    if (!hasUser) return;

    const lastIdx = activeConversation.messages.length - 1;
    const removedAssistant =
      activeConversation.messages[lastIdx]?.role === 'assistant'
        ? activeConversation.messages[lastIdx]
        : null;
    const trimmedMessages = removedAssistant
      ? activeConversation.messages.slice(0, -1)
      : activeConversation.messages;

    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === activeConversation.id
          ? {
              ...conv,
              messages: trimmedMessages,
              messageCount: trimmedMessages.length,
            }
          : conv
      )
    );

    const writePromise =
      authUser && removedAssistant
        ? deleteSingleMessage(
            authUser.uid,
            activeConversation.id,
            removedAssistant.id,
            trimmedMessages.length
          ).catch((err) => {
            console.error('Failed to remove previous reply:', err);
          })
        : undefined;

    void requestAssistantReply(
      activeConversation.id,
      trimmedMessages,
      writePromise
    );
  };

  const handleRetryLast = () => {
    if (!activeConversation || isGenerating) return;
    const lastMsg =
      activeConversation.messages[activeConversation.messages.length - 1];
    if (!lastMsg || lastMsg.role !== 'user') return;
    void requestAssistantReply(
      activeConversation.id,
      activeConversation.messages
    );
  };

  const handleClearConversation = () => {
    if (!activeConversation) return;
    cancelPendingGeneration();
    setChatError(null);
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === activeConversation.id
          ? { ...conv, messages: [], messageCount: 0 }
          : conv
      )
    );
    if (authUser) {
      void clearConversationMessages(authUser.uid, activeConversation.id).catch(
        (err) => console.error('Failed to clear cloud conversation:', err)
      );
    }
  };

  const persistTaskMeta = (uid: string, list: StudyTask[]) => {
    try {
      const map: Record<string, Partial<StudyTask>> = {};
      for (const t of list) {
        if (t.date || t.startTime || t.endTime || t.activityType || t.difficulty) {
          map[t.id] = {
            date: t.date,
            startTime: t.startTime,
            endTime: t.endTime,
            activityType: t.activityType,
            difficulty: t.difficulty,
          };
        }
      }
      window.localStorage.setItem(`studymate-task-meta-${uid}`, JSON.stringify(map));
    } catch {
      // ignore storage errors
    }
  };

  const persistQuizDetail = (uid: string, record: QuizResultRecord) => {
    try {
      const key = `studymate-quiz-details-${uid}`;
      const existing = readStored<Record<string, Partial<QuizResultRecord>>>(key, {});
      existing[record.id] = {
        format: record.format,
        language: record.language,
        subtopic: record.subtopic,
        questions: record.questions,
        userAnswers: record.userAnswers,
      };
      window.localStorage.setItem(key, JSON.stringify(existing));
    } catch {
      // ignore storage errors
    }
  };

  const handleAddTask = (task: Omit<StudyTask, 'id' | 'completed'>) => {
    const next: StudyTask = {
      ...task,
      id: `task-${Date.now()}`,
      completed: false,
    };
    setTasks((prev) => {
      const updatedList = [next, ...prev];
      if (authUser) persistTaskMeta(authUser.uid, updatedList);
      return updatedList;
    });
    if (authUser) {
      void createStudyTaskRemote(authUser.uid, next).catch((err) =>
        console.error('Failed to save task:', err)
      );
    }
  };

  const handleAddTasksBulk = (
    items: Array<Omit<StudyTask, 'id' | 'completed'>>,
    replaceExisting = false
  ) => {
    if (items.length === 0) return;
    const base = Date.now();
    const created: StudyTask[] = items.map((item, idx) => ({
      ...item,
      id: `task-${base}-${idx}`,
      completed: false,
    }));
    const prevTasks = tasks;
    setTasks((prev) => {
      const updatedList = replaceExisting ? created : [...created, ...prev];
      if (authUser) persistTaskMeta(authUser.uid, updatedList);
      return updatedList;
    });
    if (authUser) {
      void replaceStudyTasksBulkRemote(
        authUser.uid,
        created,
        replaceExisting ? prevTasks.map((t) => t.id) : []
      ).catch((err) => console.error('Failed to save generated tasks:', err));
    }
  };

  const handleResetTasks = () => {
    const prevTasks = tasks;
    setTasks([]);
    if (authUser) {
      try {
        window.localStorage.removeItem(`studymate-task-meta-${authUser.uid}`);
      } catch {
        // ignore storage errors
      }
      if (prevTasks.length > 0) {
        void replaceStudyTasksBulkRemote(
          authUser.uid,
          [],
          prevTasks.map((t) => t.id)
        ).catch((err) => console.error('Failed to delete tasks:', err));
      }
    }
  };

  const handleUpdateTask = (updated: StudyTask) => {
    setTasks((prev) => {
      const updatedList = prev.map((t) => (t.id === updated.id ? updated : t));
      if (authUser) persistTaskMeta(authUser.uid, updatedList);
      return updatedList;
    });
    if (authUser) {
      void updateStudyTaskRemote(authUser.uid, updated).catch((err) =>
        console.error('Failed to update task:', err)
      );
    }
  };

  const handleToggleTask = (id: string) => {
    let nextCompleted = false;
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        nextCompleted = !t.completed;
        return { ...t, completed: nextCompleted };
      })
    );
    if (authUser) {
      void toggleStudyTaskRemote(authUser.uid, id, nextCompleted).catch((err) =>
        console.error('Failed to update task:', err)
      );
    }
  };

  const handleDeleteTask = (id: string) => {
    setTasks((prev) => {
      const updatedList = prev.filter((t) => t.id !== id);
      if (authUser) persistTaskMeta(authUser.uid, updatedList);
      return updatedList;
    });
    if (authUser) {
      void deleteStudyTaskRemote(authUser.uid, id).catch((err) =>
        console.error('Failed to delete task:', err)
      );
    }
  };

  const handleSaveQuizResult = (
    result: Omit<QuizResultRecord, 'id' | 'createdAt'>
  ) => {
    const timestampLabel = new Date().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const record: QuizResultRecord = {
      ...result,
      id: `quiz-${Date.now()}`,
      createdAt: timestampLabel,
    };
    setQuizResults((prev) => [record, ...prev]);
    if (authUser) {
      persistQuizDetail(authUser.uid, record);
      void saveQuizResultRemote(authUser.uid, {
        id: record.id,
        topic: record.topic,
        subject: record.subject,
        difficulty: record.difficulty,
        score: record.score,
        total: record.total,
      }).catch((err) => console.error('Failed to save quiz result:', err));
    }
  };

  const handleDocumentUploaded = (docMeta: ApiPdfDocument) => {
    if (!authUser) return;
    void saveUploadedDocumentMeta(authUser.uid, docMeta).catch((err) =>
      console.error('Failed to save document metadata:', err)
    );
  };

  const handleUpdateUser = (nextUser: UserProfile) => {
    setUser(nextUser);
    if (authUser) {
      void saveUserProfile(authUser.uid, nextUser, settings).catch((err) =>
        console.error('Failed to update cloud profile:', err)
      );
    }
  };

  const handleUpdateSettings = (nextSettings: AppSettings) => {
    setSettings(nextSettings);
    if (!authUser) return;
    // Debounce writes so typing inside system instruction never spams Firestore
    if (saveSettingsTimerRef.current !== null) {
      window.clearTimeout(saveSettingsTimerRef.current);
    }
    saveSettingsTimerRef.current = window.setTimeout(() => {
      void saveUserProfile(authUser.uid, user, nextSettings).catch((err) =>
        console.error('Failed to save settings:', err)
      );
    }, 1000);
  };

  if (showWelcome) {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <WelcomeView
          theme={theme}
          authUser={authUser}
          onToggleTheme={() =>
            setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
          }
          onGetStarted={() => {
            dismissWelcome();
            setActiveRoute('dashboard');
          }}
          onSignIn={() => void handleSignIn()}
        />
      </Suspense>
    );
  }

  return (
    <VoiceTutorProvider>
      <div className="min-h-screen flex studymate-canvas text-slate-900 dark:text-[#FAF5F2]">
        <Sidebar
          activeRoute={activeRoute}
          onNavigate={(route) => {
            cancelPendingGeneration();
            setSettingsSection(null);
            setActiveRoute(route);
          }}
          onNewChat={handleNewChat}
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={handleOpenConversation}
          user={user}
          authUser={authUser}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <TopBar
            activeRoute={activeRoute}
            activeChatTitle={activeConversation?.title}
            theme={theme}
            user={user}
            authUser={authUser}
            tasks={tasks}
            onToggleTheme={() =>
              setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
            }
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onBackToDashboard={() => {
              cancelPendingGeneration();
              setActiveRoute('dashboard');
            }}
            onNewChat={handleNewChat}
            onNavigateToSection={(route, sectionId) => {
              cancelPendingGeneration();
              setActiveRoute(route);
              setSettingsSection(sectionId ?? null);
            }}
            onOpenWelcome={() => setShowWelcome(true)}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
          />

        {authError && (
          <div className="px-4 sm:px-6 lg:px-8 py-2.5 bg-red-50 dark:bg-red-500/10 border-b border-red-200 dark:border-red-900/50 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-4">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 min-w-0">
          {activeRoute === 'dashboard' && (
            <DashboardView
              user={user}
              authUser={authUser}
              tutorStyle={settings.tutorStyle}
              conversations={conversations}
              tasks={tasks}
              onNavigate={setActiveRoute}
              onStartChatWithPrompt={handleStartChatFromDashboard}
              onOpenConversation={handleOpenConversation}
              onToggleTask={handleToggleTask}
              onSelectTutorStyle={(tutorStyle) =>
                handleUpdateSettings({ ...settings, tutorStyle })
              }
              onSignIn={() => void handleSignIn()}
              onNewChat={handleNewChat}
            />
          )}

          <Suspense fallback={<RouteLoadingFallback />}>
            {activeRoute === 'chat' && (
              <ChatView
                conversation={activeConversation}
                isGenerating={isGenerating}
                streamingReply={streamingReply}
                loadingMessages={loadingMessages}
                errorMessage={chatError}
                settings={settings}
                onSendMessage={handleSendMessage}
                onRegenerateLast={handleRegenerateLast}
                onRetryLast={handleRetryLast}
                onDismissError={() => setChatError(null)}
                onClearConversation={handleClearConversation}
                onNewChat={handleNewChat}
              />
            )}

            {activeRoute === 'history' && (
              <HistoryView
                conversations={conversations}
                onOpenConversation={handleOpenConversation}
                onRenameConversation={handleRenameConversation}
                onDeleteConversation={handleDeleteConversation}
                onNewChat={handleNewChat}
              />
            )}

            {activeRoute === 'pdf' && (
              <PdfAssistantView onDocumentUploaded={handleDocumentUploaded} />
            )}

            {activeRoute === 'quiz' && (
              <QuizGeneratorView
                quizResults={quizResults}
                onSaveQuizResult={handleSaveQuizResult}
              />
            )}

            {activeRoute === 'notes' && <NotesGeneratorView />}

            {activeRoute === 'planner' && (
              <StudyPlannerView
                tasks={tasks}
                defaultStudentName={user.name}
                onAddTask={handleAddTask}
                onAddTasksBulk={handleAddTasksBulk}
                onUpdateTask={handleUpdateTask}
                onToggleTask={handleToggleTask}
                onDeleteTask={handleDeleteTask}
                onResetTasks={handleResetTasks}
              />
            )}

            {activeRoute === 'settings' && (
              <SettingsView
                theme={theme}
                onSetTheme={setTheme}
                user={user}
                authUser={authUser}
                onSignIn={() => void handleSignIn()}
                onSignOut={() => void handleSignOut()}
                onUpdateUser={handleUpdateUser}
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onOpenWelcome={() => setShowWelcome(true)}
                scrollToSection={settingsSection}
                onScrolled={() => setSettingsSection(null)}
              />
            )}
          </Suspense>
        </main>
      </div>
    </div>
    </VoiceTutorProvider>
  );
}
