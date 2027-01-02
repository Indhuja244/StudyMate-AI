import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Download,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  MessageSquarePlus,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppSettings, ChatMessage, Conversation, RobotMood } from '../types';
import { PROMPT_STARTERS } from '../data/sampleData';
import { IDLE_AUDIO_LEVELS, useVoiceTutor } from '../hooks/useVoiceTutor';
import { MarkdownContent } from './MarkdownContent';
import { RobotMascot } from './RobotMascot';
import { SearchMiniGameStage } from './SearchMiniGameStage';

const VoiceWaveformStrip = memo(function VoiceWaveformStrip({
  subscribeAudioLevels,
}: {
  subscribeAudioLevels: (listener: (levels: number[]) => void) => () => void;
}) {
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    return subscribeAudioLevels((levels) => {
      for (let i = 0; i < IDLE_AUDIO_LEVELS.length; i++) {
        const el = barRefs.current[i];
        if (el) {
          const lvl = levels[i] ?? IDLE_AUDIO_LEVELS[i];
          el.style.height = `${Math.round(6 + lvl * 16)}px`;
        }
      }
    });
  }, [subscribeAudioLevels]);

  return (
    <div
      className="flex items-center gap-1 h-7 px-2 rounded-full bg-[#1C0711]/75 border border-[#F2D2A9]/30 shrink-0"
      aria-hidden="true"
    >
      {IDLE_AUDIO_LEVELS.map((lvl, idx) => (
        <span
          key={idx}
          ref={(el) => {
            barRefs.current[idx] = el;
          }}
          className="w-1 rounded-full bg-gradient-to-t from-[#E83A65] to-[#FCEBD7] transition-[height] duration-75"
          style={{ height: `${Math.round(6 + lvl * 16)}px` }}
        />
      ))}
    </div>
  );
});

interface ChatMessageStreamProps {
  loadingMessages: boolean;
  messages: ChatMessage[];
  lastAssistantId: string | undefined;
  isGenerating: boolean;
  streamingReply: string;
  errorMessage: string | null;
  robotMood: RobotMood;
  ttsSupported: boolean;
  isSpeaking: boolean;
  isPaused: boolean;
  speakingMessageId: string | null;
  copiedId: string | null;
  showFollowUps: boolean;
  bottomRef: RefObject<HTMLDivElement | null>;
  onSendMessage: (content: string) => void;
  onSpeakText: (text: string, id: string) => void;
  onPauseSpeech: () => void;
  onResumeSpeech: () => void;
  onStopSpeech: () => void;
  onCopyMessage: (id: string, text: string) => void;
  onRegenerateLast: () => void;
  onRetryLast: () => void;
  onDismissError: () => void;
}

const ChatMessageStream = memo(function ChatMessageStream({
  loadingMessages,
  messages,
  lastAssistantId,
  isGenerating,
  streamingReply,
  errorMessage,
  robotMood,
  ttsSupported,
  isSpeaking,
  isPaused,
  speakingMessageId,
  copiedId,
  showFollowUps,
  bottomRef,
  onSendMessage,
  onSpeakText,
  onPauseSpeech,
  onResumeSpeech,
  onStopSpeech,
  onCopyMessage,
  onRegenerateLast,
  onRetryLast,
  onDismissError,
}: ChatMessageStreamProps) {
  return (
    <div className="flex-1 overflow-y-auto custom-scroll">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        {loadingMessages ? (
          <div className="py-20 text-center space-y-2 text-sm text-slate-500 dark:text-[#BFAFB4]">
            <div className="flex items-center justify-center gap-1.5">
              <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#A82042] dark:bg-[#F0AE89]" />
              <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#A82042] dark:bg-[#F0AE89]" />
              <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#A82042] dark:bg-[#F0AE89]" />
            </div>
            <p className="text-xs">Loading conversation history...</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="py-8 sm:py-12 space-y-8 studymate-enter">
            <div className="text-center space-y-3.5">
              <RobotMascot size="md" mood={robotMood} className="mx-auto" />
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-[#FAF5F2]">
                What would you like to learn?
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-500 dark:text-[#C5B3B8] max-w-md mx-auto">
                Ask by typing or tap the microphone to speak directly with your AI Tutor and hear responses aloud.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {PROMPT_STARTERS.map((starter, idx) => (
                <button
                  key={starter.title}
                  type="button"
                  onClick={() => onSendMessage(starter.prompt)}
                  className={`group rounded-3xl p-5 text-left flex flex-col justify-between gap-5 transition-all hover:-translate-y-0.5 cursor-pointer ${
                    idx === 0
                      ? 'studymate-card-explore hover:brightness-105'
                      : idx === 2
                      ? 'studymate-card-crimson hover:brightness-105'
                      : 'studymate-glass hover:border-rose-300 dark:hover:border-[#F2D2A9]/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="w-9 h-9 rounded-full studymate-icon-orb flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Lightbulb className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-medium text-[#9E1C3C] dark:text-[#F2D2A9]">
                      {starter.subject}
                    </span>
                  </div>

                  <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2]">
                        {starter.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#BFAFB4] line-clamp-2">
                        {starter.prompt}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#F2D2A9]/80 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] sm:max-w-[75%] space-y-1.5">
                      <div className="rounded-3xl rounded-br-sm studymate-btn-primary px-5 py-3 text-[15px] leading-relaxed">
                        {msg.content}
                      </div>
                      <p className="text-right text-[11px] text-slate-400 dark:text-[#96838A] tabular-nums pr-1">
                        You · {msg.timestamp}
                      </p>
                    </div>
                  </div>
                );
              }

              const isLastAssistant = msg.id === lastAssistantId;
              const isThisSpeaking = isSpeaking && speakingMessageId === msg.id;

              return (
                <div key={msg.id} className="flex items-start gap-3.5">
                  <div className="w-8 h-8 rounded-full studymate-icon-orb flex items-center justify-center shrink-0 mt-0.5">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#BFAFB4]">
                      <span className="font-semibold text-slate-900 dark:text-[#FAF5F2]">
                        StudyMate AI
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{msg.timestamp}</span>
                      {msg.sourceNote && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{msg.sourceNote}</span>
                        </>
                      )}
                    </div>

                    <div className="rounded-3xl studymate-glass p-5 sm:p-6">
                      <MarkdownContent content={msg.content} />
                    </div>

                    {/* Message actions including real TTS Play/Pause/Resume/Stop */}
                    <div className="flex flex-wrap items-center gap-2">
                      {ttsSupported && (
                        isThisSpeaking ? (
                          <>
                            <button
                              type="button"
                              onClick={isPaused ? onResumeSpeech : onPauseSpeech}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium studymate-card-crimson text-[#8F1936] dark:text-[#FCEBD7] cursor-pointer"
                            >
                              {isPaused ? (
                                <>
                                  <Play className="w-3.5 h-3.5" />
                                  <span>Resume</span>
                                </>
                              ) : (
                                <>
                                  <Pause className="w-3.5 h-3.5" />
                                  <span>Pause</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={onStopSpeech}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                            >
                              <Square className="w-3 h-3 fill-current" />
                              <span>Stop</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSpeakText(msg.content, msg.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-slate-500 dark:text-[#BFAFB4] hover:text-slate-900 dark:hover:text-[#FAF5F2] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Listen</span>
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => onCopyMessage(msg.id, msg.content)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-slate-500 dark:text-[#BFAFB4] hover:text-slate-900 dark:hover:text-[#FAF5F2] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      {isLastAssistant && (
                        <button
                          type="button"
                          onClick={onRegenerateLast}
                          disabled={isGenerating}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-slate-500 dark:text-[#BFAFB4] hover:text-slate-900 dark:hover:text-[#FAF5F2] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Regenerate</span>
                        </button>
                      )}
                    </div>

                    {/* Follow-up suggestions */}
                    {showFollowUps &&
                      isLastAssistant &&
                      !isGenerating &&
                      msg.followUps &&
                      msg.followUps.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-2">
                          {msg.followUps.map((followUp) => (
                            <button
                              key={followUp}
                              type="button"
                              onClick={() => onSendMessage(followUp)}
                              className="px-3.5 py-1.5 rounded-full studymate-glass hover:border-rose-300 dark:hover:border-[#F5DAC3]/35 text-xs text-slate-700 dark:text-[#EAD8D4] transition-colors cursor-pointer text-left"
                            >
                              {followUp}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                </div>
              );
            })}

            {isGenerating && (
              streamingReply ? (
                <div className="flex items-start gap-3.5" role="status" aria-live="polite">
                  <div className="w-8 h-8 rounded-full studymate-icon-orb flex items-center justify-center shrink-0 mt-0.5">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#BFAFB4]">
                      <span className="font-semibold text-slate-900 dark:text-[#FAF5F2]">
                        StudyMate AI
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#9E1C3C] dark:text-[#F2D2A9]">
                        Streaming reply...
                      </span>
                    </div>
                    <div className="rounded-3xl studymate-glass p-5 sm:p-6">
                      <MarkdownContent content={streamingReply} />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3.5" role="status" aria-live="polite">
                  <div className="w-8 h-8 rounded-full studymate-icon-orb flex items-center justify-center shrink-0">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <div className="rounded-3xl studymate-glass px-5 py-4 flex items-center gap-3">
                    <div className="flex items-center gap-1">
                      <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#A82042] dark:bg-[#F0AE89]" />
                      <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#A82042] dark:bg-[#F0AE89]" />
                      <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#A82042] dark:bg-[#F0AE89]" />
                    </div>
                    <span className="text-xs text-slate-500 dark:text-[#BFAFB4]">
                      Thinking through your question...
                    </span>
                  </div>
                </div>
              )
            )}

            {errorMessage && !isGenerating && (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-500/10 p-4 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-sm text-red-800 dark:text-red-200">
                  <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                  <div className="space-y-2">
                    <p className="leading-snug">{errorMessage}</p>
                    <button
                      type="button"
                      onClick={onRetryLast}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#190F18] border border-red-200 dark:border-red-800 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100/60 dark:hover:bg-red-900/30 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onDismissError}
                  aria-label="Dismiss error"
                  className="p-1 rounded-full text-red-500 hover:text-red-700 dark:hover:text-red-300 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>
    </div>
  );
});

interface ChatViewProps {
  conversation: Conversation | null;
  isGenerating: boolean;
  streamingReply?: string;
  loadingMessages?: boolean;
  errorMessage: string | null;
  settings: AppSettings;
  onSendMessage: (content: string) => void;
  onRegenerateLast: () => void;
  onRetryLast: () => void;
  onDismissError: () => void;
  onClearConversation: () => void;
  onNewChat: () => void;
}

export function ChatView({
  conversation,
  isGenerating,
  streamingReply = '',
  loadingMessages = false,
  errorMessage,
  settings,
  onSendMessage,
  onRegenerateLast,
  onRetryLast,
  onDismissError,
  onClearConversation,
  onNewChat,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [isComposerFocused, setIsComposerFocused] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showMicHelp, setShowMicHelp] = useState(false);
  const [justFinishedReply, setJustFinishedReply] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const knownMessageIdsRef = useRef<Set<string>>(new Set());
  const wasGeneratingRef = useRef<boolean>(false);

  const messages: ChatMessage[] = useMemo(
    () => conversation?.messages ?? [],
    [conversation?.messages]
  );

  const {
    voiceSettings,
    toggleVoiceEnabled,
    voiceState,
    isListening,
    isSpeaking,
    isPaused,
    speakingMessageId,
    sttSupported,
    ttsSupported,
    micPermission,
    interimTranscript,
    finalTranscript,
    voiceError,
    clearVoiceError,
    subscribeAudioLevels,
    startListening,
    stopListening,
    speakText,
    pauseSpeech,
    resumeSpeech,
    stopSpeech,
    setExternalProcessing,
  } = useVoiceTutor();

  // Keep voice hook processing state synced with real Gemini request state
  useEffect(() => {
    setExternalProcessing(isGenerating);
    return () => setExternalProcessing(false);
  }, [isGenerating, setExternalProcessing]);

  // Reset known message IDs when switching conversations or finishing history load
  useEffect(() => {
    knownMessageIdsRef.current = new Set(messages.map((m) => m.id));
    stopSpeech();
    setJustFinishedReply(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation?.id, loadingMessages]);

  // Auto-speak genuinely newly arrived Gemini assistant replies when voice is enabled
  useEffect(() => {
    if (isGenerating) {
      wasGeneratingRef.current = true;
      return;
    }

    const unseenAssistants = messages.filter(
      (m) => m.role === 'assistant' && !knownMessageIdsRef.current.has(m.id)
    );

    for (const m of messages) {
      knownMessageIdsRef.current.add(m.id);
    }

    if (unseenAssistants.length > 0 && wasGeneratingRef.current) {
      wasGeneratingRef.current = false;
      const latestReply = unseenAssistants[unseenAssistants.length - 1];
      setJustFinishedReply(true);
      const timer = window.setTimeout(() => setJustFinishedReply(false), 3200);

      if (voiceSettings.voiceEnabled && ttsSupported) {
        speakText(latestReply.content, latestReply.id);
      }

      return () => window.clearTimeout(timer);
    }

    wasGeneratingRef.current = false;
  }, [messages, isGenerating, voiceSettings.voiceEnabled, ttsSupported, speakText]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isGenerating, isListening]);

  useEffect(() => {
    if (streamingReply) {
      bottomRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [streamingReply]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (!input) {
      el.style.height = '';
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [input]);

  const handleSubmit = () => {
    const trimmed = input.trim();
    if (!trimmed || isGenerating) return;
    stopSpeech();
    onSendMessage(trimmed);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = '';
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (settings.enterToSend && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleMicToggle = () => {
    if (isGenerating) return;
    if (isListening) {
      stopListening(true);
    } else {
      void startListening((recognizedText) => {
        const cleaned = recognizedText.trim();
        if (cleaned) {
          onSendMessage(cleaned);
        }
      });
    }
  };

  const handleCopyMessage = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  }, []);

  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return messages[i].id;
    }
    return undefined;
  }, [messages]);

  const robotMood: RobotMood = isListening
    ? 'listening'
    : isGenerating
    ? 'thinking'
    : isSpeaking && !isPaused
    ? 'speaking'
    : justFinishedReply
    ? 'happy'
    : 'idle';

  const voiceStatusLabel =
    voiceState === 'listening'
      ? 'Listening...'
      : voiceState === 'processing'
      ? 'Thinking...'
      : voiceState === 'speaking'
      ? isPaused
        ? 'Voice paused'
        : 'Speaking reply...'
      : voiceSettings.voiceEnabled
      ? 'Voice ready'
      : 'Voice muted';

  const handleExportMarkdown = () => {
    if (messages.length === 0) return;
    const title = conversation?.title || 'StudyMate Conversation';
    const subject = conversation?.subject || 'General Study';
    const lines = [
      `# ${title}`,
      ``,
      `**Subject:** ${subject}  `,
      `**Exported:** ${new Date().toLocaleString()}`,
      ``,
      `---`,
      ``,
    ];
    for (const msg of messages) {
      lines.push(
        `### ${msg.role === 'user' ? 'Student' : 'StudyMate AI'} (${msg.timestamp})`
      );
      lines.push(``);
      lines.push(msg.content);
      lines.push(``);
      lines.push(`---`);
      lines.push(``);
    }
    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'studymate-chat';
    const blob = new Blob([lines.join('\n')], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] studymate-canvas">
      {/* Sub-header toolbar with live RobotMascot companion + Voice playback controls */}
      <div className="px-4 sm:px-6 lg:px-8 py-2.5 bg-white/85 dark:bg-[#12060D]/85 backdrop-blur-md border-b border-slate-200 dark:border-[#F2D2A9]/12 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <RobotMascot size="xs" mood={robotMood} className="shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-[#FAF5F2] truncate">
              {conversation ? conversation.title : 'New Study Session'}
            </p>
            <p className="text-xs text-slate-500 dark:text-[#BFAFB4] truncate">
              {conversation ? `${conversation.subject} · ` : ''}
              Style: {settings.tutorStyle} ·{' '}
              <span className="text-[#9E1C3C] dark:text-[#F2D2A9] font-medium">
                {voiceStatusLabel}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
          {/* Active TTS Play/Pause/Resume & Stop controls */}
          {isSpeaking && (
            <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full studymate-card-crimson border border-[#F2D2A9]/30">
              <button
                type="button"
                onClick={isPaused ? resumeSpeech : pauseSpeech}
                aria-label={isPaused ? 'Resume voice playback' : 'Pause voice playback'}
                className="h-6 px-2 inline-flex items-center gap-1 rounded-full text-[11px] font-medium text-[#8F1936] dark:text-[#FCEBD7] hover:bg-white/20 transition-colors cursor-pointer"
              >
                {isPaused ? (
                  <>
                    <Play className="w-3 h-3" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3 h-3" />
                    <span>Pause</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={stopSpeech}
                aria-label="Stop voice playback"
                className="h-6 px-2 inline-flex items-center gap-1 rounded-full text-[11px] font-medium text-red-700 dark:text-red-300 hover:bg-white/20 transition-colors cursor-pointer"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Stop</span>
              </button>
            </div>
          )}

          {/* Voice Auto-Speak On/Off Toggle */}
          {ttsSupported && (
            <button
              type="button"
              onClick={toggleVoiceEnabled}
              aria-pressed={voiceSettings.voiceEnabled}
              title={
                voiceSettings.voiceEnabled
                  ? 'Voice replies enabled — click to mute'
                  : 'Voice replies muted — click to enable'
              }
              className={`h-8 px-3 inline-flex items-center gap-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                voiceSettings.voiceEnabled
                  ? 'studymate-card-crimson border-rose-300 dark:border-[#F2D2A9]/35 text-[#8F1936] dark:text-[#FCEBD7]'
                  : 'border-slate-200 dark:border-[#F5DAC3]/18 text-slate-500 dark:text-[#96838A] hover:text-slate-900 dark:hover:text-[#FAF5F2]'
              }`}
            >
              {voiceSettings.voiceEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {voiceSettings.voiceEnabled ? 'Voice On' : 'Voice Off'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onNewChat}
            className="h-8 px-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/18 text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors cursor-pointer whitespace-nowrap"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New chat</span>
          </button>

          {messages.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="h-8 px-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/18 text-xs font-medium text-slate-700 dark:text-[#FAF5F2] hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Export .md</span>
              </button>
              <button
                type="button"
                onClick={onClearConversation}
                className="h-8 px-3 inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-[#F5DAC3]/18 text-xs font-medium text-slate-600 dark:text-[#C5B3B8] hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900/60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Clear</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Memoized Message stream — unaffected by typing/focus keystrokes */}
      <ChatMessageStream
        loadingMessages={loadingMessages}
        messages={messages}
        lastAssistantId={lastAssistantId}
        isGenerating={isGenerating}
        streamingReply={streamingReply}
        errorMessage={errorMessage}
        robotMood={robotMood}
        ttsSupported={ttsSupported}
        isSpeaking={isSpeaking}
        isPaused={isPaused}
        speakingMessageId={speakingMessageId}
        copiedId={copiedId}
        showFollowUps={settings.showFollowUps}
        bottomRef={bottomRef}
        onSendMessage={onSendMessage}
        onSpeakText={speakText}
        onPauseSpeech={pauseSpeech}
        onResumeSpeech={resumeSpeech}
        onStopSpeech={stopSpeech}
        onCopyMessage={handleCopyMessage}
        onRegenerateLast={onRegenerateLast}
        onRetryLast={onRetryLast}
        onDismissError={onDismissError}
      />

      {/* Composer + Live Voice Waveform + Permission Guide */}
      <div className="px-4 sm:px-6 lg:px-8 py-4 bg-white/85 dark:bg-[#12060D]/85 backdrop-blur-md border-t border-slate-200 dark:border-[#F2D2A9]/12 shrink-0">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {/* Live Voice Listening Waveform & Transcript Panel */}
          {isListening && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl studymate-card-crimson px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 studymate-dropdown-enter"
            >
              <div className="flex items-center gap-3 min-w-0">
                <VoiceWaveformStrip subscribeAudioLevels={subscribeAudioLevels} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#8F1936] dark:text-[#FCEBD7]">
                    Listening — speak your question...
                  </p>
                  <p className="text-xs text-slate-600 dark:text-[#D5C5C9] truncate">
                    {`${finalTranscript} ${interimTranscript}`.trim() ||
                      'Waiting for speech...'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => stopListening(true)}
                  className="h-7 px-3 rounded-full studymate-btn-primary text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  Done &amp; Send
                </button>
                <button
                  type="button"
                  onClick={() => stopListening(false)}
                  className="h-7 px-3 rounded-full border border-slate-300 dark:border-[#F2D2A9]/25 text-xs font-medium text-slate-700 dark:text-[#EAD8D4] hover:bg-white/10 cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Voice Error Alert */}
          {voiceError && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-500/10 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>{voiceError}</span>
              </div>
              <button
                type="button"
                onClick={clearVoiceError}
                aria-label="Dismiss voice notice"
                className="p-1 rounded-full hover:bg-amber-200/50 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Microphone Permission Explanation Panel */}
          {showMicHelp && (
            <div className="rounded-2xl studymate-glass px-4 py-3 text-xs text-slate-600 dark:text-[#D5C5C9] flex items-start justify-between gap-3 studymate-dropdown-enter">
              <div className="space-y-1">
                <p className="font-semibold text-slate-900 dark:text-[#FAF5F2]">
                  Microphone &amp; Voice Tutor Guide
                </p>
                <p className="leading-relaxed">
                  StudyMate AI requests microphone access only when you press the microphone button. Your spoken question is transcribed by your browser&apos;s speech recognition engine and sent directly to Gemini, and the tutor&apos;s real response is read aloud.{' '}
                  {micPermission === 'denied' &&
                    'Permission is currently blocked — click the lock/site-settings icon in your browser bar to allow Microphone.'}
                  {!sttSupported &&
                    'Your current browser does not support Web Speech Recognition; please try Chrome, Edge, or Safari for voice input.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMicHelp(false)}
                aria-label="Close microphone explanation"
                className="p-1 rounded-full text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div
            onFocus={() => setIsComposerFocused(true)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setIsComposerFocused(false);
              }
            }}
            className="relative flex items-end gap-2 px-3 py-2.5 min-h-[64px] rounded-3xl studymate-minigame-composer"
          >
            <SearchMiniGameStage
              variant="composer"
              isFocused={isComposerFocused}
              hasValue={input.length > 0}
              isLongInput={input.length > 85 || input.includes('\n')}
              rightReservePx={138}
            />

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isListening
                  ? 'Listening via microphone...'
                  : 'Ask a follow-up question, paste code, or tap the mic to speak...'
              }
              className={`relative z-20 flex-1 min-w-0 resize-none bg-transparent px-2 pt-1 text-sm text-[#FFF8F1] placeholder:text-[#E8CBC1]/80 focus:outline-none max-h-40 custom-scroll ${
                input.length > 85 || input.includes('\n') ? 'pb-2' : 'pb-5'
              }`}
            />

            {/* Microphone Permission Info Toggle */}
            <button
              type="button"
              onClick={() => setShowMicHelp((prev) => !prev)}
              aria-label="Microphone permission info"
              title="How microphone permission works"
              className="relative z-20 mb-0.5 h-9 w-9 rounded-full studymate-icon-orb flex items-center justify-center hover:brightness-110 transition-all cursor-pointer shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {/* Animated Microphone Button */}
            <div className="relative z-20 mb-0.5 shrink-0">
              {isListening && (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-[#C82850]/60 studymate-mic-pulse pointer-events-none"
                />
              )}
              <button
                type="button"
                onClick={handleMicToggle}
                disabled={isGenerating}
                aria-label={
                  isListening ? 'Stop listening and send' : 'Ask using microphone'
                }
                title={
                  !sttSupported
                    ? 'Speech recognition unsupported in this browser'
                    : isListening
                    ? 'Tap to stop and send spoken question'
                    : 'Tap to speak your question'
                }
                className={`relative h-9 w-9 rounded-full flex items-center justify-center transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isListening
                    ? 'bg-gradient-to-br from-[#E12D58] to-[#861331] text-white ring-2 ring-[#F2D2A9]/60 shadow-lg'
                    : 'studymate-icon-orb hover:brightness-110'
                }`}
              >
                {isListening ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!input.trim() || isGenerating}
              aria-label="Send message"
              className="relative z-20 mb-0.5 h-9 w-9 rounded-full studymate-btn-primary flex items-center justify-center cursor-pointer disabled:cursor-not-allowed shrink-0"
            >
              <ArrowUp className="w-4.5 h-4.5" />
            </button>
          </div>

          <p className="text-[11px] text-center text-slate-400 dark:text-[#8E7B82]">
            {settings.enterToSend
              ? 'Press Enter to send · Shift+Enter for new line · Mic sends voice to Gemini'
              : 'Shift+Enter for new line · Click Send or Mic to ask Gemini'}
          </p>
        </div>
      </div>
    </div>
  );
}
