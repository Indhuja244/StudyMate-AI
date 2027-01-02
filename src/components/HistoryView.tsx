import { memo, useMemo, useState, type KeyboardEvent } from 'react';
import {
  BookOpen,
  Check,
  ChevronRight,
  History,
  MessageSquarePlus,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { Conversation } from '../types';
import { MiniGameSearchBar } from './MiniGameSearchBar';
import { RobotMascot } from './RobotMascot';

interface HistoryViewProps {
  conversations: Conversation[];
  onOpenConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onNewChat: () => void;
}

export const HistoryView = memo(function HistoryView({
  conversations,
  onOpenConversation,
  onRenameConversation,
  onDeleteConversation,
  onNewChat,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const subjects = useMemo(() => {
    const unique = Array.from(new Set(conversations.map((c) => c.subject)));
    return ['All', ...unique];
  }, [conversations]);

  const filtered = useMemo(() => {
    return conversations.filter((conv) => {
      const matchesSubject =
        subjectFilter === 'All' || conv.subject === subjectFilter;
      const lower = query.trim().toLowerCase();
      const matchesQuery =
        !lower ||
        conv.title.toLowerCase().includes(lower) ||
        conv.subject.toLowerCase().includes(lower) ||
        conv.messages.some((m) => m.content.toLowerCase().includes(lower));
      return matchesSubject && matchesQuery;
    });
  }, [conversations, query, subjectFilter]);

  const startRename = (conv: Conversation) => {
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const cancelRename = () => {
    setEditingId(null);
    setDraftTitle('');
  };

  const saveRename = (id: string) => {
    const trimmed = draftTitle.trim();
    if (!trimmed) return;
    onRenameConversation(id, trimmed.slice(0, 120));
    setEditingId(null);
    setDraftTitle('');
  };

  const handleRenameKeyDown = (e: KeyboardEvent<HTMLInputElement>, id: string) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      saveRename(id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelRename();
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 studymate-enter">
      <div className="rounded-3xl studymate-card-amber p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <RobotMascot size="sm" className="shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#9E1C3C] dark:text-[#F2D2A9] shrink-0" />
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#FAF5F2]">
                Chat History
              </h1>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-[#D5C5C9]">
              Revisit, rename, or resume saved study explanations and follow-up threads.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-full studymate-btn-primary text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>New Conversation</span>
        </button>
      </div>

      {/* Search & subject filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <MiniGameSearchBar
          value={query}
          onChange={setQuery}
          placeholder="Search topics or keywords..."
          ariaLabel="Search saved conversations"
          className="flex-1 max-w-xl"
        />

        <div className="flex items-center gap-1 p-1 rounded-full studymate-glass overflow-x-auto">
          {subjects.map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => setSubjectFilter(subj)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                subjectFilter === subj
                  ? 'studymate-btn-primary'
                  : 'text-slate-600 dark:text-[#C5B3B8] hover:text-slate-900 dark:hover:text-[#FAF5F2]'
              }`}
            >
              {subj}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation list */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl studymate-glass p-12 text-center">
          <p className="text-base font-medium text-slate-900 dark:text-[#FAF5F2]">
            No conversations found
          </p>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-[#BFAFB4]">
            Try clearing your search filter or start a new study session.
          </p>
          <button
            type="button"
            onClick={onNewChat}
            className="mt-5 inline-flex items-center gap-2 h-9 px-5 rounded-full studymate-btn-primary text-sm font-medium cursor-pointer"
          >
            Start new chat
          </button>
        </div>
      ) : (
        <div className="rounded-3xl studymate-glass divide-y divide-slate-100 dark:divide-[#F5DAC3]/10 overflow-hidden">
          {filtered.map((conv) => {
            const firstUserMsg = conv.messages.find((m) => m.role === 'user');
            const isEditing = editingId === conv.id;

            return (
              <div
                key={conv.id}
                className="group flex items-start justify-between gap-4 p-5 hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
              >
                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center shrink-0 mt-0.5">
                    <BookOpen className="w-4 h-4" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#BFAFB4] mb-1">
                      <span className="font-medium text-[#9E1C3C] dark:text-[#F2D2A9]">
                        {conv.subject}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{conv.updatedAt}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {conv.messageCount ?? conv.messages.length} messages
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="flex items-center gap-2 mt-1">
                        <input
                          type="text"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onKeyDown={(e) => handleRenameKeyDown(e, conv.id)}
                          autoFocus
                          maxLength={120}
                          aria-label="Conversation title"
                          className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-white dark:bg-[#241421] border border-[#A82042] text-sm text-slate-900 dark:text-[#FAF5F2] focus:outline-none focus:ring-2 focus:ring-[#A82042]/35"
                        />
                        <button
                          type="button"
                          onClick={() => saveRename(conv.id)}
                          disabled={!draftTitle.trim()}
                          aria-label="Save title"
                          className="p-2 rounded-full studymate-btn-primary cursor-pointer shrink-0"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={cancelRename}
                          aria-label="Cancel rename"
                          className="p-2 rounded-full border border-slate-200 dark:border-[#F5DAC3]/20 text-slate-500 dark:text-[#C5B3B8] hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenConversation(conv.id)}
                        className="w-full text-left cursor-pointer"
                      >
                        <h2 className="text-base font-semibold text-slate-900 dark:text-[#FAF5F2] truncate">
                          {conv.title}
                        </h2>
                        {firstUserMsg && (
                          <p className="mt-1 text-sm text-slate-500 dark:text-[#BFAFB4] line-clamp-1">
                            {firstUserMsg.content}
                          </p>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {!isEditing && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startRename(conv)}
                      aria-label={`Rename ${conv.title}`}
                      className="w-8 h-8 rounded-full studymate-icon-orb flex items-center justify-center hover:brightness-110 transition-all cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConversation(conv.id)}
                      aria-label={`Delete ${conv.title}`}
                      className="w-8 h-8 rounded-full border border-slate-200 dark:border-[#F5DAC3]/18 flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenConversation(conv.id)}
                      aria-label={`Open ${conv.title}`}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 dark:text-[#F2D2A9]/80 group-hover:translate-x-0.5 transition-transform cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
