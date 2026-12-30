import { useMemo, useState } from 'react';
import {
  BarChart3,
  BellPlus,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  Landmark,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type {
  AISettings,
  DocumentItem,
  ExamMasteryRating,
  Language,
  RevisionNote,
  StudentProfile,
  StudyPlan,
  TopicDifficulty,
  TopicPerformanceRecord,
} from '../../types/models';
import { resolveAiLanguageLabel } from '../../i18n/translations';
import {
  buildTopicQuestionsPrompt,
  getSyllabusForSubject,
} from '../../data/syllabusCatalog';
import {
  getOfficialPapersForProfile,
  getPmtRevisionBoardUrl,
  type DirectOfficialSession,
  type OfficialPaperSpec,
} from '../../data/pmtCatalog';
import { masteryInfo } from '../../engine/examEngine';
import { buildRevisionNotePrompt, generateStudyPlanSessions } from '../../engine/studyPlanEngine';
import { triggerBlobDownload } from '../../engine/pdfService';
import { callAIWithMeta, hasActiveAIKey } from '../../services/aiClient';
import { MarkdownView } from '../common/MarkdownView';
import { TargetTestRunner } from './TargetTestRunner';
import { StrengthsDashboard } from './StrengthsDashboard';

interface SaveMyExamsViewProps {
  lang: Language;
  customAiLanguage?: string;
  studentProfile: StudentProfile;
  topicPerformance: TopicPerformanceRecord[];
  aiSettings: AISettings;
  revisionNotes: RevisionNote[];
  studyPlans: StudyPlan[];
  examDocuments: DocumentItem[];
  onEditProfile: () => void;
  onSaveRevisionNote: (note: RevisionNote) => Promise<void>;
  onSaveStudyPlan: (plan: StudyPlan) => Promise<void>;
  onDeleteStudyPlan: (id: string) => Promise<void>;
  onSyncPlanToMemorae: (plan: StudyPlan) => Promise<number>;
  onCreateDeckFromNote: (note: RevisionNote) => Promise<void>;
  onOpenDocument: (docId: string) => void;
  onCreateExam: (prefill?: OfficialPaperSpec) => void;
  onOpenDirectOfficialExam: (paper: OfficialPaperSpec, session: DirectOfficialSession) => Promise<void>;
  onRecordTopicPerformance: (subject: string, topic: string, earnedMarks: number, totalMarks: number) => Promise<void>;
  onNotify: (msg: string) => void;
}

const DIFF_META: Record<TopicDifficulty, { label: string; emoji: string; bg: string; color: string }> = {
  easy: { label: 'Easy', emoji: '🟢', bg: 'rgba(22, 163, 74, 0.14)', color: '#15803D' },
  medium: { label: 'Medium', emoji: '🟡', bg: 'rgba(217, 119, 6, 0.15)', color: '#B45309' },
  hard: { label: 'Hard', emoji: '🔴', bg: 'rgba(220, 38, 38, 0.14)', color: '#B91C1C' },
};

export function SaveMyExamsView({
  lang,
  customAiLanguage,
  studentProfile,
  topicPerformance,
  aiSettings,
  revisionNotes,
  studyPlans,
  examDocuments,
  onEditProfile,
  onSaveRevisionNote,
  onSaveStudyPlan,
  onDeleteStudyPlan,
  onSyncPlanToMemorae,
  onCreateDeckFromNote,
  onOpenDocument,
  onCreateExam,
  onOpenDirectOfficialExam,
  onRecordTopicPerformance,
  onNotify,
}: SaveMyExamsViewProps) {
  const subjects = studentProfile.subjects.length
    ? studentProfile.subjects
    : ['Mathematics', 'Chemistry', 'Physics', 'Biology'];

  const [activeSubject, setActiveSubject] = useState<string>(subjects[0]);
  const [innerTab, setInnerTab] = useState<'notes' | 'questions' | 'target-test' | 'strengths' | 'papers' | 'plan'>('notes');
  const [focusTopicForTarget, setFocusTopicForTarget] = useState<string | undefined>(undefined);
  const [loadingPaperId, setLoadingPaperId] = useState<string | null>(null);
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | TopicDifficulty>('all');

  const safeSubject = subjects.includes(activeSubject) ? activeSubject : subjects[0];
  const syllabus = useMemo(
    () => getSyllabusForSubject(safeSubject, studentProfile.level, studentProfile.board),
    [safeSubject, studentProfile.level, studentProfile.board]
  );

  const [selectedSubtopicId, setSelectedSubtopicId] = useState<string>(
    syllabus[0]?.subtopics[0]?.id ?? ''
  );

  const activeSubtopic = useMemo(() => {
    for (const u of syllabus) {
      const found = u.subtopics.find((st) => st.id === selectedSubtopicId);
      if (found) return { unit: u, subtopic: found };
    }
    return syllabus[0]?.subtopics[0]
      ? { unit: syllabus[0], subtopic: syllabus[0].subtopics[0] }
      : null;
  }, [syllabus, selectedSubtopicId]);

  // Saved note override from IndexedDB for this subtopic (if generated/edited)
  const savedNoteForSubtopic = useMemo(() => {
    if (!activeSubtopic) return null;
    return (
      revisionNotes.find(
        (n) =>
          n.subject.toLowerCase() === safeSubject.toLowerCase() &&
          n.topic.toLowerCase().includes(activeSubtopic.subtopic.title.toLowerCase().slice(0, 14))
      ) ?? null
    );
  }, [revisionNotes, safeSubject, activeSubtopic]);

  // Topic Questions state
  const [extraQuestions, setExtraQuestions] = useState<
    Record<
      string,
      Array<{
        id: string;
        difficulty: TopicDifficulty;
        marks: number;
        questionMarkdown: string;
        markSchemeMarkdown: string;
        modelAnswerMarkdown: string;
      }>
    >
  >({});
  const [revealedMs, setRevealedMs] = useState<Record<string, boolean>>({});
  const [studentAnswers, setStudentAnswers] = useState<Record<string, string>>({});
  const [smartMarkFeedback, setSmartMarkFeedback] = useState<Record<string, string>>({});
  const [smartMarkingId, setSmartMarkingId] = useState<string | null>(null);
  const [generatingNote, setGeneratingNote] = useState(false);
  const [generatingQs, setGeneratingQs] = useState(false);

  // Study Plan form
  const [showNewPlan, setShowNewPlan] = useState(false);
  const [planTitle, setPlanTitle] = useState('');
  const [planExamDate, setPlanExamDate] = useState(() => {
    const d = new Date(Date.now() + 28 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [planDailyMin, setPlanDailyMin] = useState(90);

  const subtopicKey = activeSubtopic?.subtopic.id ?? '';
  const allQuestions = useMemo(() => {
    if (!activeSubtopic) return [];
    return [...activeSubtopic.subtopic.questions, ...(extraQuestions[subtopicKey] ?? [])];
  }, [activeSubtopic, extraQuestions, subtopicKey]);

  const visibleQuestions = allQuestions.filter(
    (q) => difficultyFilter === 'all' || q.difficulty === difficultyFilter
  );

  const subjectExams = examDocuments.filter(
    (d) =>
      !d.trashedAt &&
      d.examMeta &&
      (d.examMeta.subject.toLowerCase().includes(safeSubject.toLowerCase()) ||
        safeSubject.toLowerCase().includes(d.examMeta.subject.toLowerCase()))
  );

  const pmtRevisionUrl = getPmtRevisionBoardUrl(safeSubject, studentProfile.level, studentProfile.board);
  const officialSubjectPapers = useMemo(
    () => getOfficialPapersForProfile(safeSubject, studentProfile.level, studentProfile.board),
    [safeSubject, studentProfile.level, studentProfile.board]
  );

  const handleGenerateRevisionNote = async () => {
    if (!activeSubtopic) return;
    if (!hasActiveAIKey(aiSettings)) {
      onNotify('Configura tu API Key en Ajustes → IA para generar apuntes oficiales con búsqueda web.');
      return;
    }
    setGeneratingNote(true);
    try {
      const targetLang = resolveAiLanguageLabel(lang, customAiLanguage);
      const prompt = buildRevisionNotePrompt(
        studentProfile.level,
        studentProfile.board,
        safeSubject,
        activeSubtopic.subtopic.title,
        targetLang
      );
      const res = await callAIWithMeta(aiSettings, {
        prompt,
        enableWebSearch: true,
        targetLanguage: targetLang,
      });
      const now = Date.now();
      const note: RevisionNote = {
        id: savedNoteForSubtopic?.id ?? uuidv4(),
        level: studentProfile.level,
        board: studentProfile.board,
        subject: safeSubject,
        topic: `${activeSubtopic.subtopic.code} ${activeSubtopic.subtopic.title}`,
        title: `${activeSubtopic.subtopic.title} (${studentProfile.board} ${studentProfile.level})`,
        contentMarkdown: res.text,
        examinerTips: activeSubtopic.subtopic.examinerTips,
        keyFormulas: activeSubtopic.subtopic.keyFormulas,
        confidence: savedNoteForSubtopic?.confidence ?? 'regular',
        createdAt: savedNoteForSubtopic?.createdAt ?? now,
        updatedAt: now,
      };
      await onSaveRevisionNote(note);
      onNotify('Apunte oficial generado con IA y guardado en tu temario.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error al generar apunte');
    } finally {
      setGeneratingNote(false);
    }
  };

  const handleSetConfidence = async (rating: ExamMasteryRating) => {
    if (!activeSubtopic) return;
    const now = Date.now();
    const note: RevisionNote = savedNoteForSubtopic
      ? { ...savedNoteForSubtopic, confidence: rating, updatedAt: now }
      : {
          id: uuidv4(),
          level: studentProfile.level,
          board: studentProfile.board,
          subject: safeSubject,
          topic: `${activeSubtopic.subtopic.code} ${activeSubtopic.subtopic.title}`,
          title: `${activeSubtopic.subtopic.title} (${studentProfile.board} ${studentProfile.level})`,
          contentMarkdown: activeSubtopic.subtopic.summaryMarkdown,
          examinerTips: activeSubtopic.subtopic.examinerTips,
          keyFormulas: activeSubtopic.subtopic.keyFormulas,
          confidence: rating,
          createdAt: now,
          updatedAt: now,
        };
    await onSaveRevisionNote(note);
    onNotify('Nivel de dominio actualizado.');
  };

  const handleSmartMark = async (q: (typeof allQuestions)[number]) => {
    const answer = (studentAnswers[q.id] ?? '').trim();
    if (!answer) {
      onNotify('Escribe tu respuesta primero para que Smart Mark la corrija.');
      return;
    }
    if (!hasActiveAIKey(aiSettings)) {
      onNotify('Configura tu API Key en Ajustes → IA para usar Smart Mark.');
      return;
    }
    setSmartMarkingId(q.id);
    try {
      const targetLang = resolveAiLanguageLabel(lang, customAiLanguage);
      const res = await callAIWithMeta(aiSettings, {
        targetLanguage: targetLang,
        prompt: `Actúa como examinador oficial de **${studentProfile.board} ${studentProfile.level} ${safeSubject}** (Smart Mark).
Responde en **${targetLang}** con Markdown limpio (negritas y viñetas):

**Pregunta (${q.marks} marks):**
${q.questionMarkdown}

**Mark Scheme oficial:**
${q.markSchemeMarkdown}

**Respuesta del alumno:**
${answer}

Evalúa exactamente:
1. **Puntuación obtenida:** \`X / ${q.marks}\`
2. **Qué puntos del Mark Scheme ganaste y cuáles perdiste**
3. **Cómo reescribir tu respuesta para obtener ${q.marks}/${q.marks} (Full Marks)**`,
      });
      setSmartMarkFeedback((prev) => ({ ...prev, [q.id]: res.text }));
      setRevealedMs((prev) => ({ ...prev, [q.id]: true }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error en Smart Mark');
    } finally {
      setSmartMarkingId(null);
    }
  };

  const handleGenerateTopicQuestions = async () => {
    if (!activeSubtopic) return;
    if (!hasActiveAIKey(aiSettings)) {
      onNotify('Configura tu API Key en Ajustes → IA para generar más Topic Questions.');
      return;
    }
    const diff: TopicDifficulty = difficultyFilter === 'all' ? 'medium' : difficultyFilter;
    setGeneratingQs(true);
    try {
      const targetLang = resolveAiLanguageLabel(lang, customAiLanguage);
      const prompt = buildTopicQuestionsPrompt(
        studentProfile.level,
        studentProfile.board,
        safeSubject,
        activeSubtopic.subtopic.title,
        diff,
        targetLang
      );
      const res = await callAIWithMeta(aiSettings, {
        prompt,
        enableWebSearch: true,
        targetLanguage: targetLang,
      });
      const cleaned = res.text.replace(/```json/gi, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(cleaned) as Array<{
        marks?: number;
        questionMarkdown?: string;
        markSchemeMarkdown?: string;
        modelAnswerMarkdown?: string;
      }>;
      if (Array.isArray(parsed) && parsed.length > 0) {
        const added = parsed
          .filter((x) => x.questionMarkdown)
          .map((x) => ({
            id: uuidv4(),
            difficulty: diff,
            marks: Number(x.marks) || 4,
            questionMarkdown: String(x.questionMarkdown),
            markSchemeMarkdown: String(x.markSchemeMarkdown || ''),
            modelAnswerMarkdown: String(x.modelAnswerMarkdown || ''),
          }));
        setExtraQuestions((prev) => ({
          ...prev,
          [subtopicKey]: [...(prev[subtopicKey] ?? []), ...added],
        }));
        onNotify(`✨ ${added.length} Topic Questions (${diff}) añadidas.`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'No se pudieron generar preguntas');
    } finally {
      setGeneratingQs(false);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const weakTopics = [
      ...revisionNotes.filter((n) => n.confidence !== 'mastered').map((n) => `${n.subject}: ${n.topic}`),
      ...examDocuments
        .filter((d) => d.examMeta?.mastery === 'struggled' || d.examMeta?.mastery === 'regular')
        .map((d) => d.title),
    ];
    const sessions = generateStudyPlanSessions({
      subjects,
      examDateISO: planExamDate,
      dailyMinutes: planDailyMin,
      weakTopics,
      pendingExams: examDocuments.filter((d) => d.examMeta?.status === 'pending'),
    });
    const now = Date.now();
    await onSaveStudyPlan({
      id: uuidv4(),
      title: planTitle.trim() || `Plan ${studentProfile.level} · ${studentProfile.board}`,
      level: studentProfile.level,
      board: studentProfile.board,
      examDateISO: planExamDate,
      dailyMinutes: planDailyMin,
      subjects,
      sessions,
      createdAt: now,
      updatedAt: now,
    });
    setPlanTitle('');
    setShowNewPlan(false);
    onNotify(`Plan de estudio generado con ${sessions.length} sesiones.`);
  };

  const currentContentMd =
    savedNoteForSubtopic?.contentMarkdown ?? activeSubtopic?.subtopic.summaryMarkdown ?? '';
  const currentConfidence = savedNoteForSubtopic?.confidence ?? 'regular';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Course Banner (SaveMyExams × Physics & Maths Tutor Header) */}
      <section
        className="hub-card"
        style={{
          background: 'linear-gradient(135deg, var(--accent-soft), var(--bg-surface))',
          borderColor: 'var(--accent)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <GraduationCap size={28} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Save My Exams × Physics &amp; Maths Tutor
            </div>
            <h2 style={{ margin: '2px 0', fontSize: 18, fontWeight: 800 }}>
              {studentProfile.level} · {studentProfile.board}
            </h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Temario oficial, Revision Notes, Topic Questions (Easy / Medium / Hard), Mark Schemes y Study Plan
            </div>
          </div>
        </div>
        <button type="button" className="btn-secondary" onClick={onEditProfile} style={{ minHeight: 34, fontSize: 12.5 }}>
          Cambiar nivel / junta
        </button>
      </section>

      {/* Subject Selector Pills */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {subjects.map((subj) => (
          <button
            key={subj}
            type="button"
            className={safeSubject === subj ? 'btn-primary' : 'btn-secondary'}
            style={{ minHeight: 34, fontSize: 13 }}
            onClick={() => {
              setActiveSubject(subj);
              const nextSyl = getSyllabusForSubject(subj, studentProfile.level, studentProfile.board);
              setSelectedSubtopicId(nextSyl[0]?.subtopics[0]?.id ?? '');
            }}
          >
            {subj}
          </button>
        ))}
      </div>

      {/* Main Split: Left Syllabus Tree + Right 4-Tab Workspace */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 14, alignItems: 'start' }}>
        {/* Left: Official Syllabus Tree */}
        <aside className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
            Temario · {safeSubject}
          </div>
          {syllabus.map((unit) => (
            <div key={unit.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12.5, fontWeight: 800, color: 'var(--text-secondary)', padding: '4px 2px' }}>
                <ChevronDown size={14} />
                <span>{unit.code}: {unit.title}</span>
              </div>
              {unit.subtopics.map((st) => {
                const isSelected = activeSubtopic?.subtopic.id === st.id;
                const matchedNote = revisionNotes.find(
                  (n) =>
                    n.subject.toLowerCase() === safeSubject.toLowerCase() &&
                    n.topic.toLowerCase().includes(st.title.toLowerCase().slice(0, 14))
                );
                const cInfo = masteryInfo(matchedNote?.confidence ?? 'regular');
                return (
                  <button
                    key={st.id}
                    type="button"
                    className="sidebar-nav-btn"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedSubtopicId(st.id)}
                    style={{ minHeight: 36, fontSize: 13, padding: '6px 10px' }}
                  >
                    <ChevronRight size={13} aria-hidden="true" />
                    <span style={{ flex: 1 }}>{st.code} {st.title}</span>
                    <span title={cInfo.label}>{cInfo.emoji}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        {/* Right: 4-Tab Content Workspace */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          {/* 6 SaveMyExams Pro / PMT Tabs */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="pencil-badge" aria-pressed={innerTab === 'notes'} onClick={() => setInnerTab('notes')} style={{ minHeight: 34, fontSize: 12.5 }}>
              <BookOpen size={14} /> Revision Notes
            </button>
            <button type="button" className="pencil-badge" aria-pressed={innerTab === 'questions'} onClick={() => setInnerTab('questions')} style={{ minHeight: 34, fontSize: 12.5 }}>
              <Target size={14} /> Topic Questions ({allQuestions.length})
            </button>
            <button type="button" className="pencil-badge" aria-pressed={innerTab === 'target-test'} onClick={() => setInnerTab('target-test')} style={{ minHeight: 34, fontSize: 12.5 }}>
              <Zap size={14} /> Target Tests (Pro)
            </button>
            <button type="button" className="pencil-badge" aria-pressed={innerTab === 'strengths'} onClick={() => setInnerTab('strengths')} style={{ minHeight: 34, fontSize: 12.5 }}>
              <BarChart3 size={14} /> Strengths &amp; Weaknesses
            </button>
            <button type="button" className="pencil-badge" aria-pressed={innerTab === 'papers'} onClick={() => setInnerTab('papers')} style={{ minHeight: 34, fontSize: 12.5 }}>
              <FileText size={14} /> Past Papers ({officialSubjectPapers.length})
            </button>
            <button type="button" className="pencil-badge" aria-pressed={innerTab === 'plan'} onClick={() => setInnerTab('plan')} style={{ minHeight: 34, fontSize: 12.5 }}>
              <CalendarDays size={14} /> Study Plan ({studyPlans.length})
            </button>
          </div>

          {/* TAB 1: REVISION NOTES */}
          {innerTab === 'notes' && activeSubtopic && (
            <article className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <span className="badge-pill">
                    {studentProfile.level} · {studentProfile.board} · {activeSubtopic.subtopic.code}
                  </span>
                  <h2 style={{ margin: '6px 0 0', fontSize: 19, fontWeight: 800 }}>
                    {activeSubtopic.subtopic.title}
                  </h2>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={generatingNote}
                    onClick={handleGenerateRevisionNote}
                    style={{ minHeight: 34, fontSize: 12.5 }}
                  >
                    <Sparkles size={14} />
                    <span>{generatingNote ? 'Generando...' : 'Generar / Ampliar con IA'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minHeight: 34, fontSize: 12.5 }}
                    onClick={() =>
                      onCreateDeckFromNote(
                        savedNoteForSubtopic ?? {
                          id: uuidv4(),
                          level: studentProfile.level,
                          board: studentProfile.board,
                          subject: safeSubject,
                          topic: activeSubtopic.subtopic.title,
                          title: activeSubtopic.subtopic.title,
                          contentMarkdown: currentContentMd,
                          examinerTips: activeSubtopic.subtopic.examinerTips,
                          confidence: currentConfidence,
                          createdAt: Date.now(),
                          updatedAt: Date.now(),
                        }
                      )
                    }
                  >
                    <Layers size={14} /> Flashcards
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minHeight: 34, fontSize: 12.5 }}
                    onClick={() => {
                      const mdDoc = `# ${activeSubtopic.subtopic.title} (${studentProfile.board} ${studentProfile.level})\n\n${currentContentMd}\n\n## Examiner Tips\n${activeSubtopic.subtopic.examinerTips.map((x) => `- ${x}`).join('\n')}`;
                      triggerBlobDownload(
                        new Blob([mdDoc], { type: 'text/markdown;charset=utf-8' }),
                        `${activeSubtopic.subtopic.code}-${safeSubject}.md`
                      );
                      onNotify('📥 Apunte descargado.');
                    }}
                  >
                    <Download size={14} /> Descargar
                  </button>
                </div>
              </div>

              {/* Confidence Traffic Light */}
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Mi dominio del tema:</span>
                {(['mastered', 'regular', 'struggled'] as ExamMasteryRating[]).map((r) => {
                  const info = masteryInfo(r);
                  return (
                    <button
                      key={r}
                      type="button"
                      className="pencil-badge"
                      aria-pressed={currentConfidence === r}
                      onClick={() => handleSetConfidence(r)}
                    >
                      {info.emoji} {info.label}
                    </button>
                  );
                })}
              </div>

              {/* Key Formulas */}
              {activeSubtopic.subtopic.keyFormulas.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {activeSubtopic.subtopic.keyFormulas.map((f, idx) => (
                    <code key={idx} className="md-inline-code" style={{ fontSize: 12.5, padding: '4px 8px' }}>
                      {f}
                    </code>
                  ))}
                </div>
              )}

              <MarkdownView content={currentContentMd} />

              {/* Examiner Tips Callout */}
              {activeSubtopic.subtopic.examinerTips.length > 0 && (
                <div style={{ padding: 12, borderRadius: 12, background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(217, 119, 6, 0.35)' }}>
                  <strong style={{ fontSize: 13, color: '#B45309' }}>💡 Examiner Tips ({studentProfile.board})</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13, lineHeight: 1.5 }}>
                    {activeSubtopic.subtopic.examinerTips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          )}

          {/* TAB 2: TOPIC QUESTIONS (EASY / MEDIUM / HARD + MARK SCHEME + SMART MARK) */}
          {innerTab === 'questions' && activeSubtopic && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Official PMT Questions by Topic Banner */}
              <div className="hub-card" style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <strong style={{ fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Landmark size={15} style={{ color: 'var(--accent)' }} /> Preguntas Oficiales por Tema (Physics &amp; Maths Tutor · QP + MS)
                  </strong>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    Descarga los packs oficiales <code>QP.pdf</code> + <code>MS.pdf</code> de {studentProfile.board} {studentProfile.level} {safeSubject} y súbelos aquí para resolverlos con Apple Pencil.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <a href={pmtRevisionUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ minHeight: 32, fontSize: 12, textDecoration: 'none' }}>
                    <ExternalLink size={13} /> Abrir en PMT
                  </a>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ minHeight: 32, fontSize: 12 }}
                    onClick={() =>
                      onCreateExam({
                        id: `topic-${activeSubtopic.subtopic.id}`,
                        title: `Topic Qs Oficiales · ${activeSubtopic.subtopic.title}`,
                        paperCode: activeSubtopic.subtopic.code,
                        level: studentProfile.level,
                        board: studentProfile.board,
                        subject: safeSubject,
                        durationMinutes: 45,
                        maxMarks: 40,
                        sessions: ['2022-2024'],
                        pmtUrl: pmtRevisionUrl,
                      })
                    }
                  >
                    <Upload size={13} /> Cargar PDF (QP + MS)
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="pencil-badge" aria-pressed={difficultyFilter === 'all'} onClick={() => setDifficultyFilter('all')}>
                    Todas ({allQuestions.length})
                  </button>
                  {(['easy', 'medium', 'hard'] as TopicDifficulty[]).map((d) => {
                    const dm = DIFF_META[d];
                    const count = allQuestions.filter((q) => q.difficulty === d).length;
                    return (
                      <button
                        key={d}
                        type="button"
                        className="pencil-badge"
                        aria-pressed={difficultyFilter === d}
                        onClick={() => setDifficultyFilter(d)}
                      >
                        {dm.emoji} {dm.label} ({count})
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={generatingQs}
                  onClick={handleGenerateTopicQuestions}
                  style={{ minHeight: 32, fontSize: 12 }}
                >
                  <Sparkles size={13} />
                  <span>{generatingQs ? 'Generando...' : 'Generar más Topic Questions con IA'}</span>
                </button>
              </div>

              {visibleQuestions.map((q, idx) => {
                const dm = DIFF_META[q.difficulty];
                const isRevealed = Boolean(revealedMs[q.id]);
                return (
                  <article key={q.id} className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span className="badge-pill" style={{ background: dm.bg, color: dm.color }}>
                          {dm.emoji} {dm.label}
                        </span>
                        <strong style={{ fontSize: 13 }}>Pregunta {idx + 1}</strong>
                      </div>
                      <span className="badge-pill" style={{ background: 'var(--bg-muted)', color: 'var(--text-primary)' }}>
                        [{q.marks} marks]
                      </span>
                    </div>

                    <MarkdownView content={q.questionMarkdown} />

                    <textarea
                      className="field-textarea"
                      rows={3}
                      placeholder="Escribe tu respuesta aquí (pasos de cálculo, definiciones clave, unidades)..."
                      value={studentAnswers[q.id] ?? ''}
                      onChange={(e) =>
                        setStudentAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                    />

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ minHeight: 32, fontSize: 12 }}
                        onClick={() => setRevealedMs((prev) => ({ ...prev, [q.id]: !isRevealed }))}
                      >
                        {isRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                        <span>{isRevealed ? 'Ocultar Mark Scheme' : 'Ver Mark Scheme y Respuesta Modelo'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={smartMarkingId === q.id}
                        style={{ minHeight: 32, fontSize: 12 }}
                        onClick={() => handleSmartMark(q)}
                      >
                        <Sparkles size={13} />
                        <span>{smartMarkingId === q.id ? 'Evaluando...' : 'Smart Mark (Corregir con IA)'}</span>
                      </button>
                    </div>

                    {isRevealed && (
                      <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-app)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <strong style={{ fontSize: 13, color: '#15803D' }}>✅ Mark Scheme Oficial ({studentProfile.board})</strong>
                        <MarkdownView content={q.markSchemeMarkdown} />
                        <strong style={{ fontSize: 13, color: 'var(--accent)', marginTop: 4 }}>📘 Respuesta Modelo (Full Marks)</strong>
                        <MarkdownView content={q.modelAnswerMarkdown} />
                      </div>
                    )}

                    {smartMarkFeedback[q.id] && (
                      <div style={{ padding: 12, borderRadius: 10, background: 'var(--accent-soft)', border: '1px solid var(--accent)' }}>
                        <strong style={{ fontSize: 13, color: 'var(--accent)' }}>✨ Corrección Smart Mark</strong>
                        <div style={{ marginTop: 6 }}>
                          <MarkdownView content={smartMarkFeedback[q.id]} />
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* TAB: TARGET TESTS & SPECIFIC QUESTIONS (SAVE MY EXAMS PRO) */}
          {innerTab === 'target-test' && (
            <TargetTestRunner
              lang={lang}
              customAiLanguage={customAiLanguage}
              studentProfile={studentProfile}
              subject={safeSubject}
              aiSettings={aiSettings}
              initialFocusTopic={focusTopicForTarget}
              onRecordTopicPerformance={onRecordTopicPerformance}
              onNotify={onNotify}
            />
          )}

          {/* TAB: STRENGTHS & WEAKNESSES (SAVE MY EXAMS PRO) */}
          {innerTab === 'strengths' && (
            <StrengthsDashboard
              subject={safeSubject}
              performance={topicPerformance}
              revisionNotes={revisionNotes}
              examDocuments={examDocuments}
              onPracticeWeakTopic={(topic) => {
                setFocusTopicForTarget(topic);
                setInnerTab('target-test');
              }}
            />
          )}

          {/* TAB 3: PAST PAPERS (PMT STYLE) */}
          {innerTab === 'papers' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong style={{ fontSize: 14.5 }}>
                  🏛️ Past Papers Oficiales (PMT) · {safeSubject} ({studentProfile.level} · {studentProfile.board})
                </strong>
                <button type="button" className="btn-primary" onClick={() => onCreateExam()} style={{ minHeight: 34, fontSize: 12.5 }}>
                  <Plus size={14} /> Subir Past Paper PDF
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
                {officialSubjectPapers.map((p) => (
                  <article key={p.id} className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <span className="badge-pill">{p.paperCode}</span>
                      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>⏱️ {p.durationMinutes}m · {p.maxMarks} marks</span>
                    </div>
                    <strong style={{ fontSize: 13.5 }}>{p.title}</strong>
                    <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)' }}>{p.sessions.join(' · ')}</div>
                    {p.directSessions && p.directSessions.length > 0 && (
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={loadingPaperId === p.id}
                        style={{ minHeight: 32, fontSize: 11.5, background: '#16A34A', marginTop: 4 }}
                        onClick={async () => {
                          setLoadingPaperId(p.id);
                          try {
                            await onOpenDirectOfficialExam(p, p.directSessions![0]);
                          } finally {
                            setLoadingPaperId(null);
                          }
                        }}
                      >
                        {loadingPaperId === p.id ? <Loader2 size={12} /> : <Zap size={12} />}
                        <span>{loadingPaperId === p.id ? 'Cargando PDF...' : `Abrir ${p.directSessions[0].label} ahora`}</span>
                      </button>
                    )}
                    <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 4 }}>
                      <a href={p.pmtUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ flex: 1, minHeight: 30, fontSize: 11.5, textDecoration: 'none', justifyContent: 'center' }}>
                        <ExternalLink size={12} /> PMT QP/MS
                      </a>
                      <button type="button" className="btn-secondary" style={{ flex: 1, minHeight: 30, fontSize: 11.5 }} onClick={() => onCreateExam(p)}>
                        <Upload size={12} /> Subir PDF
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              {subjectExams.length > 0 && (
                <>
                  <strong style={{ fontSize: 13.5, marginTop: 6 }}>Tus exámenes ya cargados en MARIA-APP ({subjectExams.length})</strong>
                  {subjectExams.map((ex) => (
                    <div key={ex.id} className="hub-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <div>
                        <strong style={{ fontSize: 14 }}>{ex.title}</strong>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {ex.examMeta?.board} · {ex.examMeta?.paperCode || ex.examMeta?.level} · ⏱️ {ex.examMeta?.durationMinutes} min
                        </div>
                      </div>
                      <button type="button" className="btn-primary" style={{ minHeight: 32, fontSize: 12 }} onClick={() => onOpenDocument(ex.id)}>
                        Abrir Examen
                      </button>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {/* TAB 4: STUDY PLAN */}
          {innerTab === 'plan' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong style={{ fontSize: 14.5 }}>
                  Planes de Estudio · {studentProfile.level} ({studentProfile.board})
                </strong>
                <button type="button" className="btn-primary" onClick={() => setShowNewPlan((v) => !v)} style={{ minHeight: 34, fontSize: 12.5 }}>
                  <Plus size={14} /> Nuevo Plan de Estudio
                </button>
              </div>

              {showNewPlan && (
                <form onSubmit={handleCreatePlan} className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                    <label className="field-label">
                      Nombre del plan
                      <input className="field-input" value={planTitle} onChange={(e) => setPlanTitle(e.target.value)} placeholder={`Plan ${studentProfile.level} ${studentProfile.board}`} />
                    </label>
                    <label className="field-label">
                      Fecha del examen
                      <input type="date" className="field-input" value={planExamDate} onChange={(e) => setPlanExamDate(e.target.value)} required />
                    </label>
                    <label className="field-label">
                      Minutos diarios
                      <input type="number" min={30} max={360} className="field-input" value={planDailyMin} onChange={(e) => setPlanDailyMin(Number(e.target.value) || 60)} />
                    </label>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button type="button" className="btn-secondary" onClick={() => setShowNewPlan(false)}>Cancelar</button>
                    <button type="submit" className="btn-primary">Generar Plan ({subjects.join(', ')})</button>
                  </div>
                </form>
              )}

              {studyPlans.map((plan) => {
                const doneCount = plan.sessions.filter((s) => s.completed).length;
                const pct = plan.sessions.length ? Math.round((doneCount / plan.sessions.length) * 100) : 0;
                return (
                  <section key={plan.id} className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: 15.5, fontWeight: 800 }}>{plan.title}</h3>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {plan.level} · {plan.board} · Examen: {plan.examDateISO} · Progreso: <strong>{doneCount}/{plan.sessions.length} ({pct}%)</strong>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ minHeight: 32, fontSize: 12 }}
                          onClick={async () => {
                            const count = await onSyncPlanToMemorae(plan);
                            onNotify(`🔔 ${count} sesiones enviadas como recordatorios a Memorae.`);
                          }}
                        >
                          <BellPlus size={13} /> Enviar a Memorae
                        </button>
                        <button type="button" className="tab-close-btn" onClick={() => onDeleteStudyPlan(plan.id)} aria-label="Eliminar plan">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {plan.sessions.slice(0, 8).map((s) => (
                        <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 8, background: 'var(--bg-app)', opacity: s.completed ? 0.65 : 1 }}>
                          <button
                            type="button"
                            className="tab-close-btn"
                            onClick={() =>
                              onSaveStudyPlan({
                                ...plan,
                                updatedAt: Date.now(),
                                sessions: plan.sessions.map((x) => (x.id === s.id ? { ...x, completed: !x.completed } : x)),
                              })
                            }
                            aria-label="Completar sesión"
                          >
                            {s.completed ? <CheckCircle2 size={17} style={{ color: '#16A34A' }} /> : <Circle size={17} />}
                          </button>
                          <div style={{ flex: 1, fontSize: 13 }}>
                            <strong>{s.topic}</strong>
                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                              📅 {s.dateISO} · 🕒 {s.timeHHMM} · {s.subject} · {s.durationMinutes} min
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
