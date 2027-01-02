import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { VoiceInteractionState, VoiceSettings } from '../types';

const VOICE_STORAGE_KEY = 'studymate-voice-settings';

const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  voiceEnabled: true,
  speechRate: 1.0,
  preferredVoiceURI: '',
};

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: BrowserSpeechRecognitionResult;
  };
}

interface BrowserSpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: ((ev: Event) => void) | null;
  onend: ((ev: Event) => void) | null;
  onerror: ((ev: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function readVoiceSettings(): VoiceSettings {
  try {
    const raw = window.localStorage.getItem(VOICE_STORAGE_KEY);
    if (!raw) return DEFAULT_VOICE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<VoiceSettings>;
    return {
      voiceEnabled:
        typeof parsed.voiceEnabled === 'boolean'
          ? parsed.voiceEnabled
          : DEFAULT_VOICE_SETTINGS.voiceEnabled,
      speechRate:
        typeof parsed.speechRate === 'number' &&
        parsed.speechRate >= 0.7 &&
        parsed.speechRate <= 1.6
          ? parsed.speechRate
          : DEFAULT_VOICE_SETTINGS.speechRate,
      preferredVoiceURI:
        typeof parsed.preferredVoiceURI === 'string'
          ? parsed.preferredVoiceURI
          : '',
    };
  } catch {
    return DEFAULT_VOICE_SETTINGS;
  }
}

/**
 * Converts Markdown-formatted AI responses into clean, natural-sounding
 * spoken text without reading formatting symbols aloud.
 */
export function formatTextForSpeech(rawMarkdown: string): string {
  if (!rawMarkdown) return '';
  let text = rawMarkdown
    // Replace fenced code blocks with a brief spoken cue
    .replace(/```[\s\S]*?```/g, ' Code snippet shown on screen. ')
    // Inline code backticks -> keep content
    .replace(/`([^`]+)`/g, '$1')
    // Markdown links [label](url) -> label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Images ![alt](url) -> alt
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    // Strip markdown headings & blockquotes
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    // Strip table separator rows
    .replace(/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*$/gm, ' ')
    // Replace pipes in table rows with commas
    .replace(/\|/g, ', ')
    // Remove bold/italic/strikethrough markers
    .replace(/(\*\*|__|\*|_|~~)/g, '')
    // Replace bullet markers with gentle pauses
    .replace(/^\s*[-*+•]\s+/gm, '')
    // Collapse excess newlines/whitespace
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return text;
}

export type MicPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

interface VoiceTutorContextValue {
  voiceSettings: VoiceSettings;
  updateVoiceSettings: (patch: Partial<VoiceSettings>) => void;
  toggleVoiceEnabled: () => void;

  voiceState: VoiceInteractionState;
  isListening: boolean;
  isSpeaking: boolean;
  isPaused: boolean;
  speakingMessageId: string | null;

  sttSupported: boolean;
  ttsSupported: boolean;
  availableVoices: SpeechSynthesisVoice[];
  micPermission: MicPermissionState;

  interimTranscript: string;
  finalTranscript: string;
  voiceError: string | null;
  clearVoiceError: () => void;

  subscribeAudioLevels: (listener: (levels: number[]) => void) => () => void;

  startListening: (onTranscriptReady: (text: string) => void) => Promise<void>;
  stopListening: (submitIfPresent?: boolean) => void;

  speakText: (rawText: string, messageId?: string) => void;
  pauseSpeech: () => void;
  resumeSpeech: () => void;
  stopSpeech: () => void;
  setExternalProcessing: (processing: boolean) => void;
}

const VoiceTutorContext = createContext<VoiceTutorContextValue | null>(null);

export const IDLE_AUDIO_LEVELS = [
  0.16, 0.24, 0.18, 0.3, 0.22, 0.28, 0.18, 0.24, 0.2, 0.26, 0.18, 0.22,
];

function pickNaturalVoice(
  voices: SpeechSynthesisVoice[],
  preferredURI: string
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) return exact;
  }
  const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = enVoices.length > 0 ? enVoices : voices;
  const preferredKeywords = ['natural', 'neural', 'google', 'samantha', 'aria', 'jenny', 'daniel'];
  for (const kw of preferredKeywords) {
    const match = pool.find((v) => v.name.toLowerCase().includes(kw));
    if (match) return match;
  }
  return pool.find((v) => v.default) || pool[0] || null;
}

export function VoiceTutorProvider({ children }: { children: ReactNode }) {
  const [voiceSettings, setVoiceSettings] = useState<VoiceSettings>(readVoiceSettings);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [externalProcessing, setExternalProcessing] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [micPermission, setMicPermission] = useState<MicPermissionState>(() =>
    getSpeechRecognitionCtor() ? 'prompt' : 'unsupported'
  );
  const [interimTranscript, setInterimTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const audioLevelsRef = useRef<number[]>(IDLE_AUDIO_LEVELS);
  const audioListenersRef = useRef<Set<(levels: number[]) => void>>(new Set());
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const onSubmitCallbackRef = useRef<((text: string) => void) | null>(null);
  const accumulatedFinalRef = useRef<string>('');
  const latestInterimRef = useRef<string>('');
  const submittedForSessionRef = useRef<boolean>(false);
  const manualStopRef = useRef<boolean>(false);
  const speechIdRef = useRef<number>(0);

  const emitAudioLevels = useCallback((levels: number[]) => {
    audioLevelsRef.current = levels;
    audioListenersRef.current.forEach((listener) => listener(levels));
  }, []);

  const subscribeAudioLevels = useCallback(
    (listener: (levels: number[]) => void) => {
      audioListenersRef.current.add(listener);
      listener(audioLevelsRef.current);
      return () => {
        audioListenersRef.current.delete(listener);
      };
    },
    []
  );

  const sttSupported = getSpeechRecognitionCtor() !== null;
  const ttsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    try {
      window.localStorage.setItem(
        VOICE_STORAGE_KEY,
        JSON.stringify(voiceSettings)
      );
    } catch {
      // ignore storage errors
    }
  }, [voiceSettings]);

  // Query microphone permission status if Permissions API supports it
  useEffect(() => {
    if (!sttSupported) {
      setMicPermission('unsupported');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          const syncState = () => {
            if (status.state === 'granted') setMicPermission('granted');
            else if (status.state === 'denied') setMicPermission('denied');
            else setMicPermission('prompt');
          };
          syncState();
          status.onchange = syncState;
        })
        .catch(() => {
          // Permissions API may reject 'microphone' in Firefox/Safari; keep 'prompt'
        });
    }
  }, [sttSupported]);

  // Load TTS voices
  useEffect(() => {
    if (!ttsSupported) return;
    const synth = window.speechSynthesis;
    const loadVoices = () => {
      const list = synth.getVoices();
      if (list.length > 0) {
        setAvailableVoices(list);
      }
    };
    loadVoices();
    synth.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [ttsSupported]);

  const cleanupAudioAnalyser = useCallback(() => {
    if (analyserRafRef.current !== null) {
      window.cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    emitAudioLevels(IDLE_AUDIO_LEVELS);
  }, [emitAudioLevels]);

  const stopSpeech = useCallback(() => {
    speechIdRef.current += 1;
    if (ttsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis errors
      }
    }
    setIsSpeaking(false);
    setIsPaused(false);
    setSpeakingMessageId(null);
  }, [ttsSupported]);

  const pauseSpeech = useCallback(() => {
    if (!ttsSupported || !isSpeaking) return;
    try {
      window.speechSynthesis.pause();
      setIsPaused(true);
    } catch {
      // ignore synthesis errors
    }
  }, [ttsSupported, isSpeaking]);

  const resumeSpeech = useCallback(() => {
    if (!ttsSupported || !isSpeaking) return;
    try {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } catch {
      // ignore synthesis errors
    }
  }, [ttsSupported, isSpeaking]);

  const speakText = useCallback(
    (rawText: string, messageId?: string) => {
      if (!ttsSupported) {
        setVoiceError(
          'Text-to-speech playback is not supported in this browser.'
        );
        return;
      }

      const cleanText = formatTextForSpeech(rawText);
      if (!cleanText) return;

      stopSpeech();
      const mySpeechId = ++speechIdRef.current;

      // Split long responses into sentence-sized chunks for reliable browser synthesis
      const sentences = cleanText.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [cleanText];
      const chunks: string[] = [];
      let buffer = '';
      for (const sentence of sentences) {
        const s = sentence.trim();
        if (!s) continue;
        if (buffer.length + s.length + 1 <= 220) {
          buffer = buffer ? `${buffer} ${s}` : s;
        } else {
          if (buffer) chunks.push(buffer);
          buffer = s;
        }
      }
      if (buffer) chunks.push(buffer);

      const synth = window.speechSynthesis;
      const voices = synth.getVoices();
      const chosenVoice = pickNaturalVoice(
        voices.length > 0 ? voices : availableVoices,
        voiceSettings.preferredVoiceURI
      );

      setIsSpeaking(true);
      setIsPaused(false);
      setSpeakingMessageId(messageId ?? null);

      const speakChunk = (idx: number) => {
        if (speechIdRef.current !== mySpeechId) return;
        if (idx >= chunks.length) {
          setIsSpeaking(false);
          setIsPaused(false);
          setSpeakingMessageId(null);
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[idx]);
        if (chosenVoice) utterance.voice = chosenVoice;
        utterance.rate = voiceSettings.speechRate;
        utterance.pitch = 1.0;

        utterance.onend = () => {
          if (speechIdRef.current !== mySpeechId) return;
          speakChunk(idx + 1);
        };
        utterance.onerror = () => {
          if (speechIdRef.current !== mySpeechId) return;
          setIsSpeaking(false);
          setIsPaused(false);
          setSpeakingMessageId(null);
        };

        try {
          synth.speak(utterance);
        } catch {
          setIsSpeaking(false);
          setIsPaused(false);
          setSpeakingMessageId(null);
        }
      };

      speakChunk(0);
    },
    [
      ttsSupported,
      stopSpeech,
      availableVoices,
      voiceSettings.preferredVoiceURI,
      voiceSettings.speechRate,
    ]
  );

  const startWaveformCapture = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      setMicPermission('granted');

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      const bins = new Uint8Array(analyser.frequencyBinCount);
      const bars = new Array<number>(12);
      const sampleLoop = () => {
        if (!mediaStreamRef.current) return;
        analyser.getByteFrequencyData(bins);
        for (let i = 0; i < 12; i++) {
          const val = bins[i + 1] ?? 0;
          bars[i] = Math.min(1, Math.max(0.14, val / 170));
        }
        emitAudioLevels(bars);
        analyserRafRef.current = window.requestAnimationFrame(sampleLoop);
      };
      analyserRafRef.current = window.requestAnimationFrame(sampleLoop);
    } catch (err) {
      if (
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
      ) {
        setMicPermission('denied');
      }
      // SpeechRecognition may still run or handle its own error
    }
  }, [emitAudioLevels]);

  const stopListening = useCallback(
    (submitIfPresent = true) => {
      manualStopRef.current = true;
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        try {
          rec.stop();
        } catch {
          try {
            rec.abort();
          } catch {
            // ignore
          }
        }
      }
      cleanupAudioAnalyser();
      setIsListening(false);

      if (submitIfPresent && !submittedForSessionRef.current) {
        const text = `${accumulatedFinalRef.current} ${latestInterimRef.current}`.trim();
        if (text && onSubmitCallbackRef.current) {
          submittedForSessionRef.current = true;
          onSubmitCallbackRef.current(text);
        }
      }
      accumulatedFinalRef.current = '';
      latestInterimRef.current = '';
      setInterimTranscript('');
    },
    [cleanupAudioAnalyser]
  );

  const startListening = useCallback(
    async (onTranscriptReady: (text: string) => void) => {
      setVoiceError(null);
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setMicPermission('unsupported');
        setVoiceError(
          'Voice input requires a browser with Web Speech Recognition (such as Chrome, Edge, or Safari).'
        );
        return;
      }

      if (isListening) {
        stopListening(true);
        return;
      }

      // Pause/stop any active TTS so mic never picks up tutor output
      stopSpeech();

      onSubmitCallbackRef.current = onTranscriptReady;
      accumulatedFinalRef.current = '';
      latestInterimRef.current = '';
      submittedForSessionRef.current = false;
      manualStopRef.current = false;
      setFinalTranscript('');
      setInterimTranscript('');

      // Start live waveform capture if available
      void startWaveformCapture();

      try {
        const recognition = new Ctor();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = navigator.language || 'en-US';
        recognitionRef.current = recognition;

        recognition.onstart = () => {
          setIsListening(true);
          setMicPermission('granted');
        };

        recognition.onresult = (event: BrowserSpeechRecognitionEvent) => {
          let interim = '';
          let finalSegment = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            const phrase = res[0]?.transcript ?? '';
            if (res.isFinal) {
              finalSegment += ` ${phrase}`;
            } else {
              interim += ` ${phrase}`;
            }
          }
          if (finalSegment.trim()) {
            accumulatedFinalRef.current = `${accumulatedFinalRef.current} ${finalSegment}`.trim();
            setFinalTranscript(accumulatedFinalRef.current);
          }
          latestInterimRef.current = interim.trim();
          setInterimTranscript(latestInterimRef.current);
        };

        recognition.onerror = (event: BrowserSpeechRecognitionErrorEvent) => {
          cleanupAudioAnalyser();
          setIsListening(false);
          recognitionRef.current = null;

          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setMicPermission('denied');
            setVoiceError(
              'Microphone access was blocked. Allow microphone permission in your browser address bar to speak questions.'
            );
          } else if (event.error === 'audio-capture') {
            setVoiceError(
              'No microphone was detected. Connect a microphone and try again.'
            );
          } else if (event.error === 'no-speech') {
            setVoiceError(
              'No speech was detected. Tap the microphone and speak clearly.'
            );
          } else if (event.error === 'network') {
            setVoiceError(
              'Speech recognition network service is unavailable right now. Please type or try again.'
            );
          } else if (event.error !== 'aborted') {
            setVoiceError(`Voice input error: ${event.error}`);
          }
        };

        recognition.onend = () => {
          cleanupAudioAnalyser();
          setIsListening(false);
          recognitionRef.current = null;

          if (!submittedForSessionRef.current) {
            const combined = `${accumulatedFinalRef.current} ${latestInterimRef.current}`.trim();
            if (combined && onSubmitCallbackRef.current) {
              submittedForSessionRef.current = true;
              onSubmitCallbackRef.current(combined);
            }
          }
          accumulatedFinalRef.current = '';
          latestInterimRef.current = '';
          setInterimTranscript('');
        };

        recognition.start();
        setIsListening(true);
      } catch (err) {
        cleanupAudioAnalyser();
        setIsListening(false);
        setVoiceError(
          err instanceof Error
            ? err.message
            : 'Unable to start voice recognition in this browser.'
        );
      }
    },
    [
      isListening,
      stopListening,
      stopSpeech,
      startWaveformCapture,
      cleanupAudioAnalyser,
    ]
  );

  // Clean up mic & synthesis on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      cleanupAudioAnalyser();
      if (ttsSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [cleanupAudioAnalyser, ttsSupported]);

  const updateVoiceSettings = useCallback((patch: Partial<VoiceSettings>) => {
    setVoiceSettings((prev) => {
      const next = { ...prev, ...patch };
      if (patch.voiceEnabled === false) {
        stopSpeech();
      }
      return next;
    });
  }, [stopSpeech]);

  const toggleVoiceEnabled = useCallback(() => {
    setVoiceSettings((prev) => {
      const nextEnabled = !prev.voiceEnabled;
      if (!nextEnabled) {
        stopSpeech();
      }
      return { ...prev, voiceEnabled: nextEnabled };
    });
  }, [stopSpeech]);

  const clearVoiceError = useCallback(() => setVoiceError(null), []);

  const voiceState: VoiceInteractionState = isListening
    ? 'listening'
    : externalProcessing
    ? 'processing'
    : isSpeaking
    ? 'speaking'
    : 'idle';

  const value = useMemo<VoiceTutorContextValue>(
    () => ({
      voiceSettings,
      updateVoiceSettings,
      toggleVoiceEnabled,
      voiceState,
      isListening,
      isSpeaking,
      isPaused,
      speakingMessageId,
      sttSupported,
      ttsSupported,
      availableVoices,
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
    }),
    [
      voiceSettings,
      updateVoiceSettings,
      toggleVoiceEnabled,
      voiceState,
      isListening,
      isSpeaking,
      isPaused,
      speakingMessageId,
      sttSupported,
      ttsSupported,
      availableVoices,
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
    ]
  );

  return (
    <VoiceTutorContext.Provider value={value}>
      {children}
    </VoiceTutorContext.Provider>
  );
}

export function useVoiceTutor(): VoiceTutorContextValue {
  const ctx = useContext(VoiceTutorContext);
  if (!ctx) {
    throw new Error('useVoiceTutor must be used inside VoiceTutorProvider');
  }
  return ctx;
}
