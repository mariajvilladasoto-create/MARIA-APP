export type DocumentType = 'notebook' | 'pdf' | 'whiteboard' | 'textdoc' | 'planner' | 'exam';

export type PaperTemplateId =
  | 'blank'
  | 'lined-narrow'
  | 'lined-medium'
  | 'lined-wide'
  | 'grid'
  | 'dot-grid'
  | 'cornell'
  | 'todo'
  | 'music'
  | 'dark-grid'
  | 'planner-year-2027'
  | 'planner-month'
  | 'planner-week'
  | 'planner-day'
  | 'planner-five-year';

export type PaperColor = 'white' | 'cream' | 'dark';

export type CoverStyleId =
  | 'minimal-blue'
  | 'lavender-atom'
  | 'botanical-sage'
  | 'sunset-coral'
  | 'midnight-ink'
  | 'kraft-classic'
  | 'marble-gold'
  | 'five-year-linen'
  | 'academic-teal'
  | 'custom';

export type PenStyle = 'fountain' | 'ball' | 'brush';

export type EditorTool =
  | 'pen'
  | 'eraser'
  | 'highlighter'
  | 'shape'
  | 'lasso'
  | 'tape'
  | 'sticker'
  | 'image'
  | 'text'
  | 'sticky'
  | 'laser'
  | 'hand';

export type EraserMode = 'precision' | 'stroke';

export type ShapeKind = 'line' | 'arrow' | 'rect' | 'ellipse' | 'triangle';

export type StickyColor = 'yellow' | 'pink' | 'blue' | 'green' | 'purple';

export type Language = 'es' | 'en' | 'fr' | 'de' | 'pt' | 'it' | 'zh' | 'ar' | 'ja';

export type ExamLevel = 'IGCSE' | 'AS' | 'A-Level';

export type ExamBoard =
  | 'Pearson Edexcel'
  | 'Cambridge (CAIE)'
  | 'AQA'
  | 'OCR'
  | 'OxfordAQA'
  | 'WJEC / Eduqas'
  | 'IB'
  | 'Other';

export interface StudentProfile {
  onboardingCompleted: boolean;
  level: ExamLevel;
  board: ExamBoard;
  subjects: string[];
  studentName?: string;
}

export type TopicDifficulty = 'easy' | 'medium' | 'hard';

export interface TopicQuestion {
  id: string;
  level: ExamLevel;
  board: ExamBoard;
  subject: string;
  unit: string;
  topic: string;
  difficulty: TopicDifficulty;
  marks: number;
  questionMarkdown: string;
  markSchemeMarkdown: string;
  modelAnswerMarkdown: string;
}

export type ExamCompletionStatus = 'pending' | 'completed';

export type ExamMasteryRating = 'mastered' | 'regular' | 'struggled';

export type ExamMedalTier = 'gold' | 'silver' | 'bronze' | 'none';

export interface AISource {
  title: string;
  url: string;
}

export interface ExamAttempt {
  id: string;
  mode: 'exam' | 'practice';
  startedAt: number;
  finishedAt: number;
  elapsedSeconds: number;
  targetSeconds: number;
  medal: ExamMedalTier;
  mastery: ExamMasteryRating;
  estimatedScore?: string;
  maxMarks?: number;
  markSchemeFeedbackMarkdown?: string;
  sources?: AISource[];
}

export interface ExamMetadata {
  level: ExamLevel;
  board: ExamBoard;
  subject: string;
  paperCode?: string;
  yearSession?: string;
  durationMinutes: number;
  maxMarks?: number;
  status: ExamCompletionStatus;
  mastery?: ExamMasteryRating;
  medal: ExamMedalTier;
  markSchemeBlobId?: string;
  markSchemeFileName?: string;
  attempts: ExamAttempt[];
}

export interface RevisionNote {
  id: string;
  level: ExamLevel;
  board: ExamBoard;
  subject: string;
  topic: string;
  title: string;
  contentMarkdown: string;
  examinerTips: string[];
  keyFormulas?: string[];
  confidence: ExamMasteryRating;
  createdAt: number;
  updatedAt: number;
}

export interface StudyPlanSession {
  id: string;
  dateISO: string; // YYYY-MM-DD
  timeHHMM: string; // HH:MM
  subject: string;
  topic: string;
  activity: 'revision' | 'topic-questions' | 'mock-exam' | 'flashcards';
  durationMinutes: number;
  completed: boolean;
  linkedDocId?: string;
  syncedReminderId?: string;
}

export interface StudyPlan {
  id: string;
  title: string;
  level: ExamLevel;
  board: ExamBoard;
  examDateISO: string; // YYYY-MM-DD
  dailyMinutes: number;
  subjects: string[];
  sessions: StudyPlanSession[];
  createdAt: number;
  updatedAt: number;
}

export type ReminderRecurrence = 'none' | 'daily' | 'weekly';
export type ReminderPriority = 'high' | 'medium' | 'low';
export type ReminderCategory = 'task' | 'mock-exam' | 'revision' | 'deadline';

export interface ReminderItem {
  id: string;
  title: string;
  notes?: string;
  dueAt: number; // epoch ms
  recurrence: ReminderRecurrence;
  priority: ReminderPriority;
  category: ReminderCategory;
  completed: boolean;
  completedAt?: number | null;
  notifiedAt?: number | null;
  linkedDocId?: string;
  linkedPlanId?: string;
  subject?: string;
  createdAt: number;
}

export interface MemoryBubble {
  id: string;
  content: string;
  tags: string[];
  color: StickyColor;
  createdAt: number;
}

export type ThemeMode = 'system' | 'light' | 'dark';

export type AIProvider = 'gemini' | 'openai';

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
  tiltX?: number;
  tiltY?: number;
  t: number;
}

export interface Stroke {
  id: string;
  tool: PenStyle | 'highlighter';
  color: string;
  width: number;
  opacity: number;
  straightLine?: boolean;
  points: StrokePoint[];
}

export interface ShapeItem {
  id: string;
  kind: ShapeKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  strokeWidth: number;
  fillColor?: string;
}

export interface TextBoxItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  fontFamily: string;
  color: string;
  bold: boolean;
  italic: boolean;
  bgColor: string;
}

export interface StickyNoteItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  color: StickyColor;
}

export interface ImageItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  rotation?: number;
}

export interface StickerItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  stickerId: string;
  color: string;
  label?: string;
}

export interface TapeItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  pattern: 'dots' | 'stripes' | 'solid';
  revealed: boolean;
}

export interface OutlineItem {
  id: string;
  title: string;
  pageId: string;
  parentId: string | null;
  collapsed?: boolean;
}

export type TextDocBlockType =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'p'
  | 'bullet'
  | 'numbered'
  | 'todo'
  | 'callout'
  | 'code'
  | 'divider';

export interface TextDocBlock {
  id: string;
  type: TextDocBlockType;
  content: string;
  checked?: boolean;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  color: string;
  createdAt: number;
  updatedAt: number;
  trashedAt: number | null;
}

export interface DocumentItem {
  id: string;
  title: string;
  type: DocumentType;
  folderId: string | null;
  coverId: CoverStyleId;
  customCoverDataUrl?: string;
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
  trashedAt: number | null;
  pdfBlobId?: string;
  outlines: OutlineItem[];
  textBlocks?: TextDocBlock[];
  whiteboardViewport?: { x: number; y: number; zoom: number };
  examMeta?: ExamMetadata;
}

export interface PageData {
  id: string;
  documentId: string;
  order: number;
  width: number;
  height: number;
  rotation: number;
  templateId: PaperTemplateId;
  paperColor: PaperColor;
  pdfPageIndex?: number;
  pdfText?: string;
  bookmarked: boolean;
  strokes: Stroke[];
  shapes: ShapeItem[];
  textBoxes: TextBoxItem[];
  stickyNotes: StickyNoteItem[];
  images: ImageItem[];
  stickers: StickerItem[];
  tapes: TapeItem[];
  updatedAt: number;
}

export interface BlobRecord {
  id: string;
  mimeType: string;
  data: ArrayBuffer;
}

export interface AudioClip {
  id: string;
  documentId: string;
  pageId: string;
  title: string;
  blobId: string;
  mimeType: string;
  durationSec: number;
  createdAt: number;
  transcript?: string;
  summary?: string;
  outline?: string;
  keyIdeas?: string[];
  studyPackMarkdown?: string;
}

export interface Flashcard {
  id: string;
  frontText: string;
  backText: string;
  frontDrawing?: Stroke[];
  backDrawing?: Stroke[];
  mastery: number; // 0..3
  lastReviewedAt: number | null;
}

export interface FlashcardDeck {
  id: string;
  title: string;
  description: string;
  color: string;
  cards: Flashcard[];
  createdAt: number;
  updatedAt: number;
}

export interface AISettings {
  provider: AIProvider;
  geminiApiKey: string;
  geminiModel: string;
  openaiApiKey: string;
  openaiModel: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizSet {
  id: string;
  title: string;
  subject: string;
  level: ExamLevel;
  board: ExamBoard;
  questions: QuizQuestion[];
  bestScorePct?: number;
  createdAt: number;
}

export interface KnowCard {
  id: string;
  title: string;
  author: string;
  subject: string;
  level: ExamLevel;
  tags: string[];
  contentMarkdown: string;
  likes: number;
  saved: boolean;
  isTopNote?: boolean;
  createdAt: number;
}

export interface StudyGamification {
  xp: number;
  streakDays: number;
  lastStudyDateISO?: string;
  quizzesCompleted: number;
}

export interface TopicPerformanceRecord {
  id: string; // `${subject}::${topic}`
  subject: string;
  topic: string;
  earnedMarks: number;
  totalMarks: number;
  attempts: number;
  lastPracticedAt: number;
}

export interface AppSettings {
  id: 'app-settings';
  language: Language;
  customAiLanguage?: string;
  theme: ThemeMode;
  applePencilOnly: boolean;
  pressureSensitivity: number; // 0.5..1.8
  autoAdvanceZoom: boolean;
  quickColors: [string, string, string];
  quickWidths: [number, number, number];
  studentProfile?: StudentProfile;
  gamification?: StudyGamification;
  topicPerformance?: TopicPerformanceRecord[];
}

export interface SelectionState {
  strokeIds: string[];
  shapeIds: string[];
  textBoxIds: string[];
  stickyIds: string[];
  imageIds: string[];
  stickerIds: string[];
  tapeIds: string[];
  polygon: Array<{ x: number; y: number }>;
  bounds: { x: number; y: number; width: number; height: number };
}
