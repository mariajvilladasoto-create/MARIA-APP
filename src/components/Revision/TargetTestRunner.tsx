import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Play, RotateCcw, Sparkles, Target, Timer } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type {
  AISettings,
  Language,
  StudentProfile,
  TopicDifficulty,
} from '../../types/models';
import { resolveAiLanguageLabel } from '../../i18n/translations';
import { getSyllabusForSubject } from '../../data/syllabusCatalog';
import { formatDuration } from '../../engine/examEngine';
import { callAIWithMeta, hasActiveAIKey } from '../../services/aiClient';
import { MarkdownView } from '../common/MarkdownView';

interface TargetQuestionItem {
  id: string;
  topic: string;
  difficulty: TopicDifficulty;
  marks: number;
  questionMarkdown: string;
  markSchemeMarkdown: string;
  modelAnswerMarkdown: string;
}

interface TargetTestRunnerProps {
  lang: Language;
  customAiLanguage?: string;
  studentProfile: StudentProfile;
  subject: string;
  aiSettings: AISettings;
  initialFocusTopic?: string;
  onRecordTopicPerformance: (subject: string, topic: string, earnedMarks: number, totalMarks: number) => Promise<void>;
  onNotify: (msg: string) => void;
}

type QuestionTypeFilter = 'all' | 'calculation' | 'explain' | 'structured' | 'mcq';

export function TargetTestRunner({
  lang,
  customAiLanguage,
  studentProfile,
  subject,
  aiSettings,
  initialFocusTopic,
  onRecordTopicPerformance,
  onNotify,
}: TargetTestRunnerProps) {
  const syllabus = useMemo(
    () => getSyllabusForSubject(subject, studentProfile.level, studentProfile.board),
    [subject, studentProfile.level, studentProfile.board]
  );
  const allSubtopics = useMemo(
    () => syllabus.flatMap((u) => u.subtopics),
    [syllabus]
  );

  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>(() =>
    allSubtopics.map((s) => s.id)
  );
  const [difficulty, setDifficulty] = useState<'mix' | TopicDifficulty>('mix');
  const [questionType, setQuestionType] = useState<QuestionTypeFilter>('all');
  const [specificConcept, setSpecificConcept] = useState(initialFocusTopic ?? '');
  const [durationMin, setDurationMin] = useState(15);

  const [activeQuestions, setActiveQuestions] = useState<TargetQuestionItem[]>([]);
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [selfMarks, setSelfMarks] = useState<Record<string, number>>({});
  const [smartFeedback, setSmartFeedback] = useState<Record<string, string>>({});
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setSelectedTopicIds(allSubtopics.map((s) => s.id));
  }, [allSubtopics]);

  useEffect(() => {
    if (initialFocusTopic) setSpecificConcept(initialFocusTopic);
  }, [initialFocusTopic]);

  useEffect(() => {
    if (!running || secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [running, secondsLeft]);

  const toggleSubtopic = (id: string) => {
    setSelectedTopicIds((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((x) => x !== id) : prev) : [...prev, id]
    );
  };

  const launchBankTest = () => {
    const picked: TargetQuestionItem[] = [];
    for (const st of allSubtopics) {
      if (!selectedTopicIds.includes(st.id)) continue;
      for (const q of st.questions) {
        if (difficulty !== 'mix' && q.difficulty !== difficulty) continue;
        picked.push({
          ...q,
          topic: st.title,
        });
      }
    }
    if (picked.length === 0) {
      // Fallback to all questions in selected subtopics
      for (const st of allSubtopics) {
        if (!selectedTopicIds.includes(st.id)) continue;
        for (const q of st.questions) picked.push({ ...q, topic: st.title });
      }
    }
    setActiveQuestions(picked);
    setAnswers({});
    setRevealed({});
    setSelfMarks({});
    setSmartFeedback({});
    setSubmitted(false);
    setSecondsLeft(durationMin * 60);
    setRunning(true);
    onNotify(`🎯 Target Test iniciado (${picked.length} preguntas · ${durationMin} min).`);
  };

  const generateSpecificQuestionsWithAI = async () => {
    if (!hasActiveAIKey(aiSettings)) {
      onNotify('Configura tu API Key en Ajustes → IA para generar preguntas específicas ilimitadas.');
      return;
    }
    setGenerating(true);
    try {
      const targetLang = resolveAiLanguageLabel(lang, customAiLanguage);
      const topicNames = allSubtopics
        .filter((s) => selectedTopicIds.includes(s.id))
        .map((s) => s.title)
        .join(', ');
      const focus = specificConcept.trim() || topicNames || subject;
      const typeLabel =
        questionType === 'calculation'
          ? 'cálculo numérico / demostración matemática'
          : questionType === 'explain'
            ? 'definición y explicación con command words (State / Explain / Evaluate)'
            : questionType === 'mcq'
              ? 'opción múltiple estilo Paper 1/2'
              : 'preguntas estructuradas oficiales de examen';

      const res = await callAIWithMeta(aiSettings, {
        enableWebSearch: true,
        targetLanguage: targetLang,
        prompt: `Eres examinador oficial de **${studentProfile.board} ${studentProfile.level} ${subject}**.
Genera 3 **preguntas específicas tipo examen oficial** enfocadas EXCLUSIVAMENTE en: **${focus}**.
Dificultad: **${difficulty === 'mix' ? 'Easy, Medium y Hard' : difficulty}**.
Tipo de pregunta: **${typeLabel}**.
Responde en **${targetLang}** devolviendo ÚNICAMENTE un JSON válido:
[{"topic":"${focus}","difficulty":"medium","marks":4,"questionMarkdown":"...","markSchemeMarkdown":"- **M1:** ...\\n- **A1:** ...","modelAnswerMarkdown":"..."}]`,
      });
      const cleaned = res.text.replace(/```json/gi, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(cleaned) as Array<{
        topic?: string;
        difficulty?: TopicDifficulty;
        marks?: number;
        questionMarkdown?: string;
        markSchemeMarkdown?: string;
        modelAnswerMarkdown?: string;
      }>;
      const built: TargetQuestionItem[] = parsed
        .filter((x) => x.questionMarkdown)
        .map((x) => ({
          id: uuidv4(),
          topic: String(x.topic || focus),
          difficulty: x.difficulty === 'easy' || x.difficulty === 'hard' ? x.difficulty : 'medium',
          marks: Number(x.marks) || 4,
          questionMarkdown: String(x.questionMarkdown),
          markSchemeMarkdown: String(x.markSchemeMarkdown || ''),
          modelAnswerMarkdown: String(x.modelAnswerMarkdown || ''),
        }));
      if (built.length > 0) {
        setActiveQuestions(built);
        setAnswers({});
        setRevealed({});
        setSelfMarks({});
        setSmartFeedback({});
        setSubmitted(false);
        setSecondsLeft(durationMin * 60);
        setRunning(true);
        onNotify(`✨ Target Test específico creado sobre "${focus}" (${built.length} preguntas).`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error generando preguntas específicas');
    } finally {
      setGenerating(false);
    }
  };

  const runSmartMark = async (q: TargetQuestionItem) => {
    const ans = (answers[q.id] ?? '').trim();
    if (!ans) {
      onNotify('Escribe tu respuesta antes de usar Smart Mark.');
      return;
    }
    if (!hasActiveAIKey(aiSettings)) {
      onNotify('Configura tu API Key en Ajustes → IA para usar Smart Mark.');
      return;
    }
    setMarkingId(q.id);
    try {
      const targetLang = resolveAiLanguageLabel(lang, customAiLanguage);
      const res = await callAIWithMeta(aiSettings, {
        targetLanguage: targetLang,
        prompt: `Actúa como Smart Mark de Save My Exams para **${studentProfile.board} ${studentProfile.level} ${subject}**.
Pregunta (${q.marks} marks): ${q.questionMarkdown}
Mark Scheme: ${q.markSchemeMarkdown}
Respuesta del alumno: ${ans}
Responde en **${targetLang}** con Markdown limpio: puntuación obtenida (\`X / ${q.marks}\`), qué marcas ganó/perdió y cómo mejorar para Full Marks.`,
      });
      setSmartFeedback((prev) => ({ ...prev, [q.id]: res.text }));
      setRevealed((prev) => ({ ...prev, [q.id]: true }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error en Smart Mark');
    } finally {
      setMarkingId(null);
    }
  };

  const finishAndSaveResults = async () => {
    setRunning(false);
    // Group marks by topic
    const byTopic = new Map<string, { earned: number; total: number }>();
    for (const q of activeQuestions) {
      const earned = selfMarks[q.id] ?? 0;
      const cur = byTopic.get(q.topic) ?? { earned: 0, total: 0 };
      cur.earned += Math.min(q.marks, Math.max(0, earned));
      cur.total += q.marks;
      byTopic.set(q.topic, cur);
    }
    for (const [topic, totals] of byTopic.entries()) {
      await onRecordTopicPerformance(subject, topic, totals.earned, totals.total);
    }
    setSubmitted(true);
    onNotify('📊 Resultados guardados en Strengths & Weaknesses.');
  };

  const totalMarks = activeQuestions.reduce((acc, q) => acc + q.marks, 0);
  const totalEarned = activeQuestions.reduce((acc, q) => acc + (selfMarks[q.id] ?? 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Target Test Builder */}
      <section className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <span className="badge-pill" style={{ background: 'rgba(124, 58, 237, 0.14)', color: '#7C3AED' }}>
              SAVE MY EXAMS PRO · TARGET TESTS
            </span>
            <h3 style={{ margin: '4px 0 0', fontSize: 16, fontWeight: 800 }}>
              🎯 Constructor de Preguntas Específicas ({subject} · {studentProfile.board})
            </h3>
          </div>
          {running && (
            <div className="exam-clock" style={{ color: secondsLeft < 120 ? 'var(--danger)' : 'var(--accent)' }}>
              <Timer size={14} style={{ display: 'inline', marginRight: 5 }} />
              {formatDuration(secondsLeft)}
            </div>
          )}
        </div>

        {/* Specific subtopics multi-select */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>1. Elige los subtemas específicos:</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {allSubtopics.map((st) => (
              <button
                key={st.id}
                type="button"
                className="pencil-badge"
                aria-pressed={selectedTopicIds.includes(st.id)}
                onClick={() => toggleSubtopic(st.id)}
              >
                {st.code} {st.title}
              </button>
            ))}
          </div>
        </div>

        {/* Filters row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
          <label className="field-label">
            Dificultad
            <select className="field-select" value={difficulty} onChange={(e) => setDifficulty(e.target.value as 'mix' | TopicDifficulty)}>
              <option value="mix">Mix (Easy + Medium + Hard)</option>
              <option value="easy">🟢 Solo Easy</option>
              <option value="medium">🟡 Solo Medium</option>
              <option value="hard">🔴 Solo Hard (A*)</option>
            </select>
          </label>
          <label className="field-label">
            Tipo de pregunta
            <select className="field-select" value={questionType} onChange={(e) => setQuestionType(e.target.value as QuestionTypeFilter)}>
              <option value="all">Todas</option>
              <option value="calculation">Cálculo / Demostración</option>
              <option value="explain">Definición / Explicación</option>
              <option value="structured">Estructurada oficial</option>
              <option value="mcq">Opción múltiple (MCQ)</option>
            </select>
          </label>
          <label className="field-label">
            Tiempo límite (min)
            <select className="field-select" value={durationMin} onChange={(e) => setDurationMin(Number(e.target.value))}>
              <option value={10}>10 min (Express)</option>
              <option value={15}>15 min</option>
              <option value={20}>20 min (Estándar)</option>
              <option value={30}>30 min (Intensivo)</option>
            </select>
          </label>
        </div>

        {/* Free-text specific micro-concept */}
        <label className="field-label">
          <span>2. ¿Quieres preguntar sobre un concepto o ejercicio muy específico? (opcional)</span>
          <input
            type="text"
            className="field-input"
            value={specificConcept}
            onChange={(e) => setSpecificConcept(e.target.value)}
            placeholder='ej. "solo Completing the Square", "solo Hydrogen Bonding", "solo Kepler’s Third Law"...'
          />
        </label>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn-primary" onClick={launchBankTest}>
            <Play size={14} /> Iniciar Target Test ahora
          </button>
          <button type="button" className="btn-secondary" disabled={generating} onClick={generateSpecificQuestionsWithAI}>
            <Sparkles size={14} style={{ color: '#7C3AED' }} />
            <span>{generating ? 'Generando preguntas específicas...' : 'Generar Preguntas Específicas con IA'}</span>
          </button>
          {activeQuestions.length > 0 && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setActiveQuestions([]);
                setRunning(false);
                setSubmitted(false);
              }}
            >
              <RotateCcw size={13} /> Reiniciar
            </button>
          )}
        </div>
      </section>

      {/* Active Target Test Questions */}
      {activeQuestions.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {activeQuestions.map((q, idx) => {
            const isRev = Boolean(revealed[q.id]);
            return (
              <article key={q.id} className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span className="badge-pill">
                      <Target size={11} /> Pregunta {idx + 1} · {q.topic}
                    </span>
                    <span className="badge-pill" style={{ background: 'var(--bg-muted)', color: 'var(--text-secondary)' }}>
                      {q.difficulty}
                    </span>
                  </div>
                  <span className="badge-pill">[{q.marks} marks]</span>
                </div>

                <MarkdownView content={q.questionMarkdown} />

                <textarea
                  className="field-textarea"
                  rows={3}
                  value={answers[q.id] ?? ''}
                  onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                  placeholder="Escribe tu respuesta paso a paso..."
                />

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ minHeight: 32, fontSize: 12 }}
                    onClick={() => setRevealed((p) => ({ ...p, [q.id]: !isRev }))}
                  >
                    {isRev ? <EyeOff size={13} /> : <Eye size={13} />}
                    <span>{isRev ? 'Ocultar Mark Scheme' : 'Ver Mark Scheme'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={markingId === q.id}
                    style={{ minHeight: 32, fontSize: 12 }}
                    onClick={() => runSmartMark(q)}
                  >
                    <Sparkles size={13} /> {markingId === q.id ? 'Evaluando...' : 'Smart Mark IA'}
                  </button>

                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, marginLeft: 'auto' }}>
                    <span>Marks logrados:</span>
                    <input
                      type="number"
                      min={0}
                      max={q.marks}
                      className="field-input"
                      style={{ width: 62, padding: '4px 8px', fontSize: 13 }}
                      value={selfMarks[q.id] ?? 0}
                      onChange={(e) => setSelfMarks((p) => ({ ...p, [q.id]: Math.min(q.marks, Math.max(0, Number(e.target.value) || 0)) }))}
                    />
                    <span>/ {q.marks}</span>
                  </label>
                </div>

                {isRev && (
                  <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}>
                    <strong style={{ fontSize: 12.5, color: '#15803D' }}>✅ Mark Scheme</strong>
                    <MarkdownView content={q.markSchemeMarkdown} />
                    <strong style={{ fontSize: 12.5, color: 'var(--accent)', display: 'block', marginTop: 6 }}>📘 Respuesta Modelo</strong>
                    <MarkdownView content={q.modelAnswerMarkdown} />
                  </div>
                )}

                {smartFeedback[q.id] && (
                  <div style={{ padding: 10, borderRadius: 10, background: 'var(--accent-soft)', border: '1px solid var(--accent)' }}>
                    <strong style={{ fontSize: 12.5, color: 'var(--accent)' }}>✨ Smart Mark Feedback</strong>
                    <MarkdownView content={smartFeedback[q.id]} />
                  </div>
                )}
              </article>
            );
          })}

          <div className="hub-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <strong>Puntuación del Target Test: {totalEarned} / {totalMarks} marks ({totalMarks ? Math.round((totalEarned / totalMarks) * 100) : 0}%)</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Al guardar, tu rendimiento se refleja automáticamente en <strong>Strengths &amp; Weaknesses</strong>.
              </div>
            </div>
            <button type="button" className="btn-primary" onClick={finishAndSaveResults}>
              <CheckCircle2 size={15} /> {submitted ? '✓ Guardado en Strengths & Weaknesses' : 'Terminar y guardar rendimiento'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
