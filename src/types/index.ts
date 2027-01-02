export type NavRoute =
  | 'dashboard'
  | 'chat'
  | 'history'
  | 'pdf'
  | 'quiz'
  | 'notes'
  | 'planner'
  | 'settings';

export type ThemeMode = 'light' | 'dark';

export type TutorStyle = 'clear' | 'detailed' | 'socratic' | 'concise';

export type QuizFormat = 'mcq' | 'true_false' | 'multi_select';

export type StudyActivityType = 'Study' | 'Revision' | 'Practice' | 'Buffer';

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  followUps?: string[];
  sourceNote?: string;
}

export interface Conversation {
  id: string;
  title: string;
  subject: string;
  updatedAt: string;
  messages: ChatMessage[];
  messageCount?: number;
  loaded?: boolean;
}

export interface QuizQuestion {
  id: string;
  type?: QuizFormat;
  question: string;
  options: string[];
  correctIndex: number;
  correctIndices?: number[];
  explanation: string;
  difficulty?: DifficultyLevel;
  topicRef?: string;
}

export interface QuizResultRecord {
  id: string;
  topic: string;
  subject: string;
  difficulty: DifficultyLevel;
  score: number;
  total: number;
  createdAt: string;
  format?: QuizFormat;
  language?: string;
  subtopic?: string;
  questions?: QuizQuestion[];
  userAnswers?: Record<string, number[]>;
}

export interface StudyDocument {
  id: string;
  name: string;
  subject: string;
  pages: number;
  sizeLabel: string;
  uploadedAt: string;
  summary: string;
  sampleQuestions: string[];
  snippets: Array<{
    page: number;
    section: string;
    content: string;
    keywords: string[];
  }>;
}

export interface QuizSet {
  id: string;
  topic: string;
  subject: string;
  difficulty: DifficultyLevel;
  format?: QuizFormat;
  language?: string;
  questions: QuizQuestion[];
}

export interface StructuredNote {
  topic: string;
  subject: string;
  generatedAt: string;
  introduction: string;
  definitions: Array<{ term: string; definition: string }>;
  coreConcepts: Array<{ title: string; summary: string }>;
  keyPoints: string[];
  realWorldExamples: string[];
  prosAndCons: {
    advantages: string[];
    disadvantages: string[];
  };
  conclusion: string;
  examQuestions: string[];
}

export interface StudyTask {
  id: string;
  subject: string;
  topic: string;
  examDate: string;
  durationMinutes: number;
  priority: 'High' | 'Medium' | 'Low';
  scheduledDay: string;
  scheduledSlot: string;
  completed: boolean;
  date?: string;
  startTime?: string;
  endTime?: string;
  activityType?: StudyActivityType;
  difficulty?: DifficultyLevel;
}

export interface UserProfile {
  name: string;
  email: string;
  level: string;
  major: string;
  avatarUrl: string;
  dailyGoalMinutes: number;
}

export interface AppSettings {
  tutorStyle: TutorStyle;
  systemInstruction: string;
  enterToSend: boolean;
  showFollowUps: boolean;
}

export type VoiceInteractionState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'speaking';

export interface VoiceSettings {
  voiceEnabled: boolean;
  speechRate: number;
  preferredVoiceURI: string;
}

export type RobotMood =
  | 'idle'
  | 'greeting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'happy'
  | 'excited'
  | 'walking'
  | 'dancing';

