import { useMemo, useState } from 'react';
import {
  BellPlus,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Circle,
  Layers,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type {
  AISettings,
  DocumentItem,
  ExamBoard,
  ExamLevel,
  ExamMasteryRating,
  Language,
  RevisionNote,
  StudyPlan,
} from '../../types/models';
import { resolveAiLanguageLabel } from '../../i18n/translations';
import { masteryInfo } from '../../engine/examEngine';
import { buildRevisionNotePrompt, generateStudyPlanSessions } from '../../engine/studyPlanEngine';
import { callAIWithMeta, hasActiveAIKey } from '../../services/aiClient';
import { MarkdownView } from '../common/MarkdownView';

const BOARDS: ExamBoard[] = [
  'Cambridge (CAIE)',
  'Pearson Edexcel',
  'AQA',
  'OCR',
  'OxfordAQA',
  'IB',
  'Other',
];

interface RevisionHubViewProps {
  lang: Language;
  customAiLanguage?: string;
  aiSettings: AISettings;
  revisionNotes: RevisionNote[];
  studyPlans: StudyPlan[];
  examDocuments: DocumentItem[];
  onSaveRevisionNote: (note: RevisionNote) => Promise<void>;
  onDeleteRevisionNote: (id: string) => Promise<void>;
  onSaveStudyPlan: (plan: StudyPlan) => Promise<void>;
  onDeleteStudyPlan: (id: string) => Promise<void>;
  onSyncPlanToMemorae: (plan: StudyPlan) => Promise<number>;
  onCreateDeckFromNote: (note: RevisionNote) => Promise<void>;
  onOpenDocument: (docId: string) => void;
  onNotify: (msg: string) => void;
}

export function RevisionHubView({
  lang,
  customAiLanguage,
  aiSettings,
  revisionNotes,
  studyPlans,
  examDocuments,
  onSaveRevisionNote,
  onDeleteRevisionNote,
  onSaveStudyPlan,
  onDeleteStudyPlan,
  onSyncPlanToMemorae,
  onCreateDeckFromNote,
  onOpenDocument,
  onNotify,
}: RevisionHubViewProps) {
  const [subTab, setSubTab] = useState<'notes' | 'plans'>('notes');
  const [levelFilter, setLevelFilter] = useState<'ALL' | ExamLevel>('ALL');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(revisionNotes[0]?.id ?? null);

  // New/AI Revision Note form
  const [showNewNote, setShowNewNote] = useState(false);
  const [noteLevel, setNoteLevel] = useState<ExamLevel>('AS');
  const [noteBoard, setNoteBoard] = useState<ExamBoard>('Cambridge (CAIE)');
  const [noteSubject, setNoteSubject] = useState('Chemistry');
  const [noteTopic, setNoteTopic] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [generatingNote, setGeneratingNote] = useState(false);

  // New Study Plan form
  const [showNewPlan, setShowNewPlan] = useState(false);
  const [planTitle, setPlanTitle] = useState('');
  const [planLevel, setPlanLevel] = useState<ExamLevel>('IGCSE');
  const [planBoard, setPlanBoard] = useState<ExamBoard>('Cambridge (CAIE)');
  const [planSubjects, setPlanSubjects] = useState('Mathematics, Chemistry, Biology');
  const [planExamDate, setPlanExamDate] = useState(() => {
    const d = new Date(Date.now() + 21 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [planDailyMin, setPlanDailyMin] = useState(90);

  const filteredNotes = useMemo(
    () =>
      revisionNotes
        .filter((n) => levelFilter === 'ALL' || n.level === levelFilter)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [revisionNotes, levelFilter]
  );

  const activeNote =
    filteredNotes.find((n) => n.id === selectedNoteId) ?? filteredNotes[0] ?? null;

  const handleGenerateAINote = async () => {
    if (!noteTopic.trim()) {
      onNotify('Escribe el tema que quieres generar (ej. Organic Chemistry: Alkenes).');
      return;
    }
    if (!hasActiveAIKey(aiSettings)) {
      onNotify('Configura tu API Key en Ajustes → IA para generar apuntes automáticos con búsqueda web.');
      return;
    }
    setGeneratingNote(true);
    try {
      const targetLang = resolveAiLanguageLabel(lang, customAiLanguage);
      const prompt = buildRevisionNotePrompt(noteLevel, noteBoard, noteSubject, noteTopic, targetLang);
      const res = await callAIWithMeta(aiSettings, {
        prompt,
        enableWebSearch: true,
        targetLanguage: targetLang,
      });
      setNoteContent(res.text);
      onNotify('Apunte generado con IA al estilo Save My Exams.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error al generar apunte');
    } finally {
      setGeneratingNote(false);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTopic.trim()) return;
    const now = Date.now();
    const note: RevisionNote = {
      id: uuidv4(),
      level: noteLevel,
      board: noteBoard,
      subject: noteSubject.trim() || 'General',
      topic: noteTopic.trim(),
      title: `${noteTopic.trim()} (${noteLevel})`,
      contentMarkdown:
        noteContent.trim() ||
        `### Puntos clave de ${noteTopic.trim()}\n- **Concepto principal:** Añade aquí tus definiciones oficiales del Mark Scheme.\n- **Fórmula / Regla:** Incluye unidades y cifras significativas.`,
      examinerTips: ['Usa la terminología exacta del Mark Scheme oficial.'],
      confidence: 'regular',
      createdAt: now,
      updatedAt: now,
    };
    await onSaveRevisionNote(note);
    setSelectedNoteId(note.id);
    setNoteTopic('');
    setNoteContent('');
    setShowNewNote(false);
    onNotify('Apunte de revisión guardado.');
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const subjects = planSubjects
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (subjects.length === 0) return;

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
    const plan: StudyPlan = {
      id: uuidv4(),
      title: planTitle.trim() || `Plan ${planLevel} (${subjects.slice(0, 2).join(' & ')})`,
      level: planLevel,
      board: planBoard,
      examDateISO: planExamDate,
      dailyMinutes: planDailyMin,
      subjects,
      sessions,
      createdAt: now,
      updatedAt: now,
    };
    await onSaveStudyPlan(plan);
    setPlanTitle('');
    setShowNewPlan(false);
    onNotify(`Plan de estudio creado con ${sessions.length} sesiones.`);
  };

  const toggleSessionDone = async (plan: StudyPlan, sessionId: string) => {
    const next: StudyPlan = {
      ...plan,
      updatedAt: Date.now(),
      sessions: plan.sessions.map((s) =>
        s.id === sessionId ? { ...s, completed: !s.completed } : s
      ),
    };
    await onSaveStudyPlan(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Sub-tabs */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={subTab === 'notes' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setSubTab('notes')}
            style={{ minHeight: 36 }}
          >
            <BookOpen size={15} /> Apuntes de Revisión ({revisionNotes.length})
          </button>
          <button
            type="button"
            className={subTab === 'plans' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setSubTab('plans')}
            style={{ minHeight: 36 }}
          >
            <CalendarDays size={15} /> Planes de Estudio ({studyPlans.length})
          </button>
        </div>

        {subTab === 'notes' ? (
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            {(['ALL', 'IGCSE', 'AS', 'A-Level'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                className="pencil-badge"
                aria-pressed={levelFilter === lvl}
                onClick={() => setLevelFilter(lvl)}
              >
                {lvl === 'ALL' ? 'Todos' : lvl}
              </button>
            ))}
            <button type="button" className="btn-primary" onClick={() => setShowNewNote((v) => !v)} style={{ minHeight: 36 }}>
              <Plus size={15} /> Nuevo Apunte / IA
            </button>
          </div>
        ) : (
          <button type="button" className="btn-primary" onClick={() => setShowNewPlan((v) => !v)} style={{ minHeight: 36 }}>
            <Plus size={15} /> Crear Plan de Estudio
          </button>
        )}
      </div>

      {/* TAB 1: SAVE MY EXAMS REVISION NOTES */}
      {subTab === 'notes' && (
        <>
          {showNewNote && (
            <form onSubmit={handleCreateNote} className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ fontSize: 14.5 }}>Nuevo Apunte de Revisión (IGCSE / AS / A-Level)</strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                <label className="field-label">
                  Nivel
                  <select className="field-select" value={noteLevel} onChange={(e) => setNoteLevel(e.target.value as ExamLevel)}>
                    <option value="IGCSE">IGCSE</option>
                    <option value="AS">AS Level</option>
                    <option value="A-Level">A-Level</option>
                  </select>
                </label>
                <label className="field-label">
                  Junta
                  <select className="field-select" value={noteBoard} onChange={(e) => setNoteBoard(e.target.value as ExamBoard)}>
                    {BOARDS.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </label>
                <label className="field-label">
                  Asignatura
                  <input className="field-input" value={noteSubject} onChange={(e) => setNoteSubject(e.target.value)} placeholder="Chemistry, Maths..." />
                </label>
                <label className="field-label">
                  Tema oficial
                  <input className="field-input" value={noteTopic} onChange={(e) => setNoteTopic(e.target.value)} placeholder="ej. 4. Organic Chemistry" required />
                </label>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={generatingNote}
                  onClick={handleGenerateAINote}
                  style={{ minHeight: 34 }}
                >
                  <Sparkles size={14} style={{ color: '#7C3AED' }} />
                  <span>{generatingNote ? 'Generando con IA + Web...' : 'Generar Apunte Completo con IA'}</span>
                </button>
              </div>

              <textarea
                className="field-textarea"
                rows={5}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Contenido en Markdown (negritas, fórmulas, consejos del examinador)..."
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setShowNewNote(false)}>Cancelar</button>
                <button type="submit" className="btn-primary">Guardar Apunte</button>
              </div>
            </form>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 310px) 1fr', gap: 14, alignItems: 'start' }}>
            {/* Note list */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filteredNotes.map((n) => {
                const cInfo = masteryInfo(n.confidence);
                const selected = activeNote?.id === n.id;
                return (
                  <button
                    key={n.id}
                    type="button"
                    className="hub-card"
                    onClick={() => setSelectedNoteId(n.id)}
                    style={{
                      textAlign: 'left',
                      cursor: 'pointer',
                      borderColor: selected ? 'var(--accent)' : undefined,
                      background: selected ? 'var(--accent-soft)' : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
                      <span className="badge-pill">{n.level} · {n.subject}</span>
                      <span style={{ fontSize: 12 }}>{cInfo.emoji}</span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{n.topic}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{n.board}</div>
                  </button>
                );
              })}
            </div>

            {/* Note detail reader */}
            {activeNote ? (
              <article className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                      <span className="badge-pill">{activeNote.level}</span>
                      <span className="badge-pill" style={{ background: 'var(--bg-muted)', color: 'var(--text-secondary)' }}>{activeNote.board}</span>
                      <span className="badge-pill" style={{ background: 'var(--bg-muted)', color: 'var(--text-secondary)' }}>{activeNote.subject}</span>
                    </div>
                    <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{activeNote.title}</h2>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ minHeight: 32, fontSize: 12 }}
                      onClick={() => onCreateDeckFromNote(activeNote)}
                    >
                      <Layers size={13} /> Crear Flashcards
                    </button>
                    <button
                      type="button"
                      className="tab-close-btn"
                      onClick={() => onDeleteRevisionNote(activeNote.id)}
                      aria-label="Eliminar apunte"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Confidence selector */}
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>Nivel de dominio:</span>
                  {(['mastered', 'regular', 'struggled'] as ExamMasteryRating[]).map((r) => {
                    const info = masteryInfo(r);
                    const active = activeNote.confidence === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        className="pencil-badge"
                        aria-pressed={active}
                        onClick={() => onSaveRevisionNote({ ...activeNote, confidence: r, updatedAt: Date.now() })}
                      >
                        {info.emoji} {info.label}
                      </button>
                    );
                  })}
                </div>

                {/* Key Formulas */}
                {activeNote.keyFormulas && activeNote.keyFormulas.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {activeNote.keyFormulas.map((f, idx) => (
                      <code key={idx} className="md-inline-code" style={{ fontSize: 12.5, padding: '4px 8px' }}>
                        {f}
                      </code>
                    ))}
                  </div>
                )}

                {/* Formatted Markdown Content */}
                <div style={{ padding: '4px 0' }}>
                  <MarkdownView content={activeNote.contentMarkdown} />
                </div>

                {/* Examiner Tips Callout */}
                {activeNote.examinerTips.length > 0 && (
                  <div style={{ padding: 12, borderRadius: 12, background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(217, 119, 6, 0.35)' }}>
                    <strong style={{ fontSize: 13, color: '#B45309' }}>💡 Examiner Tips (Save My Exams Style)</strong>
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13, lineHeight: 1.5 }}>
                      {activeNote.examinerTips.map((tip, ti) => (
                        <li key={ti}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            ) : (
              <div className="empty-state">
                <h3>Selecciona o crea un apunte de revisión</h3>
              </div>
            )}
          </div>
        </>
      )}

      {/* TAB 2: STUDY PLANS */}
      {subTab === 'plans' && (
        <>
          {showNewPlan && (
            <form onSubmit={handleCreatePlan} className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ fontSize: 14.5 }}>Generador de Plan de Estudio (IGCSE / AS / A-Level)</strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                <label className="field-label">
                  Nombre del plan
                  <input className="field-input" value={planTitle} onChange={(e) => setPlanTitle(e.target.value)} placeholder="ej. Plan Mayo/Junio 2027" />
                </label>
                <label className="field-label">
                  Nivel
                  <select className="field-select" value={planLevel} onChange={(e) => setPlanLevel(e.target.value as ExamLevel)}>
                    <option value="IGCSE">IGCSE</option>
                    <option value="AS">AS Level</option>
                    <option value="A-Level">A-Level</option>
                  </select>
                </label>
                <label className="field-label">
                  Junta
                  <select className="field-select" value={planBoard} onChange={(e) => setPlanBoard(e.target.value as ExamBoard)}>
                    {BOARDS.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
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
              <label className="field-label">
                Asignaturas (separadas por coma)
                <input className="field-input" value={planSubjects} onChange={(e) => setPlanSubjects(e.target.value)} required />
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setShowNewPlan(false)}>Cancelar</button>
                <button type="submit" className="btn-primary">Generar Plan Inteligente</button>
              </div>
            </form>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {studyPlans.map((plan) => {
              const doneCount = plan.sessions.filter((s) => s.completed).length;
              const pct = plan.sessions.length ? Math.round((doneCount / plan.sessions.length) * 100) : 0;
              return (
                <section key={plan.id} className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
                        <span className="badge-pill">{plan.level} · {plan.board}</span>
                        <span className="badge-pill" style={{ background: 'var(--bg-muted)', color: 'var(--text-secondary)' }}>
                          Examen: {plan.examDateISO}
                        </span>
                      </div>
                      <h3 style={{ margin: 0, fontSize: 16.5, fontWeight: 800 }}>{plan.title}</h3>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        Progreso: <strong>{doneCount}/{plan.sessions.length} sesiones ({pct}%)</strong> · {plan.dailyMinutes} min/día
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ minHeight: 34, fontSize: 12.5 }}
                        onClick={async () => {
                          const count = await onSyncPlanToMemorae(plan);
                          onNotify(`🔔 ${count} sesiones enviadas como recordatorios a Memorae.`);
                        }}
                      >
                        <BellPlus size={14} /> Enviar a Memorae
                      </button>
                      <button
                        type="button"
                        className="tab-close-btn"
                        onClick={() => onDeleteStudyPlan(plan.id)}
                        aria-label="Eliminar plan"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div style={{ height: 7, borderRadius: 99, background: 'var(--bg-muted)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: 'var(--accent)', transition: 'width 0.25s ease' }} />
                  </div>

                  {/* Sessions list */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {plan.sessions.map((s) => (
                      <div
                        key={s.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: '8px 10px',
                          borderRadius: 10,
                          background: 'var(--bg-app)',
                          opacity: s.completed ? 0.65 : 1,
                        }}
                      >
                        <button
                          type="button"
                          className="tab-close-btn"
                          onClick={() => toggleSessionDone(plan, s.id)}
                          aria-label={s.completed ? 'Marcar pendiente' : 'Marcar completada'}
                        >
                          {s.completed ? <CheckCircle2 size={18} style={{ color: '#16A34A' }} /> : <Circle size={18} />}
                        </button>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 700, textDecoration: s.completed ? 'line-through' : 'none' }}>
                            {s.topic}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            📅 {s.dateISO} · 🕒 {s.timeHHMM} · {s.subject} · {s.durationMinutes} min · {s.activity}
                          </div>
                        </div>
                        {s.linkedDocId && (
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ minHeight: 28, fontSize: 11.5, padding: '0 8px' }}
                            onClick={() => onOpenDocument(s.linkedDocId!)}
                          >
                            Abrir examen
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
