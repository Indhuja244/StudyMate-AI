import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import type {
  AppSettings,
  ChatMessage,
  Conversation,
  QuizResultRecord,
  StudyTask,
  TutorStyle,
  UserProfile,
} from '../types';
import type { ApiPdfDocument } from './api';

const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function ensureSafeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100);
  return ID_REGEX.test(cleaned) ? cleaned : `id-${Date.now()}`;
}

function clamp(text: string, maxLen: number): string {
  return String(text || '').trim().slice(0, maxLen);
}

function formatTimestamp(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Just now';
}

function formatTimeOnly(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function sanitizeDate(raw: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? raw
    : new Date().toISOString().slice(0, 10);
}

export async function loadUserProfile(uid: string): Promise<{
  profile: Partial<UserProfile>;
  settings: Partial<AppSettings>;
} | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      profile: {
        name: typeof data.displayName === 'string' ? data.displayName : undefined,
        major: typeof data.major === 'string' ? data.major : undefined,
        level: typeof data.level === 'string' ? data.level : undefined,
        dailyGoalMinutes:
          typeof data.dailyGoalMinutes === 'number'
            ? data.dailyGoalMinutes
            : undefined,
      },
      settings: {
        tutorStyle:
          typeof data.tutorStyle === 'string'
            ? (data.tutorStyle as TutorStyle)
            : undefined,
        systemInstruction:
          typeof data.systemInstruction === 'string'
            ? data.systemInstruction
            : undefined,
        enterToSend:
          typeof data.enterToSend === 'boolean' ? data.enterToSend : undefined,
        showFollowUps:
          typeof data.showFollowUps === 'boolean'
            ? data.showFollowUps
            : undefined,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  uid: string,
  profile: UserProfile,
  settings: AppSettings
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const safeGoal = Math.min(
      600,
      Math.max(15, Math.round(Number(profile.dailyGoalMinutes) || 120))
    );
    await setDoc(doc(db, 'users', uid), {
      uid,
      displayName: clamp(profile.name, 80) || 'Student',
      major: clamp(profile.major, 100),
      level: clamp(profile.level, 80),
      dailyGoalMinutes: safeGoal,
      tutorStyle: settings.tutorStyle,
      systemInstruction: clamp(settings.systemInstruction, 2000),
      enterToSend: Boolean(settings.enterToSend),
      showFollowUps: Boolean(settings.showFollowUps),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserConversations(
  uid: string
): Promise<Conversation[]> {
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, path),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        title: typeof data.title === 'string' ? data.title : 'Study Session',
        subject: typeof data.subject === 'string' ? data.subject : 'General Study',
        updatedAt: formatTimestamp(data.updatedAt),
        messageCount:
          typeof data.messageCount === 'number' ? data.messageCount : 0,
        messages: [],
        loaded: false,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadConversationMessages(
  uid: string,
  conversationId: string
): Promise<ChatMessage[]> {
  const safeConvId = ensureSafeId(conversationId);
  const path = `users/${uid}/conversations/${safeConvId}/messages`;
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        role: data.role === 'assistant' ? 'assistant' : 'user',
        content: typeof data.content === 'string' ? data.content : '',
        timestamp: formatTimeOnly(data.createdAt),
        sourceNote:
          typeof data.sourceNote === 'string' ? data.sourceNote : undefined,
        followUps: Array.isArray(data.followUps)
          ? data.followUps.filter((x): x is string => typeof x === 'string')
          : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createConversationWithMessage(
  uid: string,
  conv: { id: string; title: string; subject: string },
  userMsg: ChatMessage
): Promise<void> {
  const convId = ensureSafeId(conv.id);
  const msgId = ensureSafeId(userMsg.id);
  const convPath = `users/${uid}/conversations/${convId}`;
  const msgPath = `${convPath}/messages/${msgId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, convPath), {
      ownerId: uid,
      title: clamp(conv.title, 120) || 'Study Session',
      subject: clamp(conv.subject, 60) || 'General Study',
      messageCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, msgPath), {
      ownerId: uid,
      role: userMsg.role,
      content: clamp(userMsg.content, 20000),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, convPath);
  }
}

export async function appendMessageToConversation(
  uid: string,
  conversationId: string,
  msg: ChatMessage,
  nextMessageCount: number,
  updatedSubject?: string
): Promise<void> {
  const convId = ensureSafeId(conversationId);
  const msgId = ensureSafeId(msg.id);
  const convPath = `users/${uid}/conversations/${convId}`;
  const msgPath = `${convPath}/messages/${msgId}`;

  try {
    const batch = writeBatch(db);
    const msgPayload: Record<string, unknown> = {
      ownerId: uid,
      role: msg.role,
      content: clamp(msg.content, 20000),
      createdAt: serverTimestamp(),
    };
    if (msg.sourceNote) {
      msgPayload.sourceNote = clamp(msg.sourceNote, 80);
    }
    if (msg.followUps && msg.followUps.length > 0) {
      msgPayload.followUps = msg.followUps
        .slice(0, 5)
        .map((f) => clamp(f, 160))
        .filter(Boolean);
    }

    batch.set(doc(db, msgPath), msgPayload);

    const convPatch: Record<string, unknown> = {
      messageCount: Math.min(500, Math.max(0, Math.floor(nextMessageCount))),
      updatedAt: serverTimestamp(),
    };
    if (updatedSubject) {
      convPatch.subject = clamp(updatedSubject, 60) || 'General Study';
    }
    batch.update(doc(db, convPath), convPatch);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, convPath);
  }
}

export async function deleteConversationCascade(
  uid: string,
  conversationId: string
): Promise<void> {
  const convId = ensureSafeId(conversationId);
  const convPath = `users/${uid}/conversations/${convId}`;
  const msgsPath = `${convPath}/messages`;
  try {
    const msgsSnap = await getDocs(query(collection(db, msgsPath), limit(100)));
    const batch = writeBatch(db);
    msgsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, convPath));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, convPath);
  }
}

export async function renameConversationRemote(
  uid: string,
  conversationId: string,
  title: string
): Promise<void> {
  const convId = ensureSafeId(conversationId);
  const convPath = `users/${uid}/conversations/${convId}`;
  try {
    await updateDoc(doc(db, convPath), {
      title: clamp(title, 120) || 'Study Session',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, convPath);
  }
}

export async function deleteSingleMessage(
  uid: string,
  conversationId: string,
  messageId: string,
  nextMessageCount: number
): Promise<void> {
  const convId = ensureSafeId(conversationId);
  const msgId = ensureSafeId(messageId);
  const convPath = `users/${uid}/conversations/${convId}`;
  const msgPath = `${convPath}/messages/${msgId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, msgPath));
    batch.update(doc(db, convPath), {
      messageCount: Math.max(0, Math.floor(nextMessageCount)),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, msgPath);
  }
}

export async function clearConversationMessages(
  uid: string,
  conversationId: string
): Promise<void> {
  const convId = ensureSafeId(conversationId);
  const convPath = `users/${uid}/conversations/${convId}`;
  const msgsPath = `${convPath}/messages`;
  try {
    const msgsSnap = await getDocs(query(collection(db, msgsPath), limit(100)));
    const batch = writeBatch(db);
    msgsSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.update(doc(db, convPath), {
      messageCount: 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, convPath);
  }
}

export async function loadStudyTasks(uid: string): Promise<StudyTask[]> {
  const path = `users/${uid}/studyTasks`;
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        subject: typeof data.subject === 'string' ? data.subject : 'General',
        topic: typeof data.topic === 'string' ? data.topic : '',
        examDate: typeof data.examDate === 'string' ? data.examDate : '2027-01-20',
        durationMinutes:
          typeof data.durationMinutes === 'number' ? data.durationMinutes : 45,
        priority:
          data.priority === 'High' || data.priority === 'Low'
            ? data.priority
            : 'Medium',
        scheduledDay:
          typeof data.scheduledDay === 'string' ? data.scheduledDay : 'Today',
        scheduledSlot:
          typeof data.scheduledSlot === 'string'
            ? data.scheduledSlot
            : '05:00 PM',
        completed: Boolean(data.completed),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStudyTaskRemote(
  uid: string,
  task: StudyTask
): Promise<void> {
  const taskId = ensureSafeId(task.id);
  const path = `users/${uid}/studyTasks/${taskId}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      subject: clamp(task.subject, 80) || 'General',
      topic: clamp(task.topic, 200) || 'Study task',
      examDate: sanitizeDate(task.examDate),
      durationMinutes: Math.min(
        600,
        Math.max(5, Math.round(Number(task.durationMinutes) || 45))
      ),
      priority: task.priority,
      scheduledDay: clamp(task.scheduledDay, 40) || 'Today',
      scheduledSlot: clamp(task.scheduledSlot, 40) || '05:00 PM',
      completed: Boolean(task.completed),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleStudyTaskRemote(
  uid: string,
  taskId: string,
  completed: boolean
): Promise<void> {
  const safeId = ensureSafeId(taskId);
  const path = `users/${uid}/studyTasks/${safeId}`;
  try {
    await updateDoc(doc(db, path), {
      completed: Boolean(completed),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStudyTaskRemote(
  uid: string,
  task: StudyTask
): Promise<void> {
  const safeId = ensureSafeId(task.id);
  const path = `users/${uid}/studyTasks/${safeId}`;
  try {
    await updateDoc(doc(db, path), {
      subject: clamp(task.subject, 80) || 'General',
      topic: clamp(task.topic, 200) || 'Study task',
      examDate: sanitizeDate(task.examDate),
      durationMinutes: Math.min(
        600,
        Math.max(5, Math.round(Number(task.durationMinutes) || 45))
      ),
      priority: task.priority,
      scheduledDay: clamp(task.scheduledDay, 40) || 'Today',
      scheduledSlot: clamp(task.scheduledSlot, 40) || '05:00 PM',
      completed: Boolean(task.completed),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudyTaskRemote(
  uid: string,
  taskId: string
): Promise<void> {
  const safeId = ensureSafeId(taskId);
  const path = `users/${uid}/studyTasks/${safeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function replaceStudyTasksBulkRemote(
  uid: string,
  tasksToCreate: StudyTask[],
  taskIdsToDelete: string[] = []
): Promise<void> {
  const basePath = `users/${uid}/studyTasks`;
  try {
    const ops: Array<
      | { type: 'delete'; id: string }
      | { type: 'set'; task: StudyTask }
    > = [
      ...taskIdsToDelete.map((id) => ({ type: 'delete' as const, id })),
      ...tasksToCreate.map((task) => ({ type: 'set' as const, task })),
    ];

    const BATCH_LIMIT = 450;
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const slice = ops.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const op of slice) {
        if (op.type === 'delete') {
          batch.delete(doc(db, `${basePath}/${ensureSafeId(op.id)}`));
        } else {
          const task = op.task;
          batch.set(doc(db, `${basePath}/${ensureSafeId(task.id)}`), {
            ownerId: uid,
            subject: clamp(task.subject, 80) || 'General',
            topic: clamp(task.topic, 200) || 'Study task',
            examDate: sanitizeDate(task.examDate),
            durationMinutes: Math.min(
              600,
              Math.max(5, Math.round(Number(task.durationMinutes) || 45))
            ),
            priority: task.priority,
            scheduledDay: clamp(task.scheduledDay, 40) || 'Today',
            scheduledSlot: clamp(task.scheduledSlot, 40) || '05:00 PM',
            completed: Boolean(task.completed),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}

export async function loadQuizResults(uid: string): Promise<QuizResultRecord[]> {
  const path = `users/${uid}/quizResults`;
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        topic: typeof data.topic === 'string' ? data.topic : 'Quiz',
        subject: typeof data.subject === 'string' ? data.subject : 'General',
        difficulty:
          data.difficulty === 'Easy' || data.difficulty === 'Hard'
            ? data.difficulty
            : 'Medium',
        score: typeof data.score === 'number' ? data.score : 0,
        total: typeof data.total === 'number' ? data.total : 1,
        createdAt: formatTimestamp(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveQuizResultRemote(
  uid: string,
  result: Omit<QuizResultRecord, 'createdAt'>
): Promise<void> {
  const safeId = ensureSafeId(result.id);
  const path = `users/${uid}/quizResults/${safeId}`;
  const total = Math.min(50, Math.max(1, Math.floor(result.total)));
  const score = Math.min(total, Math.max(0, Math.floor(result.score)));
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      topic: clamp(result.topic, 200) || 'Practice Quiz',
      subject: clamp(result.subject, 80) || 'General',
      difficulty: result.difficulty,
      score,
      total,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveUploadedDocumentMeta(
  uid: string,
  docMeta: ApiPdfDocument
): Promise<void> {
  const safeId = ensureSafeId(docMeta.id);
  const path = `users/${uid}/documents/${safeId}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      name: clamp(docMeta.name, 180) || 'document.pdf',
      subject: clamp(docMeta.subject, 80) || 'Uploaded Material',
      pages: Math.min(2000, Math.max(1, Math.floor(docMeta.pages || 1))),
      sizeLabel: clamp(docMeta.sizeLabel, 30) || '0.1 MB',
      chunkCount: Math.min(5000, Math.max(0, Math.floor(docMeta.chunkCount || 0))),
      summary: clamp(docMeta.summary, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
