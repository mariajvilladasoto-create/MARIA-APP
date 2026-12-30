import { useEffect, useRef, useState } from 'react';
import { Award, ExternalLink, FilePlus2, Globe, Search, Settings, Sparkles, X } from 'lucide-react';
import type {
  AISettings,
  AISource,
  ExamMasteryRating,
  ExamMedalTier,
  ExamMetadata,
  Language,
} from '../../types/models';
import { resolveAiLanguageLabel, t } from '../../i18n/translations';
import {
  buildMarkSchemeGradingPrompt,
  calculateExamMedal,
  formatDuration,
  masteryInfo,
  medalInfo,
} from '../../engine/examEngine';
import { callAIWithMeta, hasActiveAIKey } from '../../services/aiClient';
import { attachDialogLightDismiss } from '../../utils/dialogHelpers';
import { MarkdownView, markdownToPlainText } from '../common/MarkdownView';

interface ExamGradingModalProps {
  open: boolean;
  lang: Language;
  customAiLanguage?: string;
  aiSettings: AISettings;
  examMeta: ExamMetadata;
  sessionResult: {
    mode: 'exam' | 'practice';
    elapsedSeconds: number;
    targetSeconds: number;
  } | null;
  onCaptureExamContext: () => Promise<{
    studentText: string;
    pageImages: string[];
    attachedMarkSchemeText?: string;
  }>;
  onSaveAttempt: (payload: {
    mode: 'exam' | 'practice';
    elapsedSeconds: number;
    targetSeconds: number;
    medal: ExamMedalTier;
    mastery: ExamMasteryRating;
    feedbackMarkdown?: string;
    sources?: AISource[];
  }) => void;
  onInsertFeedbackToPage: (plainText: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export function ExamGradingModal({
  open,
  lang,
  customAiLanguage,
  aiSettings,
  examMeta,
  sessionResult,
  onCaptureExamContext,
  onSaveAttempt,
  onInsertFeedbackToPage,
  onOpenSettings,
  onClose,
}: ExamGradingModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mastery, setMastery] = useState<ExamMasteryRating>(examMeta.mastery ?? 'regular');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string>('');
  const [sources, setSources] = useState<AISource[]>([]);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [saved, setSaved] = useState(false);

  const mode = sessionResult?.mode ?? 'exam';
  const elapsedSeconds = sessionResult?.elapsedSeconds ?? 0;
  const targetSeconds = sessionResult?.targetSeconds ?? (examMeta.durationMinutes || 60) * 60;
  const earnedMedal = calculateExamMedal(mode, elapsedSeconds, targetSeconds);
  const mInfo = medalInfo(earnedMedal);
  const keyReady = hasActiveAIKey(aiSettings);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      setMastery(examMeta.mastery ?? 'regular');
      setFeedback(examMeta.attempts[examMeta.attempts.length - 1]?.markSchemeFeedbackMarkdown ?? '');
      setSources(examMeta.attempts[examMeta.attempts.length - 1]?.sources ?? []);
      setErrorMsg('');
      setSaved(false);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, examMeta]);

  useEffect(() => attachDialogLightDismiss(ref.current), []);

  const runMarkSchemeGrading = async () => {
    if (!keyReady) {
      setErrorMsg('Configura tu API Key de Gemini u OpenAI en Ajustes → IA para buscar el Mark Scheme y corregir automáticamente.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const ctx = await onCaptureExamContext();
      const targetLang = resolveAiLanguageLabel(lang, customAiLanguage);
      const prompt = buildMarkSchemeGradingPrompt(
        examMeta,
        ctx.studentText,
        ctx.attachedMarkSchemeText,
        targetLang
      );
      const res = await callAIWithMeta(aiSettings, {
        prompt,
        imageDataUrl: ctx.pageImages[0],
        extraImageDataUrls: ctx.pageImages.slice(1, 4),
        enableWebSearch: !ctx.attachedMarkSchemeText,
        targetLanguage: targetLang,
      });
      setFeedback(res.text);
      setSources(res.sources);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = () => {
    onSaveAttempt({
      mode,
      elapsedSeconds,
      targetSeconds,
      medal: earnedMedal,
      mastery,
      feedbackMarkdown: feedback || undefined,
      sources,
    });
    setSaved(true);
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="exam-grade-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
      style={{ width: 'min(760px, 95vw)' }}
    >
      <div className="dialog-header">
        <h1 id="exam-grade-title">Resultado del Examen y Mark Scheme</h1>
        <button type="button" className="tool-btn" onClick={onClose} aria-label={t(lang, 'close')}>
          <X size={18} />
        </button>
      </div>

      <div className="dialog-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Medal Celebration Card */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: 16,
            borderRadius: 14,
            background: 'var(--accent-soft)',
            border: '1px solid var(--accent)',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ fontSize: 42, lineHeight: 1 }}>{mInfo.emoji}</div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: mInfo.color }}>{mInfo.label}</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              Tiempo empleado: <strong>{formatDuration(elapsedSeconds)}</strong> · Tiempo oficial:{' '}
              <strong>{formatDuration(targetSeconds)}</strong> · Modo:{' '}
              <strong>{mode === 'exam' ? t(lang, 'examModeTimer') : t(lang, 'examModeStopwatch')}</strong>
            </div>
          </div>
          <Award size={26} style={{ color: mInfo.color }} />
        </div>

        {/* Mastery Classification */}
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 8 }}>
            ¿Cómo te fue en este examen? (se clasificará en Exámenes Hechos)
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(['mastered', 'regular', 'struggled'] as ExamMasteryRating[]).map((r) => {
              const info = masteryInfo(r);
              const selected = mastery === r;
              return (
                <button
                  key={r}
                  type="button"
                  className="btn-secondary"
                  aria-pressed={selected}
                  onClick={() => setMastery(r)}
                  style={{
                    flex: '1 1 150px',
                    background: selected ? info.bg : undefined,
                    borderColor: selected ? info.color : undefined,
                    color: selected ? info.color : undefined,
                    fontWeight: selected ? 700 : 600,
                  }}
                >
                  <span>{info.emoji}</span>
                  <span>{info.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mark Scheme AI Lookup & Grading */}
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-app)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <strong style={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={15} style={{ color: '#7C3AED' }} /> Corrección Oficial con Mark Scheme (IA)
              </strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {examMeta.markSchemeFileName
                  ? `Usando Mark Scheme PDF adjunto: ${examMeta.markSchemeFileName}`
                  : `Buscará en internet el Mark Scheme oficial de ${examMeta.board} ${examMeta.level} ${examMeta.subject} ${examMeta.paperCode ?? ''}`}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {!keyReady && (
                <button type="button" className="btn-secondary" onClick={onOpenSettings} style={{ minHeight: 34, fontSize: 12 }}>
                  <Settings size={13} /> Configurar IA
                </button>
              )}
              <button
                type="button"
                className="btn-primary"
                disabled={loading}
                onClick={runMarkSchemeGrading}
                style={{ minHeight: 34, fontSize: 12.5 }}
              >
                <Search size={14} />
                <span>{loading ? 'Buscando Mark Scheme y corrigiendo...' : 'Buscar Mark Scheme y Corregir'}</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div style={{ fontSize: 12.5, color: 'var(--danger)', fontWeight: 600 }}>{errorMsg}</div>
          )}

          {feedback && (
            <div
              style={{
                padding: 12,
                borderRadius: 10,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                maxHeight: 320,
                overflowY: 'auto',
              }}
            >
              <MarkdownView content={feedback} />
              {sources.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
                  {sources.slice(0, 6).map((s, idx) => (
                    <a key={idx} href={s.url} target="_blank" rel="noopener noreferrer" className="source-chip">
                      <Globe size={11} />
                      <span>{s.title.slice(0, 34)}</span>
                      <ExternalLink size={10} />
                    </a>
                  ))}
                </div>
              )}
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: 30, fontSize: 12 }}
                  onClick={() => onInsertFeedbackToPage(markdownToPlainText(feedback))}
                >
                  <FilePlus2 size={13} /> Insertar corrección en el cuaderno
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn-secondary" onClick={onClose}>
          {t(lang, 'close')}
        </button>
        <button type="button" className="btn-primary" onClick={handleSave}>
          {saved ? '✓ Guardado en Exámenes Hechos' : 'Guardar resultado y medalla'}
        </button>
      </div>
    </dialog>
  );
}
