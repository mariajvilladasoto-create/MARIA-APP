import { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Brain,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Folder as FolderIcon,
  GraduationCap,
  Grid,
  HardDrive,
  Layers,
  List,
  Menu,
  MoreVertical,
  PenTool,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AISettings,
  DocumentItem,
  ExamMasteryRating,
  Flashcard,
  FlashcardDeck,
  Folder,
  KnowCard,
  Language,
  MemoryBubble,
  QuizSet,
  ReminderItem,
  RevisionNote,
  StudentProfile,
  StudyGamification,
  StudyPlan,
  TopicPerformanceRecord,
} from '../../types/models';
import { t } from '../../i18n/translations';
import { NotebookCover } from '../../templates/covers';
import { safeHidePopover, safeTogglePopover } from '../../utils/popoverFallback';
import { ExamHubView } from './ExamHubView';
import { SaveMyExamsView } from '../Revision/SaveMyExamsView';
import { MemoraeView } from '../Memorae/MemoraeView';
import { KnowunityView } from '../Knowunity/KnowunityView';
import type { DirectOfficialSession, OfficialPaperSpec } from '../../data/pmtCatalog';

export type LibrarySection =
  | 'documents'
  | 'favorites'
  | 'exams'
  | 'revision'
  | 'knowunity'
  | 'memorae'
  | 'studysets'
  | 'trash';

interface LibraryViewProps {
  lang: Language;
  customAiLanguage?: string;
  studentProfile: StudentProfile;
  topicPerformance: TopicPerformanceRecord[];
  gamification: StudyGamification;
  aiSettings: AISettings;
  onEditProfile: () => void;
  folders: Folder[];
  documents: DocumentItem[];
  decks: FlashcardDeck[];
  revisionNotes: RevisionNote[];
  studyPlans: StudyPlan[];
  reminders: ReminderItem[];
  bubbles: MemoryBubble[];
  quizzes: QuizSet[];
  knows: KnowCard[];
  pageCounts: Record<string, number>;
  applePencilOnly: boolean;
  activeSection: LibrarySection;
  onChangeSection: (section: LibrarySection) => void;
  onOpenDocument: (docId: string) => void;
  onNewClick: (
    kind?: 'notebook' | 'exam' | 'planner' | 'pdf' | 'whiteboard' | 'textdoc' | 'folder' | 'studyset',
    prefillExam?: OfficialPaperSpec
  ) => void;
  onToggleFavorite: (doc: DocumentItem) => void;
  onRenameDocument: (doc: DocumentItem) => void;
  onDuplicateDocument: (doc: DocumentItem) => void;
  onTrashDocument: (doc: DocumentItem) => void;
  onRestoreDocument: (doc: DocumentItem) => void;
  onDeleteDocumentForever: (doc: DocumentItem) => void;
  onExportDocumentPdf: (doc: DocumentItem) => void;
  onTrashFolder: (folder: Folder) => void;
  onRestoreFolder: (folder: Folder) => void;
  onDeleteFolderForever: (folder: Folder) => void;
  onEmptyTrash: () => void;
  onOpenSettings: () => void;
  onExportBackup: () => void;
  onOpenStudyDeck: (deckId: string) => void;
  onDeleteDeck: (deckId: string) => void;
  onTogglePalmRejection: () => void;
  onUpdateExamMastery: (doc: DocumentItem, status: 'pending' | 'completed', mastery?: ExamMasteryRating) => void;
  onSaveRevisionNote: (note: RevisionNote) => Promise<void>;
  onSaveStudyPlan: (plan: StudyPlan) => Promise<void>;
  onDeleteStudyPlan: (id: string) => Promise<void>;
  onSyncPlanToMemorae: (plan: StudyPlan) => Promise<number>;
  onCreateDeckFromNote: (note: RevisionNote) => Promise<void>;
  onSaveReminder: (item: ReminderItem) => Promise<void>;
  onDeleteReminder: (id: string) => Promise<void>;
  onSaveBubble: (bubble: MemoryBubble) => Promise<void>;
  onDeleteBubble: (id: string) => Promise<void>;
  onSaveQuiz: (quiz: QuizSet) => Promise<void>;
  onSaveKnow: (know: KnowCard) => Promise<void>;
  onCreateDeckFromAI: (title: string, cards: Array<Pick<Flashcard, 'frontText' | 'backText'>>) => Promise<void>;
  onAwardXp: (xp: number, quizDone?: boolean) => Promise<void>;
  onOpenDirectOfficialExam: (paper: OfficialPaperSpec, session: DirectOfficialSession) => Promise<void>;
  onRecordTopicPerformance: (subject: string, topic: string, earnedMarks: number, totalMarks: number) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function LibraryView({
  lang,
  customAiLanguage,
  studentProfile,
  topicPerformance,
  gamification,
  aiSettings,
  onEditProfile,
  folders,
  documents,
  decks,
  revisionNotes,
  studyPlans,
  reminders,
  bubbles,
  quizzes,
  knows,
  pageCounts,
  applePencilOnly,
  activeSection,
  onChangeSection,
  onOpenDocument,
  onNewClick,
  onToggleFavorite,
  onRenameDocument,
  onDuplicateDocument,
  onTrashDocument,
  onRestoreDocument,
  onDeleteDocumentForever,
  onExportDocumentPdf,
  onTrashFolder,
  onRestoreFolder,
  onDeleteFolderForever,
  onEmptyTrash,
  onOpenSettings,
  onExportBackup,
  onOpenStudyDeck,
  onDeleteDeck,
  onTogglePalmRejection,
  onUpdateExamMastery,
  onSaveRevisionNote,
  onSaveStudyPlan,
  onDeleteStudyPlan,
  onSyncPlanToMemorae,
  onCreateDeckFromNote,
  onSaveReminder,
  onDeleteReminder,
  onSaveBubble,
  onDeleteBubble,
  onSaveQuiz,
  onSaveKnow,
  onCreateDeckFromAI,
  onAwardXp,
  onOpenDirectOfficialExam,
  onRecordTopicPerformance,
  onNotify,
}: LibraryViewProps) {
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'date' | 'name'>('date');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const breadcrumbs = useMemo(() => {
    const chain: Folder[] = [];
    let cur = folders.find((f) => f.id === currentFolderId && !f.trashedAt);
    while (cur) {
      chain.unshift(cur);
      const pid = cur.parentId;
      cur = folders.find((f) => f.id === pid && !f.trashedAt);
    }
    return chain;
  }, [folders, currentFolderId]);

  const visibleFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (activeSection === 'trash') {
      return folders.filter((f) => f.trashedAt !== null);
    }
    if (activeSection !== 'documents') return [];
    const list = folders.filter(
      (f) => f.trashedAt === null && (q ? f.name.toLowerCase().includes(q) : f.parentId === currentFolderId)
    );
    return list.sort((a, b) => (sortBy === 'name' ? a.name.localeCompare(b.name) : b.updatedAt - a.updatedAt));
  }, [folders, activeSection, currentFolderId, search, sortBy]);

  const visibleDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list: DocumentItem[];
    if (activeSection === 'trash') {
      list = documents.filter((d) => d.trashedAt !== null);
    } else if (activeSection === 'favorites') {
      list = documents.filter((d) => d.trashedAt === null && d.favorite);
    } else if (activeSection === 'documents') {
      list = documents.filter(
        (d) =>
          d.trashedAt === null &&
          (q ? d.title.toLowerCase().includes(q) : d.folderId === currentFolderId)
      );
    } else {
      list = [];
    }
    if (q && activeSection !== 'documents') {
      list = list.filter((d) => d.title.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) =>
      sortBy === 'name' ? a.title.localeCompare(b.title) : b.updatedAt - a.updatedAt
    );
  }, [documents, activeSection, currentFolderId, search, sortBy]);

  const sectionHeading =
    activeSection === 'favorites'
      ? t(lang, 'favorites')
      : activeSection === 'exams'
        ? t(lang, 'exams')
        : activeSection === 'revision'
          ? t(lang, 'revisionHub')
          : activeSection === 'knowunity'
            ? t(lang, 'knowunityHub')
            : activeSection === 'memorae'
            ? t(lang, 'memoraeHub')
            : activeSection === 'studysets'
              ? t(lang, 'studySets')
              : activeSection === 'trash'
                ? t(lang, 'trash')
                : breadcrumbs.length > 0
                  ? breadcrumbs[breadcrumbs.length - 1].name
                  : t(lang, 'documents');

  const pendingRemindersCount = reminders.filter((r) => !r.completed).length;

  const formatDate = (ms: number) =>
    new Date(ms).toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-US', {
      month: 'short',
      day: 'numeric',
    });

  return (
    <div className="library-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`library-sidebar${sidebarOpen ? ' open' : ''}`} aria-label="Navegación principal">
        <div className="brand-header">
          <img src="./icons/icon-192.png" alt="MARIA APP" className="brand-logo" />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="brand-name">{t(lang, 'appTitle')}</div>
            <div className="brand-sub">{t(lang, 'appSubtitle')}</div>
          </div>
          <button
            type="button"
            className="tool-btn mobile-menu-btn"
            aria-label={t(lang, 'close')}
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <button
          type="button"
          className="pencil-badge"
          onClick={() => {
            onEditProfile();
            setSidebarOpen(false);
          }}
          title="Cambiar nivel (IGCSE / AS / A-Level), junta examinadora (Edexcel / CAIE / AQA / OCR) y asignaturas"
          style={{
            width: '100%',
            justifyContent: 'flex-start',
            minHeight: 36,
            marginBottom: 6,
            padding: '0 10px',
            background: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
          }}
        >
          <GraduationCap size={15} aria-hidden="true" />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {studentProfile.level} · {studentProfile.board}
          </span>
        </button>

        <button
          type="button"
          className="sidebar-nav-btn"
          aria-pressed={activeSection === 'documents'}
          onClick={() => {
            onChangeSection('documents');
            setCurrentFolderId(null);
            setSidebarOpen(false);
          }}
        >
          <FileText size={18} aria-hidden="true" />
          <span>{t(lang, 'documents')}</span>
        </button>

        <button
          type="button"
          className="sidebar-nav-btn"
          aria-pressed={activeSection === 'favorites'}
          onClick={() => {
            onChangeSection('favorites');
            setSidebarOpen(false);
          }}
        >
          <Star size={18} aria-hidden="true" />
          <span>{t(lang, 'favorites')}</span>
        </button>

        <button
          type="button"
          className="sidebar-nav-btn"
          aria-pressed={activeSection === 'exams'}
          onClick={() => {
            onChangeSection('exams');
            setSidebarOpen(false);
          }}
        >
          <Award size={18} aria-hidden="true" />
          <span>{t(lang, 'exams')}</span>
        </button>

        <button
          type="button"
          className="sidebar-nav-btn"
          aria-pressed={activeSection === 'revision'}
          onClick={() => {
            onChangeSection('revision');
            setSidebarOpen(false);
          }}
        >
          <BookOpen size={18} aria-hidden="true" />
          <span>{t(lang, 'revisionHub')}</span>
        </button>

        <button
          type="button"
          className="sidebar-nav-btn"
          aria-pressed={activeSection === 'knowunity'}
          onClick={() => {
            onChangeSection('knowunity');
            setSidebarOpen(false);
          }}
        >
          <Brain size={18} aria-hidden="true" />
          <span style={{ flex: 1 }}>{t(lang, 'knowunityHub')}</span>
          <span className="badge-pill" style={{ background: 'rgba(124, 58, 237, 0.16)', color: '#7C3AED', fontSize: 10, padding: '1px 6px' }}>
            PRO
          </span>
        </button>

        <button
          type="button"
          className="sidebar-nav-btn"
          aria-pressed={activeSection === 'memorae'}
          onClick={() => {
            onChangeSection('memorae');
            setSidebarOpen(false);
          }}
        >
          <Bell size={18} aria-hidden="true" />
          <span style={{ flex: 1 }}>{t(lang, 'memoraeHub')}</span>
          {pendingRemindersCount > 0 && (
            <span className="badge-pill" style={{ padding: '1px 7px', fontSize: 11 }}>
              {pendingRemindersCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className="sidebar-nav-btn"
          aria-pressed={activeSection === 'studysets'}
          onClick={() => {
            onChangeSection('studysets');
            setSidebarOpen(false);
          }}
        >
          <Layers size={18} aria-hidden="true" />
          <span>{t(lang, 'studySets')}</span>
        </button>

        <button
          type="button"
          className="sidebar-nav-btn"
          onClick={() => {
            onExportBackup();
            setSidebarOpen(false);
          }}
        >
          <HardDrive size={18} aria-hidden="true" />
          <span>{t(lang, 'backup')}</span>
        </button>

        <button
          type="button"
          className="sidebar-nav-btn"
          aria-pressed={activeSection === 'trash'}
          onClick={() => {
            onChangeSection('trash');
            setSidebarOpen(false);
          }}
        >
          <Trash2 size={18} aria-hidden="true" />
          <span>{t(lang, 'trash')}</span>
        </button>

        <div style={{ flex: 1 }} />

        <button
          type="button"
          className="pencil-badge"
          aria-pressed={applePencilOnly}
          onClick={onTogglePalmRejection}
          title={t(lang, 'palmTooltip')}
          style={{ width: '100%', justifyContent: 'center', minHeight: 36 }}
        >
          <PenTool size={14} aria-hidden="true" />
          <span>{applePencilOnly ? t(lang, 'palmOn') : t(lang, 'palmOff')}</span>
        </button>

        <button
          type="button"
          className="sidebar-nav-btn"
          onClick={() => {
            onOpenSettings();
            setSidebarOpen(false);
          }}
        >
          <Settings size={18} aria-hidden="true" />
          <span>{t(lang, 'settings')}</span>
        </button>
      </aside>

      <main className="library-main">
        <header className="library-topbar">
          <div className="library-title-row">
            <button
              type="button"
              className="tool-btn mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Menú"
            >
              <Menu size={20} />
            </button>
            <h1>{sectionHeading}</h1>
          </div>

          <div className="search-input-wrap">
            <Search size={15} aria-hidden="true" />
            <input
              id="library-search-input"
              name="librarySearch"
              type="search"
              className="search-input"
              placeholder={t(lang, 'searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {activeSection !== 'trash' &&
            activeSection !== 'studysets' &&
            activeSection !== 'exams' &&
            activeSection !== 'revision' &&
            activeSection !== 'knowunity' &&
            activeSection !== 'memorae' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <select
                id="library-sort-select"
                name="librarySort"
                className="field-select"
                aria-label="Ordenar"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'date' | 'name')}
                style={{ minHeight: 36, padding: '0 10px', borderRadius: 999, fontSize: 13 }}
              >
                <option value="date">{t(lang, 'sortByDate')}</option>
                <option value="name">{t(lang, 'sortByName')}</option>
              </select>
              <button
                type="button"
                className="tool-btn"
                aria-pressed={viewMode === 'grid'}
                onClick={() => setViewMode('grid')}
                aria-label={t(lang, 'gridView')}
                title={t(lang, 'gridView')}
              >
                <Grid size={17} />
              </button>
              <button
                type="button"
                className="tool-btn"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                aria-label={t(lang, 'listView')}
                title={t(lang, 'listView')}
              >
                <List size={17} />
              </button>
            </div>
          )}

          {activeSection === 'trash' ? (
            <button
              type="button"
              className="btn-danger"
              onClick={onEmptyTrash}
              disabled={visibleDocs.length === 0 && visibleFolders.length === 0}
            >
              <Trash2 size={15} />
              <span>{t(lang, 'emptyTrashBtn')}</span>
            </button>
          ) : activeSection === 'studysets' ? (
            <button type="button" className="btn-primary" onClick={() => onNewClick('studyset')}>
              <Plus size={16} />
              <span>{t(lang, 'ssNewDeck')}</span>
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => onNewClick('pdf')}>
                <span>{t(lang, 'importPdf')}</span>
              </button>
              <button type="button" className="btn-primary" onClick={() => onNewClick('notebook')}>
                <Plus size={16} />
                <span>{t(lang, 'newBtn')}</span>
              </button>
            </div>
          )}
        </header>

        {activeSection === 'documents' && breadcrumbs.length > 0 && (
          <nav className="breadcrumbs" aria-label="Ruta de carpetas">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setCurrentFolderId(null)}
            >
              {t(lang, 'documents')}
            </button>
            {breadcrumbs.map((bc) => (
              <span key={bc.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <ChevronRight size={14} aria-hidden="true" />
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setCurrentFolderId(bc.id)}
                >
                  {bc.name}
                </button>
              </span>
            ))}
          </nav>
        )}

        <div className="library-content">
          {activeSection === 'exams' ? (
            <ExamHubView
              lang={lang}
              studentProfile={studentProfile}
              documents={documents}
              onOpenDocument={onOpenDocument}
              onCreateExam={(prefill) => onNewClick('exam', prefill)}
              onOpenDirectOfficialExam={onOpenDirectOfficialExam}
              onUpdateExamMastery={onUpdateExamMastery}
            />
          ) : activeSection === 'revision' ? (
            <SaveMyExamsView
              lang={lang}
              customAiLanguage={customAiLanguage}
              studentProfile={studentProfile}
              topicPerformance={topicPerformance}
              aiSettings={aiSettings}
              revisionNotes={revisionNotes}
              studyPlans={studyPlans}
              examDocuments={documents.filter((d) => !d.trashedAt && d.examMeta)}
              onEditProfile={onEditProfile}
              onSaveRevisionNote={onSaveRevisionNote}
              onSaveStudyPlan={onSaveStudyPlan}
              onDeleteStudyPlan={onDeleteStudyPlan}
              onSyncPlanToMemorae={onSyncPlanToMemorae}
              onCreateDeckFromNote={onCreateDeckFromNote}
              onOpenDocument={onOpenDocument}
              onCreateExam={(prefill) => onNewClick('exam', prefill)}
              onOpenDirectOfficialExam={onOpenDirectOfficialExam}
              onRecordTopicPerformance={onRecordTopicPerformance}
              onNotify={onNotify}
            />
          ) : activeSection === 'knowunity' ? (
            <KnowunityView
              lang={lang}
              customAiLanguage={customAiLanguage}
              studentProfile={studentProfile}
              gamification={gamification}
              aiSettings={aiSettings}
              applePencilOnly={applePencilOnly}
              quizzes={quizzes}
              knows={knows}
              onSaveQuiz={onSaveQuiz}
              onSaveKnow={onSaveKnow}
              onCreateDeckFromAI={onCreateDeckFromAI}
              onAwardXp={onAwardXp}
              onNotify={onNotify}
            />
          ) : activeSection === 'memorae' ? (
            <MemoraeView
              reminders={reminders}
              bubbles={bubbles}
              studyPlans={studyPlans}
              onSaveReminder={onSaveReminder}
              onDeleteReminder={onDeleteReminder}
              onSaveBubble={onSaveBubble}
              onDeleteBubble={onDeleteBubble}
              onOpenDocument={onOpenDocument}
              onNotify={onNotify}
            />
          ) : activeSection === 'studysets' ? (
            <div className="docs-grid">
              {decks.map((deck) => {
                const mastered = deck.cards.filter((c) => c.mastery >= 2).length;
                return (
                  <article key={deck.id} className="doc-card">
                    <button
                      type="button"
                      className="doc-cover-btn"
                      onClick={() => onOpenStudyDeck(deck.id)}
                      style={{
                        background: `linear-gradient(135deg, ${deck.color}, #1E293B)`,
                        color: '#FFFFFF',
                        padding: 16,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        textAlign: 'left',
                      }}
                    >
                      <Layers size={28} style={{ opacity: 0.9 }} />
                      <div>
                        <div style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.2 }}>{deck.title}</div>
                        <div style={{ fontSize: 11.5, opacity: 0.85, marginTop: 6 }}>
                          {deck.cards.length} {t(lang, 'ssCards')} · {mastered} {t(lang, 'ssMastered')}
                        </div>
                      </div>
                    </button>
                    <div className="doc-meta">
                      <div>
                        <h3 className="doc-title">{deck.title}</h3>
                        <p className="doc-sub">{deck.description || `${deck.cards.length} ${t(lang, 'ssCards')}`}</p>
                      </div>
                      <button
                        type="button"
                        className="tab-close-btn"
                        aria-label={t(lang, 'delete')}
                        onClick={() => onDeleteDeck(deck.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : visibleFolders.length === 0 && visibleDocs.length === 0 ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 320,
                textAlign: 'center',
                color: 'var(--text-secondary)',
                gap: 10,
                padding: 24,
              }}
            >
              <FileText size={44} style={{ opacity: 0.35 }} />
              <h2 style={{ margin: 0, fontSize: 18, color: 'var(--text-primary)' }}>
                {activeSection === 'trash'
                  ? t(lang, 'emptyTrash')
                  : activeSection === 'favorites'
                    ? t(lang, 'emptyFavorites')
                    : t(lang, 'emptyFolder')}
              </h2>
              {activeSection !== 'trash' && (
                <p style={{ margin: 0, maxWidth: 420, fontSize: 13.5 }}>
                  {activeSection === 'favorites' ? t(lang, 'emptyFavoritesHint') : t(lang, 'emptyFolderHint')}
                </p>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="docs-grid">
              {visibleFolders.map((folder) => {
                const count = documents.filter((d) => d.folderId === folder.id && !d.trashedAt).length;
                return (
                  <article key={folder.id} className="doc-card">
                    <button
                      type="button"
                      className="folder-cover-btn"
                      onClick={() => {
                        if (activeSection !== 'trash') setCurrentFolderId(folder.id);
                      }}
                    >
                      <FolderIcon size={92} fill={folder.color} color={folder.color} strokeWidth={1.2} />
                    </button>
                    <div className="doc-meta">
                      <div style={{ minWidth: 0 }}>
                        <h3 className="doc-title">{folder.name}</h3>
                        <p className="doc-sub">
                          {count} {lang === 'es' ? (count === 1 ? 'elemento' : 'elementos') : count === 1 ? 'item' : 'items'}
                        </p>
                      </div>
                      {activeSection === 'trash' ? (
                        <div style={{ display: 'flex', gap: 2 }}>
                          <button type="button" className="tab-close-btn" title={t(lang, 'restore')} onClick={() => onRestoreFolder(folder)}>
                            <RotateCcw size={14} />
                          </button>
                          <button type="button" className="tab-close-btn" title={t(lang, 'deleteForever')} onClick={() => onDeleteFolderForever(folder)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="tab-close-btn" title={t(lang, 'moveToTrash')} onClick={() => onTrashFolder(folder)}>
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}

              {visibleDocs.map((doc) => {
                const popId = `doc-menu-${doc.id}`;
                const pages = pageCounts[doc.id] ?? 1;
                return (
                  <article key={doc.id} className="doc-card">
                    <button
                      type="button"
                      className="doc-cover-btn"
                      onClick={() => {
                        if (activeSection !== 'trash') onOpenDocument(doc.id);
                      }}
                    >
                      <NotebookCover
                        coverId={doc.coverId}
                        title={doc.title}
                        customCoverDataUrl={doc.customCoverDataUrl}
                      />
                    </button>

                    <div className="doc-meta">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <h3 className="doc-title" title={doc.title}>
                          {doc.title}
                        </h3>
                        <p className="doc-sub">
                          {doc.type.toUpperCase()} · {doc.type === 'textdoc' ? formatDate(doc.updatedAt) : `${pages} ${lang === 'es' ? (pages === 1 ? 'pág.' : 'págs.') : pages === 1 ? 'page' : 'pages'}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="tab-close-btn"
                        aria-label={t(lang, 'favorite')}
                        aria-pressed={doc.favorite}
                        onClick={() => onToggleFavorite(doc)}
                        style={{ color: doc.favorite ? '#F59E0B' : undefined }}
                      >
                        <Star size={14} fill={doc.favorite ? '#F59E0B' : 'none'} />
                      </button>
                      <button
                        type="button"
                        className="tab-close-btn"
                        aria-label={`Opciones ${doc.title}`}
                        onClick={(e) => safeTogglePopover(popId, e.currentTarget)}
                      >
                        <MoreVertical size={14} />
                      </button>
                    </div>

                    <div id={popId} popover="auto" className="gn-popover" style={{ minWidth: 190, padding: 6 }}>
                      {activeSection === 'trash' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <button type="button" className="sidebar-nav-btn" style={{ minHeight: 36 }} onClick={() => { safeHidePopover(popId); onRestoreDocument(doc); }}>
                            <RotateCcw size={15} /><span>{t(lang, 'restore')}</span>
                          </button>
                          <button type="button" className="sidebar-nav-btn" style={{ minHeight: 36, color: 'var(--danger)' }} onClick={() => { safeHidePopover(popId); onDeleteDocumentForever(doc); }}>
                            <Trash2 size={15} /><span>{t(lang, 'deleteForever')}</span>
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <button type="button" className="sidebar-nav-btn" style={{ minHeight: 36 }} onClick={() => { safeHidePopover(popId); onRenameDocument(doc); }}>
                            <FileText size={15} /><span>{t(lang, 'rename')}</span>
                          </button>
                          <button type="button" className="sidebar-nav-btn" style={{ minHeight: 36 }} onClick={() => { safeHidePopover(popId); onDuplicateDocument(doc); }}>
                            <Copy size={15} /><span>{t(lang, 'duplicate')}</span>
                          </button>
                          <button type="button" className="sidebar-nav-btn" style={{ minHeight: 36 }} onClick={() => { safeHidePopover(popId); onExportDocumentPdf(doc); }}>
                            <Download size={15} /><span>{t(lang, 'exportPdf')}</span>
                          </button>
                          <button type="button" className="sidebar-nav-btn" style={{ minHeight: 36, color: 'var(--danger)' }} onClick={() => { safeHidePopover(popId); onTrashDocument(doc); }}>
                            <Trash2 size={15} /><span>{t(lang, 'moveToTrash')}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="docs-list">
              {visibleFolders.map((folder) => (
                <div key={folder.id} className="doc-list-row">
                  <FolderIcon size={24} fill={folder.color} color={folder.color} />
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ flex: 1, justifyContent: 'flex-start', fontWeight: 700, color: 'var(--text-primary)' }}
                    onClick={() => activeSection !== 'trash' && setCurrentFolderId(folder.id)}
                  >
                    {folder.name}
                  </button>
                  <button type="button" className="tab-close-btn" onClick={() => onTrashFolder(folder)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              {visibleDocs.map((doc) => (
                <div key={doc.id} className="doc-list-row">
                  <div style={{ width: 28, height: 38, flexShrink: 0 }}>
                    <NotebookCover coverId={doc.coverId} title={doc.title} customCoverDataUrl={doc.customCoverDataUrl} />
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ flex: 1, justifyContent: 'flex-start', fontWeight: 700, color: 'var(--text-primary)' }}
                    onClick={() => activeSection !== 'trash' && onOpenDocument(doc.id)}
                  >
                    {doc.title}
                  </button>
                  <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                    {doc.type.toUpperCase()} · {formatDate(doc.updatedAt)}
                  </span>
                  <button type="button" className="tab-close-btn" onClick={() => onToggleFavorite(doc)} style={{ color: doc.favorite ? '#F59E0B' : undefined }}>
                    <Star size={15} fill={doc.favorite ? '#F59E0B' : 'none'} />
                  </button>
                  <button type="button" className="tab-close-btn" onClick={() => onExportDocumentPdf(doc)}>
                    <Download size={15} />
                  </button>
                  <button type="button" className="tab-close-btn" onClick={() => activeSection === 'trash' ? onRestoreDocument(doc) : onTrashDocument(doc)}>
                    {activeSection === 'trash' ? <RotateCcw size={15} /> : <Trash2 size={15} />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
