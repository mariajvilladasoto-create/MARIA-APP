import Dexie, { type Table } from 'dexie';
import { v4 as uuidv4 } from 'uuid';
import type {
  AISettings,
  AppSettings,
  AudioClip,
  BlobRecord,
  DocumentItem,
  FlashcardDeck,
  Folder,
  KnowCard,
  MemoryBubble,
  PageData,
  PaperColor,
  PaperTemplateId,
  QuizSet,
  ReminderItem,
  RevisionNote,
  StudyPlan,
} from '../types/models';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'app-settings',
  language: 'es',
  theme: 'system',
  applePencilOnly: true,
  pressureSensitivity: 1.0,
  autoAdvanceZoom: true,
  quickColors: ['#111827', '#007AFF', '#E11D48'],
  quickWidths: [2.2, 4.0, 7.0],
  studentProfile: {
    onboardingCompleted: false,
    level: 'IGCSE',
    board: 'Pearson Edexcel',
    subjects: ['Mathematics', 'Chemistry', 'Physics', 'Biology'],
  },
  gamification: {
    xp: 120,
    streakDays: 1,
    quizzesCompleted: 0,
  },
};

export const AI_SETTINGS_STORAGE_KEY = 'maria_app_ai_settings_v1';

export const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-2.0-flash',
]);

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const DEFAULT_AI_SETTINGS: AISettings = {
  provider: 'gemini',
  geminiApiKey: '',
  geminiModel: DEFAULT_GEMINI_MODEL,
  openaiApiKey: '',
  openaiModel: 'gpt-4o-mini',
};

export function loadAISettings(): AISettings {
  try {
    const raw = localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AISettings>;
    const rawGeminiModel =
      typeof parsed.geminiModel === 'string' && parsed.geminiModel.trim()
        ? parsed.geminiModel.trim()
        : DEFAULT_GEMINI_MODEL;
    const migrated = DEPRECATED_GEMINI_MODELS.has(rawGeminiModel);
    const next: AISettings = {
      provider: parsed.provider === 'openai' ? 'openai' : 'gemini',
      geminiApiKey: typeof parsed.geminiApiKey === 'string' ? parsed.geminiApiKey : '',
      geminiModel: migrated ? DEFAULT_GEMINI_MODEL : rawGeminiModel,
      openaiApiKey: typeof parsed.openaiApiKey === 'string' ? parsed.openaiApiKey : '',
      openaiModel:
        typeof parsed.openaiModel === 'string' && parsed.openaiModel
          ? parsed.openaiModel
          : DEFAULT_AI_SETTINGS.openaiModel,
    };
    if (migrated) {
      localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    }
    return next;
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export function saveAISettings(settings: AISettings): void {
  localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

export class MariaDatabase extends Dexie {
  folders!: Table<Folder, string>;
  documents!: Table<DocumentItem, string>;
  pages!: Table<PageData, string>;
  blobs!: Table<BlobRecord, string>;
  audioClips!: Table<AudioClip, string>;
  decks!: Table<FlashcardDeck, string>;
  settings!: Table<AppSettings, string>;
  revisionNotes!: Table<RevisionNote, string>;
  studyPlans!: Table<StudyPlan, string>;
  reminders!: Table<ReminderItem, string>;
  memoryBubbles!: Table<MemoryBubble, string>;
  quizzes!: Table<QuizSet, string>;
  knows!: Table<KnowCard, string>;

  constructor() {
    super('MariaAppDB_v1');
    this.version(1).stores({
      folders: 'id, parentId, trashedAt, updatedAt',
      documents: 'id, folderId, type, favorite, trashedAt, updatedAt',
      pages: 'id, documentId, [documentId+order], bookmarked',
      blobs: 'id',
      audioClips: 'id, documentId, pageId, createdAt',
      decks: 'id, updatedAt',
      settings: 'id',
    });
    this.version(2).stores({
      folders: 'id, parentId, trashedAt, updatedAt',
      documents: 'id, folderId, type, favorite, trashedAt, updatedAt',
      pages: 'id, documentId, [documentId+order], bookmarked',
      blobs: 'id',
      audioClips: 'id, documentId, pageId, createdAt',
      decks: 'id, updatedAt',
      settings: 'id',
      revisionNotes: 'id, level, board, subject, confidence, updatedAt',
      studyPlans: 'id, level, examDateISO, updatedAt',
      reminders: 'id, dueAt, completed, category, createdAt',
      memoryBubbles: 'id, createdAt',
    });
    this.version(3).stores({
      folders: 'id, parentId, trashedAt, updatedAt',
      documents: 'id, folderId, type, favorite, trashedAt, updatedAt',
      pages: 'id, documentId, [documentId+order], bookmarked',
      blobs: 'id',
      audioClips: 'id, documentId, pageId, createdAt',
      decks: 'id, updatedAt',
      settings: 'id',
      revisionNotes: 'id, level, board, subject, confidence, updatedAt',
      studyPlans: 'id, level, examDateISO, updatedAt',
      reminders: 'id, dueAt, completed, category, createdAt',
      memoryBubbles: 'id, createdAt',
      quizzes: 'id, subject, level, createdAt',
      knows: 'id, subject, level, saved, createdAt',
    });
  }
}

export const db = new MariaDatabase();

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore Safari restriction errors
  }
  return false;
}

export function createEmptyPage(
  documentId: string,
  order: number,
  templateId: PaperTemplateId = 'lined-medium',
  paperColor: PaperColor = 'white',
  width = 768,
  height = 1024
): PageData {
  return {
    id: uuidv4(),
    documentId,
    order,
    width,
    height,
    rotation: 0,
    templateId,
    paperColor,
    bookmarked: false,
    strokes: [],
    shapes: [],
    textBoxes: [],
    stickyNotes: [],
    images: [],
    stickers: [],
    tapes: [],
    updatedAt: Date.now(),
  };
}

export async function getAppSettings(): Promise<AppSettings> {
  const existing = await db.settings.get('app-settings');
  if (!existing) {
    await db.settings.put(DEFAULT_APP_SETTINGS);
    return { ...DEFAULT_APP_SETTINGS };
  }
  return {
    ...DEFAULT_APP_SETTINGS,
    ...existing,
    quickColors:
      existing.quickColors?.length === 3
        ? existing.quickColors
        : DEFAULT_APP_SETTINGS.quickColors,
    quickWidths:
      existing.quickWidths?.length === 3
        ? existing.quickWidths
        : DEFAULT_APP_SETTINGS.quickWidths,
  };
}

export async function saveAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getAppSettings();
  const next: AppSettings = { ...current, ...patch, id: 'app-settings' };
  await db.settings.put(next);
  return next;
}

export async function createFolder(name: string, parentId: string | null, color = '#60A5FA'): Promise<Folder> {
  const now = Date.now();
  const folder: Folder = {
    id: uuidv4(),
    name: name.trim() || 'Carpeta',
    parentId,
    color,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
  };
  await db.folders.put(folder);
  return folder;
}

export async function getDocumentPages(documentId: string): Promise<PageData[]> {
  const list = await db.pages.where('documentId').equals(documentId).toArray();
  return list.sort((a, b) => a.order - b.order);
}

export async function savePage(page: PageData): Promise<void> {
  const updated = { ...page, updatedAt: Date.now() };
  await db.pages.put(updated);
  await db.documents.update(page.documentId, { updatedAt: updated.updatedAt });
}

export async function duplicateDocument(docId: string): Promise<DocumentItem | null> {
  const orig = await db.documents.get(docId);
  if (!orig) return null;
  const now = Date.now();
  const newDocId = uuidv4();
  let newPdfBlobId = orig.pdfBlobId;
  if (orig.pdfBlobId) {
    const blob = await db.blobs.get(orig.pdfBlobId);
    if (blob) {
      newPdfBlobId = uuidv4();
      await db.blobs.put({ id: newPdfBlobId, mimeType: blob.mimeType, data: blob.data.slice(0) });
    }
  }
  const origPages = await getDocumentPages(docId);
  const pageMap = new Map<string, string>();
  const newPages = origPages.map((p) => {
    const nid = uuidv4();
    pageMap.set(p.id, nid);
    return {
      ...structuredClone(p),
      id: nid,
      documentId: newDocId,
      updatedAt: now,
    };
  });
  const newDoc: DocumentItem = {
    ...structuredClone(orig),
    id: newDocId,
    title: `${orig.title} (Copia)`,
    pdfBlobId: newPdfBlobId,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
    outlines: (orig.outlines || []).map((o) => ({
      ...o,
      id: uuidv4(),
      pageId: pageMap.get(o.pageId) ?? newPages[0]?.id ?? o.pageId,
    })),
  };
  await db.transaction('rw', db.documents, db.pages, async () => {
    await db.documents.put(newDoc);
    if (newPages.length) await db.pages.bulkPut(newPages);
  });
  return newDoc;
}

export async function deleteDocumentPermanently(docId: string): Promise<void> {
  const doc = await db.documents.get(docId);
  const clips = await db.audioClips.where('documentId').equals(docId).toArray();
  await db.transaction('rw', db.documents, db.pages, db.audioClips, db.blobs, async () => {
    await db.pages.where('documentId').equals(docId).delete();
    await db.audioClips.where('documentId').equals(docId).delete();
    if (doc?.pdfBlobId) {
      await db.blobs.delete(doc.pdfBlobId);
    }
    for (const c of clips) {
      await db.blobs.delete(c.blobId);
    }
    await db.documents.delete(docId);
  });
}

export async function deleteFolderPermanently(folderId: string): Promise<void> {
  const childDocs = await db.documents.where('folderId').equals(folderId).toArray();
  for (const d of childDocs) {
    await deleteDocumentPermanently(d.id);
  }
  const childFolders = await db.folders.where('parentId').equals(folderId).toArray();
  for (const f of childFolders) {
    await deleteFolderPermanently(f.id);
  }
  await db.folders.delete(folderId);
}

export async function searchDocuments(query: string): Promise<DocumentItem[]> {
  const q = query.trim().toLowerCase();
  const docs = (await db.documents.toArray()).filter((d) => !d.trashedAt);
  if (!q) return docs.sort((a, b) => b.updatedAt - a.updatedAt);

  const pages = await db.pages.toArray();
  const matchedDocIds = new Set<string>();
  for (const d of docs) {
    if (d.title.toLowerCase().includes(q)) matchedDocIds.add(d.id);
    if (d.textBlocks?.some((b) => b.content.toLowerCase().includes(q))) {
      matchedDocIds.add(d.id);
    }
  }
  for (const p of pages) {
    if (p.pdfText?.toLowerCase().includes(q)) matchedDocIds.add(p.documentId);
    if (p.textBoxes?.some((tb) => tb.text.toLowerCase().includes(q))) {
      matchedDocIds.add(p.documentId);
    }
    if (p.stickyNotes?.some((sn) => sn.text.toLowerCase().includes(q))) {
      matchedDocIds.add(p.documentId);
    }
  }
  return docs.filter((d) => matchedDocIds.has(d.id)).sort((a, b) => b.updatedAt - a.updatedAt);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export interface BackupPayload {
  version: 1 | 2;
  exportedAt: string;
  folders: Folder[];
  documents: DocumentItem[];
  pages: PageData[];
  audioClips: AudioClip[];
  decks: FlashcardDeck[];
  settings: AppSettings[];
  blobs: Array<{ id: string; mimeType: string; dataBase64: string }>;
  revisionNotes?: RevisionNote[];
  studyPlans?: StudyPlan[];
  reminders?: ReminderItem[];
  memoryBubbles?: MemoryBubble[];
}

export async function exportFullBackup(): Promise<string> {
  const [
    folders,
    documents,
    pages,
    audioClips,
    decks,
    settings,
    rawBlobs,
    revisionNotes,
    studyPlans,
    reminders,
    memoryBubbles,
  ] = await Promise.all([
    db.folders.toArray(),
    db.documents.toArray(),
    db.pages.toArray(),
    db.audioClips.toArray(),
    db.decks.toArray(),
    db.settings.toArray(),
    db.blobs.toArray(),
    db.revisionNotes.toArray(),
    db.studyPlans.toArray(),
    db.reminders.toArray(),
    db.memoryBubbles.toArray(),
  ]);
  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    folders,
    documents,
    pages,
    audioClips,
    decks,
    settings,
    blobs: rawBlobs.map((b) => ({
      id: b.id,
      mimeType: b.mimeType,
      dataBase64: arrayBufferToBase64(b.data),
    })),
    revisionNotes,
    studyPlans,
    reminders,
    memoryBubbles,
  };
  return JSON.stringify(payload);
}

export async function importFullBackup(jsonText: string): Promise<{ docs: number; pages: number }> {
  const data = JSON.parse(jsonText) as Partial<BackupPayload>;
  if (!data || (data.version !== 1 && data.version !== 2) || !Array.isArray(data.documents)) {
    throw new Error('Archivo de respaldo inválido.');
  }
  await db.transaction(
    'rw',
    [
      db.folders,
      db.documents,
      db.pages,
      db.audioClips,
      db.decks,
      db.settings,
      db.blobs,
      db.revisionNotes,
      db.studyPlans,
      db.reminders,
      db.memoryBubbles,
    ],
    async () => {
      if (Array.isArray(data.folders) && data.folders.length) await db.folders.bulkPut(data.folders);
      if (Array.isArray(data.documents) && data.documents.length) await db.documents.bulkPut(data.documents);
      if (Array.isArray(data.pages) && data.pages.length) await db.pages.bulkPut(data.pages);
      if (Array.isArray(data.audioClips) && data.audioClips.length) await db.audioClips.bulkPut(data.audioClips);
      if (Array.isArray(data.decks) && data.decks.length) await db.decks.bulkPut(data.decks);
      if (Array.isArray(data.settings) && data.settings.length) await db.settings.bulkPut(data.settings);
      if (Array.isArray(data.revisionNotes) && data.revisionNotes.length) {
        await db.revisionNotes.bulkPut(data.revisionNotes);
      }
      if (Array.isArray(data.studyPlans) && data.studyPlans.length) {
        await db.studyPlans.bulkPut(data.studyPlans);
      }
      if (Array.isArray(data.reminders) && data.reminders.length) {
        await db.reminders.bulkPut(data.reminders);
      }
      if (Array.isArray(data.memoryBubbles) && data.memoryBubbles.length) {
        await db.memoryBubbles.bulkPut(data.memoryBubbles);
      }
      if (Array.isArray(data.blobs) && data.blobs.length) {
        await db.blobs.bulkPut(
          data.blobs.map((b) => ({
            id: b.id,
            mimeType: b.mimeType,
            data: base64ToArrayBuffer(b.dataBase64),
          }))
        );
      }
    }
  );
  return {
    docs: data.documents.length,
    pages: Array.isArray(data.pages) ? data.pages.length : 0,
  };
}

export async function seedInitialWorkspaceIfEmpty(): Promise<void> {
  const existingDocs = await db.documents.count();
  const existingFolders = await db.folders.count();
  if (existingDocs > 0 || existingFolders > 0) return;

  const now = Date.now();

  const classesFolder: Folder = {
    id: 'folder-classes',
    name: 'Clases y Estudio',
    parentId: null,
    color: '#FBBF24',
    createdAt: now - 360000,
    updatedAt: now - 360000,
    trashedAt: null,
  };

  // Sample Notebook 1: Chemical Bonding (inspired by screenshot)
  const chemDocId = 'doc-chemical-bonding';
  const chemPage1 = createEmptyPage(chemDocId, 0, 'dot-grid', 'white', 768, 1024);
  chemPage1.bookmarked = true;
  chemPage1.textBoxes = [
    {
      id: 'tb-chem-title',
      x: 56,
      y: 44,
      width: 650,
      height: 76,
      text: 'Chemical Bonding',
      fontSize: 42,
      fontFamily: 'Georgia, serif',
      color: '#1E293B',
      bold: true,
      italic: false,
      bgColor: 'transparent',
    },
    {
      id: 'tb-chem-sub',
      x: 58,
      y: 122,
      width: 600,
      height: 36,
      text: 'Apuntes listos para escribir con Apple Pencil · Toca la cinta rosa para repasar',
      fontSize: 15,
      fontFamily: 'system-ui, sans-serif',
      color: '#64748B',
      bold: false,
      italic: true,
      bgColor: 'transparent',
    },
    {
      id: 'tb-chem-ionic',
      x: 60,
      y: 196,
      width: 310,
      height: 170,
      text: 'IONIC BONDING\nTransferencia de electrones entre metal y no metal.\nEjemplo: Na + Cl → Na⁺Cl⁻\nAlta energía reticular y sólidos cristalinos.',
      fontSize: 15.5,
      fontFamily: 'system-ui, sans-serif',
      color: '#0F172A',
      bold: false,
      italic: false,
      bgColor: 'rgba(241, 245, 249, 0.85)',
    },
    {
      id: 'tb-chem-covalent',
      x: 400,
      y: 196,
      width: 310,
      height: 170,
      text: 'COVALENT BONDING (Enlace Covalente)\nCompartición de pares de electrones entre no metales.\nEjemplo: H₂O, CO₂, CH₄\nPolar vs. No Polar según electronegatividad.',
      fontSize: 15.5,
      fontFamily: 'system-ui, sans-serif',
      color: '#0F172A',
      bold: false,
      italic: false,
      bgColor: 'rgba(238, 242, 255, 0.85)',
    },
    {
      id: 'tb-chem-answer',
      x: 60,
      y: 660,
      width: 640,
      height: 62,
      text: 'Fórmula clave (Active Recall): ΔEN > 1.7 → Enlace predominantemente iónico',
      fontSize: 18,
      fontFamily: 'ui-monospace, monospace',
      color: '#0F172A',
      bold: true,
      italic: false,
      bgColor: 'rgba(254, 249, 195, 0.7)',
    },
  ];
  chemPage1.stickyNotes = [
    {
      id: 'sn-chem-1',
      x: 455,
      y: 410,
      width: 245,
      height: 175,
      text: 'Recordatorio para el examen:\n\n1. Regla del octeto\n2. Estructuras de Lewis\n3. Geometría VSEPR\n\nTip: Toca el botón IA ✨ para generar flashcards automáticas.',
      color: 'yellow',
    },
  ];
  chemPage1.shapes = [
    {
      id: 'sh-chem-1',
      kind: 'ellipse',
      x1: 110,
      y1: 420,
      x2: 205,
      y2: 515,
      color: '#7C3AED',
      strokeWidth: 3,
      fillColor: 'rgba(196, 181, 253, 0.35)',
    },
    {
      id: 'sh-chem-2',
      kind: 'ellipse',
      x1: 270,
      y1: 440,
      x2: 345,
      y2: 515,
      color: '#0284C7',
      strokeWidth: 3,
      fillColor: 'rgba(186, 230, 253, 0.4)',
    },
    {
      id: 'sh-chem-3',
      kind: 'line',
      x1: 204,
      y1: 472,
      x2: 270,
      y2: 476,
      color: '#1E293B',
      strokeWidth: 4,
    },
  ];
  chemPage1.stickers = [
    {
      id: 'st-chem-1',
      x: 590,
      y: 36,
      width: 116,
      height: 116,
      stickerId: 'atom',
      color: '#8B5CF6',
    },
  ];
  chemPage1.tapes = [
    {
      id: 'tape-chem-1',
      x: 340,
      y: 668,
      width: 348,
      height: 44,
      color: '#EC4899',
      pattern: 'stripes',
      revealed: false,
    },
  ];

  const chemPage2 = createEmptyPage(chemDocId, 1, 'cornell', 'white', 768, 1024);
  chemPage2.textBoxes = [
    {
      id: 'tb-chem-p2',
      x: 52,
      y: 34,
      width: 600,
      height: 44,
      text: 'Notas Cornell — Fuerzas Intermoleculares',
      fontSize: 22,
      fontFamily: 'system-ui, sans-serif',
      color: '#0F172A',
      bold: true,
      italic: false,
      bgColor: 'transparent',
    },
  ];

  const chemDoc: DocumentItem = {
    id: chemDocId,
    title: 'Chemical Bonding — Apuntes',
    type: 'notebook',
    folderId: classesFolder.id,
    coverId: 'lavender-atom',
    favorite: true,
    createdAt: now - 300000,
    updatedAt: now - 50000,
    trashedAt: null,
    outlines: [
      { id: 'out-chem-1', title: '1. Tipos de enlaces (Iónico y Covalente)', pageId: chemPage1.id, parentId: null },
      { id: 'out-chem-2', title: '2. Notas Cornell — Fuerzas intermoleculares', pageId: chemPage2.id, parentId: null },
    ],
  };

  // Sample Planner 2027 (Five-Year Planner)
  const plannerId = 'doc-planner-2027';
  const pYear = createEmptyPage(plannerId, 0, 'planner-year-2027', 'cream', 768, 1024);
  pYear.bookmarked = true;
  const pMonth = createEmptyPage(plannerId, 1, 'planner-month', 'cream', 768, 1024);
  const pWeek = createEmptyPage(plannerId, 2, 'planner-week', 'cream', 768, 1024);
  const pDay = createEmptyPage(plannerId, 3, 'planner-day', 'cream', 768, 1024);
  const pFive = createEmptyPage(plannerId, 4, 'planner-five-year', 'cream', 768, 1024);

  const plannerDoc: DocumentItem = {
    id: plannerId,
    title: 'Five-Year Planner 2027',
    type: 'planner',
    folderId: null,
    coverId: 'five-year-linen',
    favorite: true,
    createdAt: now - 240000,
    updatedAt: now - 100000,
    trashedAt: null,
    outlines: [
      { id: 'out-pl-1', title: 'Calendario Anual 2027', pageId: pYear.id, parentId: null },
      { id: 'out-pl-2', title: 'Vista Mensual', pageId: pMonth.id, parentId: null },
      { id: 'out-pl-3', title: 'Plan Semanal', pageId: pWeek.id, parentId: null },
      { id: 'out-pl-4', title: 'Plan Diario', pageId: pDay.id, parentId: null },
      { id: 'out-pl-5', title: 'Five-Year 2026–2030', pageId: pFive.id, parentId: null },
    ],
  };

  // Sample Whiteboard
  const wbId = 'doc-whiteboard-demo';
  const wbPage = createEmptyPage(wbId, 0, 'dot-grid', 'white', 2400, 1600);
  wbPage.stickyNotes = [
    { id: 'wb-sn-1', x: 980, y: 660, width: 230, height: 150, text: 'Idea Central\n\nOrganizar clases, proyectos y metas del 2027 en MARIA APP.', color: 'blue' },
    { id: 'wb-sn-2', x: 1320, y: 540, width: 210, height: 135, text: 'Apuntes con Apple Pencil\n• Pluma fuente\n• Resaltador recto\n• Zoom Window', color: 'yellow' },
    { id: 'wb-sn-3', x: 1320, y: 740, width: 210, height: 135, text: 'Estudio activo\n• Cinta Tape\n• Flashcards\n• Resúmenes IA', color: 'green' },
  ];
  wbPage.shapes = [
    { id: 'wb-sh-1', kind: 'arrow', x1: 1215, y1: 710, x2: 1314, y2: 615, color: '#007AFF', strokeWidth: 3 },
    { id: 'wb-sh-2', kind: 'arrow', x1: 1215, y1: 750, x2: 1314, y2: 800, color: '#16A34A', strokeWidth: 3 },
  ];
  const wbDoc: DocumentItem = {
    id: wbId,
    title: 'Mapa Mental — Whiteboard',
    type: 'whiteboard',
    folderId: null,
    coverId: 'academic-teal',
    favorite: false,
    createdAt: now - 180000,
    updatedAt: now - 140000,
    trashedAt: null,
    outlines: [],
    whiteboardViewport: { x: 860, y: 460, zoom: 1 },
  };

  // Sample Text Document
  const tdId = 'doc-textdoc-welcome';
  const tdDoc: DocumentItem = {
    id: tdId,
    title: 'Guía Rápida — MARIA APP',
    type: 'textdoc',
    folderId: null,
    coverId: 'minimal-blue',
    favorite: false,
    createdAt: now - 120000,
    updatedAt: now - 120000,
    trashedAt: null,
    outlines: [],
    textBlocks: [
      { id: 'b-1', type: 'h1', content: 'Bienvenida a MARIA APP' },
      { id: 'b-2', type: 'callout', content: 'Tip para iPad Safari: Toca Compartir → "Agregar a pantalla de inicio" para abrir MARIA APP a pantalla completa sin barras de navegación.' },
      { id: 'b-3', type: 'h2', content: 'Qué incluye tu espacio de trabajo' },
      { id: 'b-4', type: 'bullet', content: 'Cuadernos digitales con motor de tinta Apple Pencil (Pluma fuente, Bolígrafo, Pincel y Resaltador).' },
      { id: 'b-5', type: 'bullet', content: 'Rechazo de palma activado por defecto: tu mano y dedos desplazan/hacen zoom y el lápiz escribe.' },
      { id: 'b-6', type: 'bullet', content: 'Importación y exportación real de PDFs con tus anotaciones incrustadas.' },
      { id: 'b-7', type: 'h2', content: 'Checklist inicial' },
      { id: 'b-8', type: 'todo', content: 'Probar escritura y presión en Chemical Bonding', checked: false },
      { id: 'b-9', type: 'todo', content: 'Tocar la cinta rosa (Tape Tool) para revelar la fórmula', checked: false },
      { id: 'b-10', type: 'todo', content: 'Configurar clave opcional de Gemini u OpenAI en Ajustes → IA', checked: false },
    ],
  };

  // Sample Study Set
  const sampleDeck: FlashcardDeck = {
    id: 'deck-chem-1',
    title: 'Química — Enlaces y Estudio',
    description: 'Mazo inicial de repaso activo (Active Recall)',
    color: '#8B5CF6',
    createdAt: now - 200000,
    updatedAt: now - 200000,
    cards: [
      { id: 'fc-1', frontText: '¿Qué ocurre en un enlace iónico?', backText: 'Un átomo (generalmente metal) transfiere electrones a otro (no metal), formando iones de carga opuesta que se atraen.', mastery: 0, lastReviewedAt: null },
      { id: 'fc-2', frontText: '¿Qué caracteriza a un enlace covalente?', backText: 'Dos átomos no metálicos comparten uno o más pares de electrones para alcanzar estabilidad (regla del octeto).', mastery: 1, lastReviewedAt: null },
      { id: 'fc-3', frontText: '¿Qué indica ΔEN > 1.7?', backText: 'Una diferencia de electronegatividad suficientemente alta para considerar el enlace predominantemente iónico.', mastery: 0, lastReviewedAt: null },
      { id: 'fc-4', frontText: '¿Cómo usar la Cinta (Tape Tool) en tus apuntes?', backText: 'Dibuja tiras opacas sobre fórmulas o respuestas y tócalas durante el repaso para revelarlas y ocultarlas.', mastery: 2, lastReviewedAt: null },
      { id: 'fc-5', frontText: '¿Qué hace la Ventana de Zoom?', backText: 'Amplía un renglón en la parte inferior para escribir cómodo con Apple Pencil y avanza sola hacia la derecha.', mastery: 0, lastReviewedAt: null },
    ],
  };

  await db.transaction('rw', [db.folders, db.documents, db.pages, db.decks, db.settings], async () => {
    await db.settings.put(DEFAULT_APP_SETTINGS);
    await db.folders.put(classesFolder);
    await db.documents.bulkPut([chemDoc, plannerDoc, wbDoc, tdDoc]);
    await db.pages.bulkPut([chemPage1, chemPage2, pYear, pMonth, pWeek, pDay, pFive, wbPage]);
    await db.decks.put(sampleDeck);
  });
}

export async function seedStudySuiteIfEmpty(): Promise<void> {
  const now = Date.now();
  const [existingExams, existingNotes, existingPlans, existingReminders] = await Promise.all([
    db.documents.where('type').equals('exam').count(),
    db.revisionNotes.count(),
    db.studyPlans.count(),
    db.reminders.count(),
  ]);

  if (existingExams === 0) {
    // 1) Pending Exam: IGCSE Mathematics 0580/42
    const exMathId = 'exam-igcse-maths-0580';
    const exMathPage = createEmptyPage(exMathId, 0, 'grid', 'white', 768, 1024);
    exMathPage.textBoxes = [
      {
        id: 'tb-ex-math-h',
        x: 48,
        y: 38,
        width: 672,
        height: 86,
        text: 'Cambridge IGCSE Mathematics (0580/42) — Extended Paper 4\nTiempo oficial: 150 min · Puntuación máxima: 130 marks',
        fontSize: 18,
        fontFamily: 'system-ui, sans-serif',
        color: '#0F172A',
        bold: true,
        italic: false,
        bgColor: 'rgba(224,242,254,0.8)',
      },
      {
        id: 'tb-ex-math-q1',
        x: 48,
        y: 146,
        width: 672,
        height: 150,
        text: 'Q1 (a) Solve the equation 2x² - 7x - 15 = 0 by factorisation. [3 marks]\n\nQ1 (b) A car travels 240 km at an average speed of x km/h. Write down an expression for the time taken in hours. [1 mark]\n\nQ2 Solve the simultaneous equations: 3x + 2y = 12 and 5x - y = 7. [3 marks]',
        fontSize: 15,
        fontFamily: 'system-ui, sans-serif',
        color: '#1E293B',
        bold: false,
        italic: false,
        bgColor: 'transparent',
      },
    ];
    const exMathDoc: DocumentItem = {
      id: exMathId,
      title: 'IGCSE Maths 0580/42 — Mock Extended',
      type: 'exam',
      folderId: null,
      coverId: 'minimal-blue',
      favorite: true,
      createdAt: now - 500000,
      updatedAt: now - 90000,
      trashedAt: null,
      outlines: [],
      examMeta: {
        level: 'IGCSE',
        board: 'Cambridge (CAIE)',
        subject: 'Mathematics',
        paperCode: '0580/42/M/J/24',
        yearSession: 'May/June 2024',
        durationMinutes: 150,
        maxMarks: 130,
        status: 'pending',
        medal: 'none',
        attempts: [],
      },
    };

    // 2) Completed (He sabido hacerlo + Gold Medal): AS Chemistry 9701/22
    const exChemId = 'exam-as-chem-9701';
    const exChemPage = createEmptyPage(exChemId, 0, 'lined-medium', 'white', 768, 1024);
    exChemPage.textBoxes = [
      {
        id: 'tb-ex-chem-h',
        x: 48,
        y: 40,
        width: 672,
        height: 82,
        text: 'Cambridge AS Level Chemistry (9701/22) — Structured Questions\nTiempo oficial: 75 min · 60 marks',
        fontSize: 18,
        fontFamily: 'system-ui, sans-serif',
        color: '#0F172A',
        bold: true,
        italic: false,
        bgColor: 'rgba(220,252,231,0.85)',
      },
      {
        id: 'tb-ex-chem-a',
        x: 48,
        y: 140,
        width: 672,
        height: 120,
        text: 'Q1: Explain why the first ionisation energy of aluminium is lower than magnesium. [2]\nMi respuesta: The outer electron in Al is in a 3p subshell which is higher in energy and more shielded than the 3s electron in Mg, so less energy is required to remove it.',
        fontSize: 14.5,
        fontFamily: 'system-ui, sans-serif',
        color: '#1E293B',
        bold: false,
        italic: false,
        bgColor: 'transparent',
      },
    ];
    const exChemDoc: DocumentItem = {
      id: exChemId,
      title: 'AS Chemistry 9701/22 — Bonding & Energetics',
      type: 'exam',
      folderId: null,
      coverId: 'lavender-atom',
      favorite: true,
      createdAt: now - 86400000 * 3,
      updatedAt: now - 86400000 * 2,
      trashedAt: null,
      outlines: [],
      examMeta: {
        level: 'AS',
        board: 'Cambridge (CAIE)',
        subject: 'Chemistry',
        paperCode: '9701/22/M/J/23',
        yearSession: 'May/June 2023',
        durationMinutes: 75,
        maxMarks: 60,
        status: 'completed',
        mastery: 'mastered',
        medal: 'gold',
        attempts: [
          {
            id: 'att-chem-1',
            mode: 'exam',
            startedAt: now - 86400000 * 2 - 4100000,
            finishedAt: now - 86400000 * 2,
            elapsedSeconds: 4080,
            targetSeconds: 4500,
            medal: 'gold',
            mastery: 'mastered',
            estimatedScore: '54 / 60',
            maxMarks: 60,
            markSchemeFeedbackMarkdown:
              '### Mark Scheme — 9701/22\n- **Q1 [2/2]:** Correctamente indicado **3p subshell** con mayor energía y mayor apantallamiento que **3s**.\n- **Consejo para Full Marks:** En cálculos de entalpía, incluye siempre el signo `+` o `-` y las unidades `kJ mol⁻¹` con **3 cifras significativas**.',
          },
        ],
      },
    };

    // 3) Completed (Regular + Silver Medal): A-Level Physics 9702/42
    const exPhysId = 'exam-alevel-phys-9702';
    const exPhysPage = createEmptyPage(exPhysId, 0, 'grid', 'white', 768, 1024);
    exPhysPage.textBoxes = [
      {
        id: 'tb-ex-phys-h',
        x: 48,
        y: 40,
        width: 672,
        height: 82,
        text: 'Cambridge A-Level Physics (9702/42) — Fields & Quantum\nTiempo oficial: 120 min · 100 marks',
        fontSize: 18,
        fontFamily: 'system-ui, sans-serif',
        color: '#0F172A',
        bold: true,
        italic: false,
        bgColor: 'rgba(254,243,199,0.85)',
      },
    ];
    const exPhysDoc: DocumentItem = {
      id: exPhysId,
      title: 'A-Level Physics 9702/42 — Gravitational Fields',
      type: 'exam',
      folderId: null,
      coverId: 'midnight-ink',
      favorite: false,
      createdAt: now - 86400000 * 5,
      updatedAt: now - 86400000 * 4,
      trashedAt: null,
      outlines: [],
      examMeta: {
        level: 'A-Level',
        board: 'Cambridge (CAIE)',
        subject: 'Physics',
        paperCode: '9702/42/O/N/23',
        yearSession: 'Oct/Nov 2023',
        durationMinutes: 120,
        maxMarks: 100,
        status: 'completed',
        mastery: 'regular',
        medal: 'silver',
        attempts: [
          {
            id: 'att-phys-1',
            mode: 'exam',
            startedAt: now - 86400000 * 4 - 7500000,
            finishedAt: now - 86400000 * 4,
            elapsedSeconds: 7500,
            targetSeconds: 7200,
            medal: 'silver',
            mastery: 'regular',
            estimatedScore: '68 / 100',
            maxMarks: 100,
          },
        ],
      },
    };

    // 4) Completed (No he sabido + Bronze Medal): IGCSE Biology 0610/41
    const exBioId = 'exam-igcse-bio-0610';
    const exBioPage = createEmptyPage(exBioId, 0, 'lined-medium', 'white', 768, 1024);
    exBioPage.textBoxes = [
      {
        id: 'tb-ex-bio-h',
        x: 48,
        y: 40,
        width: 672,
        height: 82,
        text: 'Cambridge IGCSE Biology (0610/41) — Genetics & Enzymes\nTiempo oficial: 75 min · 80 marks',
        fontSize: 18,
        fontFamily: 'system-ui, sans-serif',
        color: '#0F172A',
        bold: true,
        italic: false,
        bgColor: 'rgba(254,226,226,0.85)',
      },
    ];
    const exBioDoc: DocumentItem = {
      id: exBioId,
      title: 'IGCSE Biology 0610/41 — Enzymes & Transport',
      type: 'exam',
      folderId: null,
      coverId: 'botanical-sage',
      favorite: false,
      createdAt: now - 86400000 * 6,
      updatedAt: now - 86400000 * 5,
      trashedAt: null,
      outlines: [],
      examMeta: {
        level: 'IGCSE',
        board: 'Cambridge (CAIE)',
        subject: 'Biology',
        paperCode: '0610/41/M/J/23',
        yearSession: 'May/June 2023',
        durationMinutes: 75,
        maxMarks: 80,
        status: 'completed',
        mastery: 'struggled',
        medal: 'bronze',
        attempts: [
          {
            id: 'att-bio-1',
            mode: 'practice',
            startedAt: now - 86400000 * 5 - 5100000,
            finishedAt: now - 86400000 * 5,
            elapsedSeconds: 5100,
            targetSeconds: 4500,
            medal: 'bronze',
            mastery: 'struggled',
            estimatedScore: '39 / 80',
            maxMarks: 80,
          },
        ],
      },
    };

    await db.transaction('rw', [db.documents, db.pages], async () => {
      await db.documents.bulkPut([exMathDoc, exChemDoc, exPhysDoc, exBioDoc]);
      await db.pages.bulkPut([exMathPage, exChemPage, exPhysPage, exBioPage]);
    });
  }

  if (existingNotes === 0) {
    const sampleNotes: RevisionNote[] = [
      {
        id: 'rev-as-chem-bonding',
        level: 'AS',
        board: 'Cambridge (CAIE)',
        subject: 'Chemistry',
        topic: '3. Chemical Bonding & Structure',
        title: 'Ionic, Covalent & Metallic Bonding (AS 9701)',
        contentMarkdown:
          '### Definiciones clave del Mark Scheme\n- **Ionic bonding:** Electrostatic attraction between **oppositely charged ions** formed by transfer of electrons.\n- **Covalent bonding:** Electrostatic attraction between a **shared pair of electrons** and the **nuclei** of the two bonded atoms.\n- **Metallic bonding:** Electrostatic attraction between **positive metal ions (cations)** and a **sea of delocalised electrons**.\n\n### Fuerzas intermoleculares (de más débil a más fuerte)\n1. **Induced dipole–dipole (London / van der Waals):** Aumentan con el número total de electrones.\n2. **Permanent dipole–dipole:** Entre moléculas polares asimétricas.\n3. **Hydrogen bonding:** Requiere H unido directamente a **N, O o F** y un par solitario en N, O o F.',
        examinerTips: [
          'Usa siempre la palabra exacta "electrostatic attraction" para ganar la marca B1.',
          'Nunca digas que se rompen enlaces covalentes al hervir agua: se rompen enlaces de hidrógeno intermoleculares.',
        ],
        keyFormulas: ['ΔEN > 1.7 → Ionic', 'VSEPR: 4 BP = 109.5°, 3 BP + 1 LP = 107°, 2 BP + 2 LP = 104.5°'],
        confidence: 'mastered',
        createdAt: now - 300000,
        updatedAt: now - 300000,
      },
      {
        id: 'rev-igcse-math-quad',
        level: 'IGCSE',
        board: 'Cambridge (CAIE)',
        subject: 'Mathematics',
        topic: '2. Algebra — Quadratic Equations',
        title: 'Quadratics, Completing the Square & Discriminant (0580)',
        contentMarkdown:
          '### Métodos de resolución\n1. **Factorización:** Busca dos números que multipliquen `a·c` y sumen `b`.\n2. **Fórmula general:** `x = (-b ± √(b² - 4ac)) / (2a)` — muestra siempre la sustitución para asegurar **M1**.\n3. **Completar el cuadrado:** `a(x + p)² + q` te da el vértice directamente en `(-p, q)`.\n\n### Discriminante `Δ = b² - 4ac`\n- **Δ > 0:** Dos raíces reales distintas.\n- **Δ = 0:** Una raíz real repetida (tangente al eje x).\n- **Δ < 0:** Sin raíces reales.',
        examinerTips: [
          'Si el enunciado dice "give your answer correct to 2 decimal places", usa la fórmula cuadrática en lugar de factorizar.',
          'Muestra el valor bajo la raíz cuadrada antes de redondear para no perder marcas de método (M1).',
        ],
        keyFormulas: ['x = (-b ± √(b² - 4ac)) / 2a', 'Δ = b² - 4ac'],
        confidence: 'regular',
        createdAt: now - 250000,
        updatedAt: now - 250000,
      },
      {
        id: 'rev-alevel-phys-grav',
        level: 'A-Level',
        board: 'Cambridge (CAIE)',
        subject: 'Physics',
        topic: '13. Gravitational Fields',
        title: 'Newton’s Law, Field Strength & Geostationary Orbits (9702)',
        contentMarkdown:
          '### Ley de Gravitación Universal\n- **Fuerza:** `F = GMm / r²` (siempre atractiva).\n- **Intensidad de campo:** `g = GM / r²` (fuerza por unidad de masa).\n- **Potencial gravitatorio:** `φ = -GM / r` (trabajo por unidad de masa al traer una masa desde el infinito; siempre negativo).\n\n### Órbitas Geoestacionarias (3 condiciones obligatorias)\n1. Periodo orbital de exactamente **24 horas**.\n2. Órbita situada sobre el **ecuador**.\n3. Gira de **oeste a este** (mismo sentido que la Tierra).',
        examinerTips: [
          'Para definir potencial gravitatorio, menciona obligatoriamente "from infinity" y "per unit mass".',
          'En órbitas circulares, iguala siempre GMm/r² = mv²/r = mω²r.',
        ],
        keyFormulas: ['F = GMm / r²', 'g = GM / r²', 'φ = -GM / r', 'T² = (4π² / GM) r³'],
        confidence: 'struggled',
        createdAt: now - 200000,
        updatedAt: now - 200000,
      },
    ];
    await db.revisionNotes.bulkPut(sampleNotes);
  }

  if (existingPlans === 0) {
    const today = new Date();
    const fmtDate = (offsetDays: number) => {
      const d = new Date(today.getTime() + offsetDays * 86400000);
      return d.toISOString().slice(0, 10);
    };
    const samplePlan: StudyPlan = {
      id: 'plan-igcse-as-spring',
      title: 'Plan Intensivo IGCSE & AS — Convocatoria Principal',
      level: 'AS',
      board: 'Cambridge (CAIE)',
      examDateISO: fmtDate(28),
      dailyMinutes: 90,
      subjects: ['Chemistry', 'Mathematics', 'Biology', 'Physics'],
      sessions: [
        {
          id: 'sps-1',
          dateISO: fmtDate(0),
          timeHHMM: '17:00',
          subject: 'Biology',
          topic: 'Enzymes & Active Transport (Repaso prioritario)',
          activity: 'revision',
          durationMinutes: 45,
          completed: false,
        },
        {
          id: 'sps-2',
          dateISO: fmtDate(0),
          timeHHMM: '18:00',
          subject: 'Mathematics',
          topic: 'IGCSE Maths 0580/42 — Mock Cronometrado',
          activity: 'mock-exam',
          durationMinutes: 60,
          completed: false,
          linkedDocId: 'exam-igcse-maths-0580',
        },
        {
          id: 'sps-3',
          dateISO: fmtDate(1),
          timeHHMM: '17:30',
          subject: 'Physics',
          topic: 'Gravitational Fields — Topic Questions',
          activity: 'topic-questions',
          durationMinutes: 45,
          completed: false,
        },
        {
          id: 'sps-4',
          dateISO: fmtDate(2),
          timeHHMM: '18:00',
          subject: 'Chemistry',
          topic: 'Chemical Bonding — Flashcards Active Recall',
          activity: 'flashcards',
          durationMinutes: 30,
          completed: true,
        },
      ],
      createdAt: now - 150000,
      updatedAt: now - 150000,
    };
    await db.studyPlans.put(samplePlan);
  }

  if (existingReminders === 0) {
    const inTwoHours = now + 2 * 3600 * 1000;
    const tomorrow = now + 24 * 3600 * 1000;
    const inThreeDays = now + 3 * 24 * 3600 * 1000;
    const sampleReminders: ReminderItem[] = [
      {
        id: 'rem-mock-math',
        title: 'Hacer mock cronometrado IGCSE Maths 0580/42',
        notes: 'Usar temporizador oficial de 150 min y revisar Mark Scheme al terminar.',
        dueAt: inTwoHours,
        recurrence: 'none',
        priority: 'high',
        category: 'mock-exam',
        completed: false,
        linkedDocId: 'exam-igcse-maths-0580',
        subject: 'Mathematics',
        createdAt: now - 120000,
      },
      {
        id: 'rem-bio-weak',
        title: 'Repasar fallos de IGCSE Biology 0610/41 (Enzymes)',
        notes: 'Marcado como "No he sabido" — revisar apuntes Save My Exams antes de repetir.',
        dueAt: tomorrow,
        recurrence: 'weekly',
        priority: 'high',
        category: 'revision',
        completed: false,
        linkedDocId: 'exam-igcse-bio-0610',
        subject: 'Biology',
        createdAt: now - 110000,
      },
      {
        id: 'rem-phys-deadline',
        title: 'Entrega de práctica de Gravitational Fields (9702)',
        dueAt: inThreeDays,
        recurrence: 'none',
        priority: 'medium',
        category: 'deadline',
        completed: false,
        subject: 'Physics',
        createdAt: now - 100000,
      },
      {
        id: 'rem-chem-done',
        title: 'Completar AS Chemistry 9701/22 y verificar Mark Scheme',
        dueAt: now - 86400000,
        recurrence: 'none',
        priority: 'medium',
        category: 'mock-exam',
        completed: true,
        completedAt: now - 82000000,
        linkedDocId: 'exam-as-chem-9701',
        subject: 'Chemistry',
        createdAt: now - 200000,
      },
    ];
    const sampleBubbles: MemoryBubble[] = [
      {
        id: 'bub-1',
        content: 'Regla de oro CAIE: en cálculos de Química y Física redondear el resultado final a 3 cifras significativas salvo que el enunciado indique otra cosa.',
        tags: ['CAIE', 'Exam Tip', 'Sig Figs'],
        color: 'yellow',
        createdAt: now - 90000,
      },
      {
        id: 'bub-2',
        content: 'Command words clave: "State" = respuesta corta sin explicar · "Explain" = causa + consecuencia científica · "Deduce" = usar los datos dados.',
        tags: ['IGCSE', 'A-Level', 'Mark Scheme'],
        color: 'blue',
        createdAt: now - 80000,
      },
    ];
    await db.transaction('rw', [db.reminders, db.memoryBubbles], async () => {
      await db.reminders.bulkPut(sampleReminders);
      await db.memoryBubbles.bulkPut(sampleBubbles);
    });
  }

  const [existingQuizzes, existingKnows] = await Promise.all([
    db.quizzes.count(),
    db.knows.count(),
  ]);

  if (existingQuizzes === 0) {
    const sampleQuizzes: QuizSet[] = [
      {
        id: 'quiz-chem-bonding',
        title: 'Chemical Bonding & Ionisation Energy (Quick Quiz)',
        subject: 'Chemistry',
        level: 'AS',
        board: 'Pearson Edexcel',
        createdAt: now - 70000,
        questions: [
          {
            id: 'qq-1',
            question: 'Which statement accurately defines ionic bonding according to official mark schemes?',
            options: [
              'Sharing of a pair of electrons between two non-metals',
              'Electrostatic attraction between oppositely charged ions',
              'Attraction between positive metal ions and delocalised electrons',
              'Weak London forces between temporary dipoles',
            ],
            correctIndex: 1,
            explanation: 'Ionic bonding is always defined as the **electrostatic attraction between oppositely charged ions** (B1 mark).',
          },
          {
            id: 'qq-2',
            question: 'Why is the first ionisation energy of Aluminium lower than Magnesium?',
            options: [
              'Aluminium has fewer protons than Magnesium',
              'Aluminium’s outer electron is in a 3p subshell which is higher in energy and more shielded than 3s',
              'Magnesium has a smaller nuclear charge',
              'Aluminium forms metallic bonds',
            ],
            correctIndex: 1,
            explanation: 'The outer electron in Al is in **3p** (higher energy + more shielded by 3s electrons), so less energy is required to remove it.',
          },
          {
            id: 'qq-3',
            question: 'Which molecules can form hydrogen bonds with each other?',
            options: ['CH₄ and CO₂', 'HCl and H₂S', 'H₂O, NH₃ and HF', 'Cl₂ and Br₂'],
            correctIndex: 2,
            explanation: 'Hydrogen bonding requires H covalently bonded directly to **N, O, or F** and a lone pair on N, O, or F.',
          },
        ],
      },
      {
        id: 'quiz-math-quad',
        title: 'Quadratics & Differentiation (IGCSE / A-Level Quiz)',
        subject: 'Mathematics',
        level: 'A-Level',
        board: 'Pearson Edexcel',
        createdAt: now - 60000,
        questions: [
          {
            id: 'qq-m1',
            question: 'If the discriminant b² - 4ac < 0 for a quadratic equation, how many real roots does it have?',
            options: ['Two distinct real roots', 'One repeated real root', 'No real roots', 'Infinitely many roots'],
            correctIndex: 2,
            explanation: 'When **Δ = b² - 4ac < 0**, the parabola does not cross the x-axis, so there are **no real roots**.',
          },
          {
            id: 'qq-m2',
            question: 'What is the derivative dy/dx of y = 4x³ - 6x + 5?',
            options: ['12x² - 6', '12x² - 6x', '4x² - 6', '12x³ - 6'],
            correctIndex: 0,
            explanation: 'Applying the power rule `d/dx(axⁿ) = anxⁿ⁻¹` gives **12x² - 6** (the constant 5 differentiates to 0).',
          },
        ],
      },
    ];
    await db.quizzes.bulkPut(sampleQuizzes);
  }

  if (existingKnows === 0) {
    const sampleKnows: KnowCard[] = [
      {
        id: 'know-top-1',
        title: 'Cheat Sheet: Todas las fórmulas de SUVAT y Fuerzas (A* Note)',
        author: 'Knower · Top Student',
        subject: 'Physics',
        level: 'A-Level',
        tags: ['Top Note', 'SUVAT', 'Edexcel', 'CAIE'],
        contentMarkdown:
          '### Fórmulas imprescindibles (SUVAT)\n- `v = u + at`\n- `s = ut + ½at²`\n- `v² = u² + 2as`\n- `s = ½(u + v)t`\n\n### Truco de examen\n1. Haz siempre una tabla `S, U, V, A, T` y marca con `?` la incógnita.\n2. Si cae libremente hacia abajo, `a = +9.81 m s⁻²` (o `-9.81` si eliges arriba como positivo).',
        likes: 248,
        saved: true,
        isTopNote: true,
        createdAt: now - 50000,
      },
      {
        id: 'know-top-2',
        title: 'Resumen visual: Enzimas y Desnaturalización (IGCSE / AS)',
        author: 'Knower · Bio A*',
        subject: 'Biology',
        level: 'IGCSE',
        tags: ['Top Note', 'Enzymes', 'Mark Scheme'],
        contentMarkdown:
          '### Palabras clave obligatorias\n- **Biological catalyst** → baja la energía de activación.\n- **Active site complementary to substrate** → forma **enzyme-substrate complexes (ES)**.\n- **Denatured** (¡NUNCA digas "muere"!) → se rompen enlaces de hidrógeno de la estructura terciaria y el sitio activo cambia de forma.',
        likes: 184,
        saved: false,
        isTopNote: true,
        createdAt: now - 40000,
      },
    ];
    await db.knows.bulkPut(sampleKnows);
  }
}
