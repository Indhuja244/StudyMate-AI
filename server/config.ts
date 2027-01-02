import dotenv from 'dotenv';

dotenv.config();

export const CONFIG = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-helium').trim(),
  geminiFallbackModels: (
    process.env.GEMINI_FALLBACK_MODELS || 'gemini-3.5-flash-lite,gemini-4-hydrogen'
  )
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean),
  maxMessagesPerRequest: 40,
  maxMessageLength: 8000,
  maxSystemInstructionLength: 2000,
} as const;

export const ALLOWED_TUTOR_STYLES = [
  'clear',
  'detailed',
  'socratic',
  'concise',
] as const;

export type TutorStyleKey = (typeof ALLOWED_TUTOR_STYLES)[number];
