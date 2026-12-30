import { useState } from 'react';
import {
  Bookmark,
  Brain,
  Camera,
  CheckCircle2,
  Flame,
  Heart,
  Layers,
  Mic,
  PenTool,
  Plus,
  Sparkles,
  Trophy,
  Upload,
  Volume2,
  Wand2,
  XCircle,
  Youtube,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type {
  AISettings,
  Flashcard,
  KnowCard,
  Language,
  QuizSet,
  StudentProfile,
  StudyGamification,
} from '../../types/models';
import { resolveAiLanguageLabel } from '../../i18n/translations';
import {
  buildKnowieTutorPrompt,
  buildQuizGeneratorPrompt,
  computeLevelFromXp,
  predictGradeFromScore,
} from '../../engine/knowunityEngine';
import { inspectPdfBuffer } from '../../engine/pdfService';
import { callAIWithMeta, generateFlashcardsWithAI, hasActiveAIKey } from '../../services/aiClient';
import { MarkdownView, markdownToPlainText } from '../common/MarkdownView';
import { KnowunityWhiteboard } from './KnowunityWhiteboard';

interface KnowunityViewProps {
  lang: Language;
  customAiLanguage?: string;
  studentProfile: StudentProfile;
  gamification: StudyGamification;
  aiSettings: AISettings;
  applePencilOnly: boolean;
  quizzes: QuizSet[];
  knows: KnowCard[];
  onSaveQuiz: (quiz: QuizSet) => Promise<void>;
  onSaveKnow: (know: KnowCard) => Promise<void>;
  onCreateDeckFromAI: (title: string, cards: Array<Pick<Flashcard, 'frontText' | 'backText'>>) => Promise<void>;
  onAwardXp: (xp: number, quizDone?: boolean) => Promise<void>;
  onNotify: (msg: string) => void;
}

type KnowunityTab = 'quizzes' | 'whiteboard' | 'knowie' | 'converter' | 'knows';

export function KnowunityView({
  lang,
  customAiLanguage,
  studentProfile,
  gamification,
  aiSettings,
  applePencilOnly,
  quizzes,
  knows,
  onSaveQuiz,
  onSaveKnow,
  onCreateDeckFromAI,
  onAwardXp,
  onNotify,
}: KnowunityViewProps) {
  const [tab, setTab] = useState<KnowunityTab>('quizzes');
  const levelInfo = computeLevelFromXp(gamification.xp);
  const subjects = studentProfile.subjects.length ? studentProfile.subjects : ['Mathematics', 'Chemistry', 'Physics', 'Biology'];

  // Quizzes state
  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [newQuizTopic, setNewQuizTopic] = useState('');
  const [newQuizSubject, setNewQuizSubject] = useState(subjects[0]);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);

  // Knowie Tutor state (Step-by-step / Direct / Voice Recall + Photo Scan)
  const [knowieMode, setKnowieMode] = useState<'step-by-step' | 'direct' | 'voice-recall'>('step-by-step');
  const [knowieInput, setKnowieInput] = useState('');
  const [knowiePhoto, setKnowiePhoto] = useState<string | undefined>();
  const [knowieReply, setKnowieReply] = useState('');
  const [knowieLoading, setKnowieLoading] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);

  // Instant Converter Pro (PDF / Photo / Text / YouTube URL -> Summary / Quiz / Flashcards)
  const [convText, setConvText] = useState('');
  const [convYoutubeUrl, setConvYoutubeUrl] = useState('');
  const [convPhoto, setConvPhoto] = useState<string | undefined>();
  const [convResult, setConvResult] = useState('');
  const [convLoading, setConvLoading] = useState(false);

  // Knows feed
  const [knowSubjectFilter, setKnowSubjectFilter] = useState<string>('ALL');
  const [selectedKnow, setSelectedKnow] = useState<KnowCard | null>(knows[0] ?? null);
  const [showNewKnow, setShowNewKnow] = useState(false);
  const [newKnowTitle, setNewKnowTitle] = useState('');
  const [newKnowSubject, setNewKnowSubject] = useState(subjects[0]);
  const [newKnowBody, setNewKnowBody] = useState('');

  const activeQuiz = quizzes.find((q) => q.id === activeQuizId) ?? null;

  const startQuiz = (quiz: QuizSet) => {
    setActiveQuizId(quiz.id);
    setQIdx(0);
    setSelectedOpt(null);
    setScore(0);
    setQuizFinished(false);
  };

  const handleAnswerOption = (optIndex: number) => {
    if (selectedOpt !== null || !activeQuiz) return;
    setSelectedOpt(optIndex);
    if (optIndex === activeQuiz.questions[qIdx].correctIndex) {
      setScore((s) => s + 1);
    }
  };

  const handleNextQuestion = async () => {
    if (!activeQuiz) return;
    if (qIdx + 1 < activeQuiz.questions.length) {
      setQIdx((i) => i + 1);
      setSelectedOpt(null);
    } else {
      const pct = Math.round((score / activeQuiz.questions.length) * 100);
      setQuizFinished(true);
      await onSaveQuiz({
        ...activeQuiz,
        bestScorePct: Math.max(activeQuiz.bestScorePct ?? 0, pct),
      });
      await onAwardXp(40, true);
      onNotify(`🎉 Quiz completado (${pct}%) · +40 XP ganados!`);
    }
  };

  const handleGenerateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuizTopic.trim()) return;
    if (!hasActiveAIKey(aiSettings)) {
      onNotify('Configura tu API Key en Ajustes → IA para generar quizzes ilimitados.');
      return;
    }
    setGeneratingQuiz(true);
    try {
      const targetLang = resolveAiLanguageLabel(lang, customAiLanguage);
      const prompt = buildQuizGeneratorPrompt(
        studentProfile.level,
        studentProfile.board,
        newQuizSubject,
        newQuizTopic,
        targetLang
      );
      const res = await callAIWithMeta(aiSettings, { prompt, enableWebSearch: true, targetLanguage: targetLang });
      const cleaned = res.text.replace(/```json/gi, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(cleaned) as Array<{
        question: string;
        options: string[];
        correctIndex: number;
        explanation: string;
      }>;
      const quiz: QuizSet = {
        id: uuidv4(),
        title: `${newQuizSubject}: ${newQuizTopic}`,
        subject: newQuizSubject,
        level: studentProfile.level,
        board: studentProfile.board,
        createdAt: Date.now(),
        questions: parsed.slice(0, 6).map((q) => ({
          id: uuidv4(),
          question: String(q.question),
          options: Array.isArray(q.options) ? q.options.map(String) : ['A', 'B', 'C', 'D'],
          correctIndex: Number(q.correctIndex) || 0,
          explanation: String(q.explanation || ''),
        })),
      };
      await onSaveQuiz(quiz);
      setNewQuizTopic('');
      startQuiz(quiz);
      onNotify('✨ Quiz generado con IA listo para jugar.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error al generar quiz');
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const readImageFile = (file: File | undefined, cb: (dataUrl: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') cb(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleRunKnowie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!knowieInput.trim() && !knowiePhoto) return;
    if (!hasActiveAIKey(aiSettings)) {
      onNotify('Configura tu API Key en Ajustes → IA para chatear con Knowie Pro.');
      return;
    }
    setKnowieLoading(true);
    try {
      const targetLang = resolveAiLanguageLabel(lang, customAiLanguage);
      const prompt = buildKnowieTutorPrompt(
        knowieMode,
        studentProfile.level,
        studentProfile.board,
        subjects[0],
        knowieInput.trim() || 'Resuelve paso a paso el ejercicio de esta foto.',
        targetLang
      );
      const res = await callAIWithMeta(aiSettings, {
        prompt,
        imageDataUrl: knowiePhoto,
        enableWebSearch: true,
        targetLanguage: targetLang,
      });
      setKnowieReply(res.text);
      await onAwardXp(15);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error en Knowie');
    } finally {
      setKnowieLoading(false);
    }
  };

  const startVoiceRecall = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void }; webkitSpeechRecognition?: new () => { lang: string; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void } }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void } }).webkitSpeechRecognition;
    if (!SpeechRec) {
      onNotify('Reconocimiento de voz no disponible en este navegador; escribe tu explicación.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = document.documentElement.lang || 'es-ES';
    setKnowieMode('voice-recall');
    setVoiceListening(true);
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) setKnowieInput(transcript);
    };
    rec.onend = () => setVoiceListening(false);
    rec.start();
  };

  const handleConverterPdf = async (file: File | undefined) => {
    if (!file) return;
    const buf = await file.arrayBuffer();
    const meta = await inspectPdfBuffer(buf);
    const extracted = meta.pages.map((p, i) => `--- Pág ${i + 1} ---\n${p.text}`).join('\n');
    setConvText(extracted.slice(0, 10000));
    onNotify(`PDF leído (${meta.pages.length} págs.) listo para convertir.`);
  };

  const handleRunConverter = async (target: 'summary' | 'quiz' | 'flashcards') => {
    const sourceText = [
      convYoutubeUrl.trim() ? `Video de YouTube a analizar: ${convYoutubeUrl.trim()}` : '',
      convText.trim(),
    ]
      .filter(Boolean)
      .join('\n\n');
    if (!sourceText && !convPhoto) {
      onNotify('Sube un PDF/foto, pega apuntes o un enlace de YouTube primero.');
      return;
    }
    if (!hasActiveAIKey(aiSettings)) {
      onNotify('Configura tu API Key en Ajustes → IA para usar el Conversor Pro.');
      return;
    }
    setConvLoading(true);
    try {
      const targetLang = resolveAiLanguageLabel(lang, customAiLanguage);
      if (target === 'flashcards') {
        const cards = await generateFlashcardsWithAI(aiSettings, sourceText, convPhoto);
        await onCreateDeckFromAI(`Knowunity Pro · ${subjects[0]}`, cards);
        await onAwardXp(30);
        setConvResult(`**¡Listo!** Se generaron **${cards.length} flashcards** en *Sets de Estudio* (+30 XP).`);
      } else if (target === 'quiz') {
        const res = await callAIWithMeta(aiSettings, {
          contextText: sourceText,
          imageDataUrl: convPhoto,
          enableWebSearch: Boolean(convYoutubeUrl.trim()),
          targetLanguage: targetLang,
          prompt: `Convierte este material en un Quiz de 4 preguntas (opción múltiple A/B/C/D) en **${targetLang}**. Devuelve SOLO JSON: [{"question":"...","options":["...","...","...","..."],"correctIndex":0,"explanation":"..."}]`,
        });
        const cleaned = res.text.replace(/```json/gi, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(cleaned) as Array<{ question: string; options: string[]; correctIndex: number; explanation: string }>;
        const q: QuizSet = {
          id: uuidv4(),
          title: convYoutubeUrl.trim() ? 'Quiz desde YouTube (Pro)' : 'Quiz desde Material (Pro)',
          subject: subjects[0],
          level: studentProfile.level,
          board: studentProfile.board,
          createdAt: Date.now(),
          questions: parsed.slice(0, 6).map((x) => ({
            id: uuidv4(),
            question: String(x.question),
            options: x.options.map(String),
            correctIndex: Number(x.correctIndex) || 0,
            explanation: String(x.explanation || ''),
          })),
        };
        await onSaveQuiz(q);
        await onAwardXp(30);
        setTab('quizzes');
        startQuiz(q);
      } else {
        const res = await callAIWithMeta(aiSettings, {
          contextText: sourceText,
          imageDataUrl: convPhoto,
          enableWebSearch: Boolean(convYoutubeUrl.trim()),
          targetLanguage: targetLang,
          prompt: `Convierte este material en un **Resumen estructurado estilo Knowunity Pro** en **${targetLang}** con negritas, esquema e ideas clave de examen.`,
        });
        setConvResult(res.text);
        await onAwardXp(20);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error al convertir');
    } finally {
      setConvLoading(false);
    }
  };

  const handleCreateKnow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKnowTitle.trim()) return;
    const card: KnowCard = {
      id: uuidv4(),
      title: newKnowTitle.trim(),
      author: 'Tú (Knower)',
      subject: newKnowSubject,
      level: studentProfile.level,
      tags: [studentProfile.board, studentProfile.level],
      contentMarkdown: newKnowBody.trim() || `### ${newKnowTitle.trim()}\n- **Concepto clave:** Añade tus notas aquí.`,
      likes: 1,
      saved: true,
      isTopNote: true,
      createdAt: Date.now(),
    };
    await onSaveKnow(card);
    await onAwardXp(25);
    setSelectedKnow(card);
    setNewKnowTitle('');
    setNewKnowBody('');
    setShowNewKnow(false);
    onNotify('📚 Know publicado en tu biblioteca (+25 XP).');
  };

  const visibleKnows = knows.filter(
    (k) => knowSubjectFilter === 'ALL' || k.subject.toLowerCase() === knowSubjectFilter.toLowerCase()
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Gamification & Knowunity Pro Header */}
      <section
        className="hub-card"
        style={{
          background: 'linear-gradient(135deg, rgba(124, 58, 237, 0.14), var(--bg-surface))',
          borderColor: '#7C3AED',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="badge-pill" style={{ background: '#7C3AED', color: '#FFFFFF' }}>
              KNOWUNITY PRO · UNLOCKED
            </span>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
              {studentProfile.level} · {studentProfile.board}
            </span>
          </div>
          <h2 style={{ margin: '4px 0 2px', fontSize: 18, fontWeight: 800 }}>
            Nivel {levelInfo.level} · {levelInfo.title}
          </h2>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP para el siguiente nivel · Sin anuncios ni límites
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="hub-stat-card" style={{ padding: '8px 14px', minWidth: 100 }}>
            <div className="hub-stat-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <Flame size={13} style={{ color: '#EA580C' }} /> Racha
            </div>
            <div className="hub-stat-value" style={{ fontSize: 18, color: '#EA580C' }}>
              {gamification.streakDays} {gamification.streakDays === 1 ? 'día' : 'días'}
            </div>
          </div>
          <div className="hub-stat-card" style={{ padding: '8px 14px', minWidth: 100 }}>
            <div className="hub-stat-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <Trophy size={13} style={{ color: '#7C3AED' }} /> XP Total
            </div>
            <div className="hub-stat-value" style={{ fontSize: 18, color: '#7C3AED' }}>
              {gamification.xp} XP
            </div>
          </div>
        </div>
      </section>

      {/* 5 Knowunity Pro Tabs */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" className={tab === 'quizzes' ? 'btn-primary' : 'btn-secondary'} onClick={() => setTab('quizzes')} style={{ minHeight: 36, fontSize: 13 }}>
          <Brain size={15} /> Quizzes ({quizzes.length})
        </button>
        <button type="button" className={tab === 'whiteboard' ? 'btn-primary' : 'btn-secondary'} onClick={() => setTab('whiteboard')} style={{ minHeight: 36, fontSize: 13 }}>
          <PenTool size={15} /> Pizarra IA Pro
        </button>
        <button type="button" className={tab === 'knowie' ? 'btn-primary' : 'btn-secondary'} onClick={() => setTab('knowie')} style={{ minHeight: 36, fontSize: 13 }}>
          <Camera size={15} /> Knowie · Foto &amp; Voz
        </button>
        <button type="button" className={tab === 'converter' ? 'btn-primary' : 'btn-secondary'} onClick={() => setTab('converter')} style={{ minHeight: 36, fontSize: 13 }}>
          <Wand2 size={15} /> Conversor Pro
        </button>
        <button type="button" className={tab === 'knows' ? 'btn-primary' : 'btn-secondary'} onClick={() => setTab('knows')} style={{ minHeight: 36, fontSize: 13 }}>
          <Bookmark size={15} /> Top Knows ({knows.length})
        </button>
      </div>

      {/* TAB 1: INTERACTIVE QUIZZES */}
      {tab === 'quizzes' && (
        activeQuiz ? (
          <section className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span className="badge-pill">{activeQuiz.subject} · {activeQuiz.level}</span>
                <h3 style={{ margin: '4px 0 0', fontSize: 17, fontWeight: 800 }}>{activeQuiz.title}</h3>
              </div>
              <button type="button" className="btn-secondary" onClick={() => setActiveQuizId(null)}>
                Volver a Quizzes
              </button>
            </div>

            {quizFinished ? (
              (() => {
                const pct = Math.round((score / activeQuiz.questions.length) * 100);
                const pred = predictGradeFromScore(pct);
                return (
                  <div style={{ padding: 20, borderRadius: 14, background: 'var(--bg-app)', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                    <div style={{ fontSize: 40 }}>🏆</div>
                    <h2 style={{ margin: 0 }}>¡Quiz Completado! {score} / {activeQuiz.questions.length} ({pct}%)</h2>
                    <div className="badge-pill" style={{ fontSize: 14, padding: '6px 14px', color: pred.color, background: 'var(--bg-surface)', border: `1.5px solid ${pred.color}` }}>
                      Nota predicha: {pred.grade} · {pred.label}
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                      <button type="button" className="btn-primary" onClick={() => startQuiz(activeQuiz)}>Repetir Quiz</button>
                      <button type="button" className="btn-secondary" onClick={() => setActiveQuizId(null)}>Ver todos</button>
                    </div>
                  </div>
                );
              })()
            ) : (
              (() => {
                const q = activeQuiz.questions[qIdx];
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                      Pregunta {qIdx + 1} de {activeQuiz.questions.length} · Aciertos: {score}
                    </div>
                    <div style={{ fontSize: 15.5, fontWeight: 700 }}>{q.question}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {q.options.map((opt, idx) => {
                        const isPicked = selectedOpt === idx;
                        const isRight = idx === q.correctIndex;
                        let borderColor: string | undefined;
                        let bg: string | undefined;
                        if (selectedOpt !== null) {
                          if (isRight) {
                            borderColor = '#16A34A';
                            bg = 'rgba(22, 163, 74, 0.14)';
                          } else if (isPicked) {
                            borderColor = '#DC2626';
                            bg = 'rgba(220, 38, 38, 0.14)';
                          }
                        }
                        return (
                          <button
                            key={idx}
                            type="button"
                            className="hub-card"
                            onClick={() => handleAnswerOption(idx)}
                            style={{
                              textAlign: 'left',
                              cursor: selectedOpt === null ? 'pointer' : 'default',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 10,
                              borderColor,
                              background: bg,
                              padding: '10px 14px',
                            }}
                          >
                            <strong>{String.fromCharCode(65 + idx)}.</strong>
                            <span style={{ flex: 1 }}>{opt}</span>
                            {selectedOpt !== null && isRight && <CheckCircle2 size={18} style={{ color: '#16A34A' }} />}
                            {selectedOpt !== null && isPicked && !isRight && <XCircle size={18} style={{ color: '#DC2626' }} />}
                          </button>
                        );
                      })}
                    </div>

                    {selectedOpt !== null && (
                      <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}>
                        <MarkdownView content={q.explanation} />
                        <button type="button" className="btn-primary" style={{ marginTop: 10 }} onClick={handleNextQuestion}>
                          {qIdx + 1 < activeQuiz.questions.length ? 'Siguiente pregunta →' : 'Ver resultado y nota predicha'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </section>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <form onSubmit={handleGenerateQuiz} className="hub-card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="field-select" value={newQuizSubject} onChange={(e) => setNewQuizSubject(e.target.value)} style={{ minWidth: 140 }}>
                {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <input
                type="text"
                className="field-input"
                style={{ flex: '1 1 220px' }}
                value={newQuizTopic}
                onChange={(e) => setNewQuizTopic(e.target.value)}
                placeholder="Tema para generar Quiz A/B/C/D con IA (ej. Organic Alkenes, Differentiation)..."
              />
              <button type="submit" className="btn-primary" disabled={generatingQuiz}>
                <Sparkles size={14} /> {generatingQuiz ? 'Generando...' : 'Generar Quiz IA'}
              </button>
            </form>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 12 }}>
              {quizzes.map((q) => (
                <article key={q.id} className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                    <span className="badge-pill">{q.subject} · {q.level}</span>
                    {q.bestScorePct !== undefined && (
                      <span className="badge-pill" style={{ background: 'rgba(22,163,74,0.14)', color: '#15803D' }}>
                        Mejor: {q.bestScorePct}%
                      </span>
                    )}
                  </div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>{q.title}</h3>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {q.questions.length} preguntas · {q.board} · +40 XP
                  </div>
                  <button type="button" className="btn-primary" style={{ marginTop: 'auto', minHeight: 34 }} onClick={() => startQuiz(q)}>
                    Jugar Quiz ahora
                  </button>
                </article>
              ))}
            </div>
          </div>
        )
      )}

      {/* TAB 2: PRO INTERACTIVE AI WHITEBOARD */}
      {tab === 'whiteboard' && (
        <KnowunityWhiteboard
          lang={lang}
          customAiLanguage={customAiLanguage}
          studentProfile={studentProfile}
          aiSettings={aiSettings}
          applePencilOnly={applePencilOnly}
          onAwardXp={(xp) => {
            onAwardXp(xp);
          }}
          onNotify={onNotify}
        />
      )}

      {/* TAB 3: KNOWIE PRO (PHOTO SCANNER + STEP-BY-STEP / DIRECT + VOICE RECALL) */}
      {tab === 'knowie' && (
        <div className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <strong style={{ fontSize: 14.5, marginRight: 6 }}>Modo Knowie Pro:</strong>
            <button type="button" className="pencil-badge" aria-pressed={knowieMode === 'step-by-step'} onClick={() => setKnowieMode('step-by-step')}>
              Paso a paso
            </button>
            <button type="button" className="pencil-badge" aria-pressed={knowieMode === 'direct'} onClick={() => setKnowieMode('direct')}>
              Respuesta directa
            </button>
            <button type="button" className="pencil-badge" aria-pressed={knowieMode === 'voice-recall'} onClick={() => setKnowieMode('voice-recall')}>
              🎤 Voice Recall
            </button>
          </div>

          <form onSubmit={handleRunKnowie} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <label className="btn-secondary" style={{ cursor: 'pointer', minHeight: 36 }}>
                <Camera size={15} />
                <span>{knowiePhoto ? 'Foto cargada ✓' : 'Escanear foto de ejercicio'}</span>
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => readImageFile(e.target.files?.[0], setKnowiePhoto)} />
              </label>
              <button type="button" className={voiceListening ? 'btn-danger' : 'btn-secondary'} onClick={startVoiceRecall} style={{ minHeight: 36 }}>
                <Mic size={15} /> {voiceListening ? 'Escuchando...' : 'Hablar (Voice Recall)'}
              </button>
            </div>

            {knowiePhoto && (
              <img src={knowiePhoto} alt="Ejercicio escaneado" style={{ maxHeight: 180, alignSelf: 'flex-start', borderRadius: 10, border: '1px solid var(--border-subtle)' }} />
            )}

            <textarea
              className="field-textarea"
              rows={3}
              value={knowieInput}
              onChange={(e) => setKnowieInput(e.target.value)}
              placeholder={
                knowieMode === 'voice-recall'
                  ? 'Explica un concepto de memoria (hablando o escribiendo) y Knowie evaluará qué acertaste...'
                  : 'Escribe tu duda o sube la foto de un ejercicio de Maths, Physics, Chemistry...'
              }
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn-primary" disabled={knowieLoading}>
                <Sparkles size={15} /> {knowieLoading ? 'Pensando...' : 'Preguntar a Knowie Pro'}
              </button>
              {knowieReply && typeof window !== 'undefined' && 'speechSynthesis' in window && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    window.speechSynthesis.cancel();
                    const u = new SpeechSynthesisUtterance(markdownToPlainText(knowieReply));
                    u.lang = document.documentElement.lang || 'es-ES';
                    window.speechSynthesis.speak(u);
                  }}
                >
                  <Volume2 size={15} /> Escuchar respuesta
                </button>
              )}
            </div>
          </form>

          {knowieReply && (
            <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}>
              <MarkdownView content={knowieReply} />
            </div>
          )}
        </div>
      )}

      {/* TAB 4: INSTANT CONVERTER PRO (PDF / PHOTO / YOUTUBE / TEXT -> SUMMARY, QUIZ, FLASHCARDS) */}
      {tab === 'converter' && (
        <div className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <strong style={{ fontSize: 15 }}>⚡ Conversor Instantáneo Pro (PDF, Foto, YouTube o Apuntes)</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
            <label className="btn-secondary" style={{ cursor: 'pointer', justifyContent: 'center', minHeight: 40 }}>
              <Upload size={15} /> Subir PDF de clase
              <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => handleConverterPdf(e.target.files?.[0])} />
            </label>
            <label className="btn-secondary" style={{ cursor: 'pointer', justifyContent: 'center', minHeight: 40 }}>
              <Camera size={15} /> {convPhoto ? 'Foto lista ✓' : 'Subir foto de apuntes'}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => readImageFile(e.target.files?.[0], setConvPhoto)} />
            </label>
          </div>
          <label className="field-label">
            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Youtube size={15} style={{ color: '#DC2626' }} /> Enlace de video de YouTube (opcional)</span>
            <input type="url" className="field-input" value={convYoutubeUrl} onChange={(e) => setConvYoutubeUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
          </label>
          <textarea
            className="field-textarea"
            rows={4}
            value={convText}
            onChange={(e) => setConvText(e.target.value)}
            placeholder="O pega aquí tus apuntes, diapositivas o texto de estudio..."
          />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" disabled={convLoading} onClick={() => handleRunConverter('summary')}>
              <Sparkles size={14} /> Convertir en Resumen
            </button>
            <button type="button" className="btn-secondary" disabled={convLoading} onClick={() => handleRunConverter('quiz')}>
              <Brain size={14} /> Convertir en Quiz A/B/C/D
            </button>
            <button type="button" className="btn-secondary" disabled={convLoading} onClick={() => handleRunConverter('flashcards')}>
              <Layers size={14} /> Convertir en Flashcards
            </button>
          </div>
          {convResult && (
            <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-app)', border: '1px solid var(--border-subtle)' }}>
              <MarkdownView content={convResult} />
            </div>
          )}
        </div>
      )}

      {/* TAB 5: TOP KNOWS FEED */}
      {tab === 'knows' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="pencil-badge" aria-pressed={knowSubjectFilter === 'ALL'} onClick={() => setKnowSubjectFilter('ALL')}>Todos</button>
              {subjects.map((s) => (
                <button key={s} type="button" className="pencil-badge" aria-pressed={knowSubjectFilter === s} onClick={() => setKnowSubjectFilter(s)}>{s}</button>
              ))}
            </div>
            <button type="button" className="btn-primary" onClick={() => setShowNewKnow((v) => !v)} style={{ minHeight: 34 }}>
              <Plus size={14} /> Publicar Know
            </button>
          </div>

          {showNewKnow && (
            <form onSubmit={handleCreateKnow} className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 }}>
                <input className="field-input" value={newKnowTitle} onChange={(e) => setNewKnowTitle(e.target.value)} placeholder="Título de tu Know (ej. Resumen Organic Chemistry A*)" required />
                <select className="field-select" value={newKnowSubject} onChange={(e) => setNewKnowSubject(e.target.value)}>
                  {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <textarea className="field-textarea" rows={3} value={newKnowBody} onChange={(e) => setNewKnowBody(e.target.value)} placeholder="Contenido en Markdown (**negritas**, fórmulas, pasos)..." />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setShowNewKnow(false)}>Cancelar</button>
                <button type="submit" className="btn-primary">Guardar Know (+25 XP)</button>
              </div>
            </form>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {visibleKnows.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className="hub-card"
                  onClick={() => setSelectedKnow(k)}
                  style={{
                    textAlign: 'left',
                    cursor: 'pointer',
                    borderColor: selectedKnow?.id === k.id ? '#7C3AED' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
                    <span className="badge-pill">{k.subject} · {k.level}</span>
                    {k.isTopNote && <span style={{ fontSize: 11, fontWeight: 700, color: '#7C3AED' }}>★ Top Note</span>}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{k.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)', marginTop: 4 }}>
                    {k.author} · ❤️ {k.likes}
                  </div>
                </button>
              ))}
            </div>

            {selectedKnow && (
              <article className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <span className="badge-pill">{selectedKnow.subject} · {selectedKnow.level}</span>
                    <h2 style={{ margin: '6px 0 2px', fontSize: 18, fontWeight: 800 }}>{selectedKnow.title}</h2>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{selectedKnow.author}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ minHeight: 32, fontSize: 12 }}
                      onClick={() => {
                        const updated = { ...selectedKnow, likes: selectedKnow.likes + 1 };
                        setSelectedKnow(updated);
                        onSaveKnow(updated);
                      }}
                    >
                      <Heart size={13} /> {selectedKnow.likes}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      aria-pressed={selectedKnow.saved}
                      style={{ minHeight: 32, fontSize: 12 }}
                      onClick={() => {
                        const updated = { ...selectedKnow, saved: !selectedKnow.saved };
                        setSelectedKnow(updated);
                        onSaveKnow(updated);
                      }}
                    >
                      <Bookmark size={13} /> {selectedKnow.saved ? 'Guardado' : 'Guardar'}
                    </button>
                  </div>
                </div>
                <MarkdownView content={selectedKnow.contentMarkdown} />
              </article>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
