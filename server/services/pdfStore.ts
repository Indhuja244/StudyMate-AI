import crypto from 'crypto';
import path from 'path';

export type DocumentProcessingStatus =
  | 'UPLOADING'
  | 'EXTRACTING'
  | 'INDEXING'
  | 'READY'
  | 'ERROR';

export interface PdfChunk {
  id: string;
  docId: string;
  page: number;
  text: string;
  tokens: string[];
}

export interface PdfChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: number[];
  grounded?: boolean;
  excerpts?: Array<{ page: number; snippet: string }>;
  timestamp: string;
}

export interface StoredPdfDocument {
  id: string;
  name: string;
  subject: string;
  pages: number;
  sizeBytes: number;
  sizeLabel: string;
  sha256: string;
  status: DocumentProcessingStatus;
  errorMessage?: string;
  ocrUsed?: boolean;
  emptyPages?: number[];
  uploadedAt: string;
  summary: string;
  sampleQuestions: string[];
  chunkCount: number;
  chunks: PdfChunk[];
  chatHistory: PdfChatTurn[];
  isSample?: boolean;
}

const MAX_DOCUMENTS = 25;
const CHUNK_CHAR_SIZE = 1000;
const CHUNK_OVERLAP = 160;
const SMALL_DOC_MAX_CHARS = 3600;
const RELEVANCE_MIN_SCORE = 0.45;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'are', 'was', 'were', 'from',
  'have', 'has', 'had', 'not', 'but', 'what', 'when', 'where', 'which', 'how',
  'why', 'does', 'did', 'can', 'could', 'will', 'would', 'should', 'about',
  'into', 'than', 'then', 'them', 'they', 'their', 'there', 'also', 'been',
  'its', 'our', 'your', 'you', 'is', 'in', 'on', 'at', 'to', 'of', 'a', 'an',
  'or', 'as', 'be', 'by', 'it', 'me', 'my', 'tell', 'explain', 'give', 'more',
  'please', 'could', 'would', 'example', 'summary', 'summarize', 'overview',
]);

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || 'document.pdf');
  const cleaned = base.replace(/[^\w.\- ()]/g, '_').trim();
  if (!cleaned) return 'document.pdf';
  const withExt = cleaned.toLowerCase().endsWith('.pdf')
    ? cleaned
    : `${cleaned}.pdf`;
  if (withExt.length <= 160) return withExt;
  return `${withExt.slice(0, 156).trim()}.pdf`;
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function normalizePageText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
}

export function chunkDocumentPages(
  pageTexts: string[],
  docId: string
): { chunks: PdfChunk[]; emptyPages: number[] } {
  const chunks: PdfChunk[] = [];
  const emptyPages: number[] = [];
  let index = 0;

  for (let p = 0; p < pageTexts.length; p++) {
    const normalized = normalizePageText(pageTexts[p]).replace(/\n+/g, ' ').trim();
    if (!normalized) {
      emptyPages.push(p + 1);
      continue;
    }

    if (normalized.length <= CHUNK_CHAR_SIZE) {
      chunks.push({
        id: `${docId}-c${index++}`,
        docId,
        page: p + 1,
        text: normalized,
        tokens: tokenize(normalized),
      });
      continue;
    }

    let start = 0;
    while (start < normalized.length) {
      const end = Math.min(start + CHUNK_CHAR_SIZE, normalized.length);
      let sliceEnd = end;
      if (end < normalized.length) {
        const lastSpace = normalized.lastIndexOf(' ', end);
        if (lastSpace > start + 250) {
          sliceEnd = lastSpace;
        }
      }
      const slice = normalized.slice(start, sliceEnd).trim();
      if (slice.length > 0) {
        chunks.push({
          id: `${docId}-c${index++}`,
          docId,
          page: p + 1,
          text: slice,
          tokens: tokenize(slice),
        });
      }
      if (sliceEnd >= normalized.length) break;
      start = Math.max(sliceEnd - CHUNK_OVERLAP, start + 1);
    }
  }

  return { chunks, emptyPages };
}

function isBroadSummaryQuery(query: string): boolean {
  return /\b(summari[sz]e|overview|main (idea|topic|concept|point)|what is this (pdf|document|file) about|key takeaway|table of contents|list all)\b/i.test(
    query
  );
}

export function retrieveRelevantChunks(
  doc: StoredPdfDocument,
  query: string,
  topK = 5
): { chunks: PdfChunk[]; matchedRelevant: boolean; usedFullContext: boolean } {
  if (doc.chunks.length === 0) {
    return { chunks: [], matchedRelevant: false, usedFullContext: false };
  }

  if (isBroadSummaryQuery(query)) {
    const totalChars = doc.chunks.reduce((sum, c) => sum + c.text.length, 0);
    return {
      chunks:
        totalChars <= SMALL_DOC_MAX_CHARS
          ? doc.chunks.slice(0, topK)
          : getRepresentativeChunks(doc, 4600),
      matchedRelevant: true,
      usedFullContext: totalChars <= SMALL_DOC_MAX_CHARS,
    };
  }

  const totalChars = doc.chunks.reduce((sum, c) => sum + c.text.length, 0);
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return { chunks: [], matchedRelevant: false, usedFullContext: false };
  }

  const df = new Map<string, number>();
  for (const chunk of doc.chunks) {
    const unique = new Set(chunk.tokens);
    for (const tok of unique) {
      df.set(tok, (df.get(tok) ?? 0) + 1);
    }
  }

  const totalDocs = doc.chunks.length;
  const queryLower = query.toLowerCase().trim();

  const scored = doc.chunks.map((chunk) => {
    const counts = new Map<string, number>();
    for (const tok of chunk.tokens) {
      counts.set(tok, (counts.get(tok) ?? 0) + 1);
    }

    let score = 0;
    for (const qTok of queryTokens) {
      const tf = counts.get(qTok) ?? 0;
      if (tf > 0) {
        const docFreq = df.get(qTok) ?? 1;
        const idf = Math.log(1 + (totalDocs - docFreq + 0.5) / (docFreq + 0.5));
        score += (1 + Math.log(tf)) * idf;
      } else {
        for (const cTok of counts.keys()) {
          if (
            cTok.length >= 4 &&
            qTok.length >= 4 &&
            (cTok.startsWith(qTok) || qTok.startsWith(cTok))
          ) {
            score += 0.35;
            break;
          }
        }
      }
    }

    if (queryLower.length >= 6 && chunk.text.toLowerCase().includes(queryLower)) {
      score += 2.5;
    }

    return { chunk, score };
  });

  const ranked = scored
    .filter((entry) => entry.score >= RELEVANCE_MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((entry) => entry.chunk);

  if (ranked.length === 0) {
    return { chunks: [], matchedRelevant: false, usedFullContext: false };
  }

  if (totalChars <= SMALL_DOC_MAX_CHARS) {
    return {
      chunks: doc.chunks.slice(0, topK),
      matchedRelevant: true,
      usedFullContext: true,
    };
  }

  return { chunks: ranked, matchedRelevant: true, usedFullContext: false };
}

export function getRepresentativeChunks(
  doc: Pick<StoredPdfDocument, 'chunks'>,
  maxChars = 4800
): PdfChunk[] {
  if (doc.chunks.length === 0) return [];
  const selected: PdfChunk[] = [];
  let total = 0;
  const step = Math.max(1, Math.floor(doc.chunks.length / 6));

  for (let i = 0; i < doc.chunks.length; i += step) {
    const ch = doc.chunks[i];
    if (total + ch.text.length > maxChars && selected.length > 0) break;
    selected.push(ch);
    total += ch.text.length;
  }
  return selected;
}

export function toPublicDocument(doc: StoredPdfDocument) {
  return {
    id: doc.id,
    name: doc.name,
    subject: doc.subject,
    pages: doc.pages,
    sizeLabel: doc.sizeLabel,
    status: doc.status,
    errorMessage: doc.errorMessage,
    ocrUsed: Boolean(doc.ocrUsed),
    emptyPagesCount: doc.emptyPages?.length ?? 0,
    uploadedAt: doc.uploadedAt,
    summary: doc.summary,
    sampleQuestions: doc.sampleQuestions,
    chunkCount: doc.chunkCount,
    chatHistory: doc.chatHistory,
    isSample: Boolean(doc.isSample),
  };
}

class PdfDocumentStore {
  private readonly docs = new Map<string, StoredPdfDocument>();

  constructor() {
    this.seedDefaults();
  }

  private seedDefaults() {
    const dsaPages = Array.from({ length: 19 }, () => '');
    dsaPages[5] =
      'Section 2.3 Binary Search Tree Performance. A binary search tree supports search, insertion, and deletion in O(h) time, where h is the height of the tree. When elements are inserted in already sorted order without rebalancing, the tree becomes skewed and h equals n, degrading operations to O(n). Balanced trees like AVL and Red-Black trees enforce O(log n) height using rotations.';
    dsaPages[13] =
      'Section 4.1 Graph Traversals. Breadth-First Search (BFS) uses a FIFO queue and explores vertices layer by layer, making it ideal for shortest paths in unweighted graphs. Depth-First Search (DFS) uses a stack or recursion to follow each branch as deeply as possible before backtracking. Both run in O(V + E) time using adjacency lists.';
    dsaPages[18] =
      'Section 5.2 Dijkstra Shortest Path Constraints. Dijkstra is a greedy algorithm that requires all edge weights to be non-negative. Once a vertex is popped with the minimum tentative distance, the algorithm assumes no future path can lower it—an assumption that breaks when negative edges exist. For graphs with negative weights, use the Bellman-Ford algorithm instead.';

    const dsaRes = chunkDocumentPages(dsaPages, 'doc-dsa');
    this.docs.set('doc-dsa', {
      id: 'doc-dsa',
      name: 'CS201_Trees_and_Graphs_Notes.pdf',
      subject: 'Computer Science',
      pages: 24,
      sizeBytes: 1887436,
      sizeLabel: '1.80 MB',
      sha256: 'sample-dsa-trees-graphs',
      status: 'READY',
      ocrUsed: false,
      emptyPages: [],
      uploadedAt: 'Dec 28, 2026',
      summary:
        'Sample lecture notes covering binary search tree height, balanced AVL rotations, BFS vs. DFS traversals, and Dijkstra shortest path constraints.',
      sampleQuestions: [
        'What is the difference between BFS and DFS?',
        'When does a Binary Search Tree degrade to O(n)?',
        'Does Dijkstra handle negative edge weights?',
      ],
      chunkCount: dsaRes.chunks.length,
      chunks: dsaRes.chunks,
      chatHistory: [],
      isSample: true,
    });

    const econPages = Array.from({ length: 13 }, () => '');
    econPages[4] =
      'Section 1.4 Open Market Operations. When a central bank purchases government bonds from commercial banks, it injects reserves into the banking system. Higher reserve supply pushes the short-term interbank interest rate downward, lowering borrowing costs for firms and households and stimulating investment.';
    econPages[12] =
      'Section 3.2 The Liquidity Trap. A liquidity trap occurs when nominal interest rates are near zero and households prefer holding cash over bonds because bonds offer negligible return. In this regime, conventional expansionary monetary policy becomes largely ineffective at stimulating aggregate demand, so fiscal policy often plays a larger role.';

    const econRes = chunkDocumentPages(econPages, 'doc-econ');
    this.docs.set('doc-econ', {
      id: 'doc-econ',
      name: 'ECON104_Macro_Monetary_Policy.pdf',
      subject: 'Economics',
      pages: 18,
      sizeBytes: 1258291,
      sizeLabel: '1.20 MB',
      sha256: 'sample-econ-monetary-policy',
      status: 'READY',
      ocrUsed: false,
      emptyPages: [],
      uploadedAt: 'Dec 26, 2026',
      summary:
        'Sample course handout detailing central bank instruments, open market operations, interest rate transmission, and the liquidity trap.',
      sampleQuestions: [
        'How do open market operations affect interest rates?',
        'What happens during a liquidity trap?',
      ],
      chunkCount: econRes.chunks.length,
      chunks: econRes.chunks,
      chatHistory: [],
      isSample: true,
    });
  }

  list(): StoredPdfDocument[] {
    return Array.from(this.docs.values()).reverse();
  }

  get(id: string): StoredPdfDocument | undefined {
    return this.docs.get(id);
  }

  findByHash(sha256: string): StoredPdfDocument | undefined {
    for (const doc of this.docs.values()) {
      if (!doc.isSample && doc.status === 'READY' && doc.sha256 === sha256) {
        return doc;
      }
    }
    return undefined;
  }

  add(doc: StoredPdfDocument): void {
    if (this.docs.size >= MAX_DOCUMENTS) {
      const oldestNonSample = Array.from(this.docs.values()).find((d) => !d.isSample);
      if (oldestNonSample) {
        this.docs.delete(oldestNonSample.id);
      }
    }
    this.docs.set(doc.id, doc);
  }

  appendChatTurn(docId: string, turn: PdfChatTurn): boolean {
    const doc = this.docs.get(docId);
    if (!doc) return false;
    doc.chatHistory.push(turn);
    if (doc.chatHistory.length > 60) {
      doc.chatHistory = doc.chatHistory.slice(-60);
    }
    return true;
  }

  clearChatHistory(docId: string): boolean {
    const doc = this.docs.get(docId);
    if (!doc) return false;
    doc.chatHistory = [];
    return true;
  }

  delete(id: string): boolean {
    const target = this.docs.get(id);
    if (!target || target.isSample) return false;
    return this.docs.delete(id);
  }
}

export const pdfStore = new PdfDocumentStore();
