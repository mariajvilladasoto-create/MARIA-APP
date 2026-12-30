import { useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Flag,
  Paperclip,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Watch,
} from 'lucide-react';
import type { ExamMetadata, Language } from '../../types/models';
import { t } from '../../i18n/translations';
import { formatDuration, masteryInfo, medalInfo } from '../../engine/examEngine';

interface ExamToolbarProps {
  lang: Language;
  examMeta: ExamMetadata;
  onAttachMarkScheme: (file: File) => Promise<void>;
  onFinishExam: (result: {
    mode: 'exam' | 'practice';
    elapsedSeconds: number;
    targetSeconds: number;
  }) => void;
  onNotify: (msg: string) => void;
}

export function ExamToolbar({
  lang,
  examMeta,
  onAttachMarkScheme,
  onFinishExam,
  onNotify,
}: ExamToolbarProps) {
  const targetSeconds = Math.max(60, (examMeta.durationMinutes || 60) * 60);
  const [mode, setMode] = useState<'exam' | 'practice'>('exam');
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const warned10Ref = useRef(false);
  const warned5Ref = useRef(false);
  const msFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (mode !== 'exam' || !running) return;
    const remaining = targetSeconds - elapsed;
    if (remaining <= 600 && remaining > 590 && !warned10Ref.current) {
      warned10Ref.current = true;
      onNotify('⏱️ Quedan 10 minutos para terminar el examen.');
    }
    if (remaining <= 300 && remaining > 290 && !warned5Ref.current) {
      warned5Ref.current = true;
      onNotify('⚠️ Quedan 5 minutos para el tiempo oficial del examen.');
    }
  }, [elapsed, mode, running, targetSeconds, onNotify]);

  const remaining = targetSeconds - elapsed;
  const isOvertime = mode === 'exam' && remaining < 0;
  const progressPct = Math.min(100, Math.round((elapsed / targetSeconds) * 100));
  const medal = medalInfo(examMeta.medal);
  const mastery = masteryInfo(examMeta.status === 'completed' ? examMeta.mastery : undefined);

  const handleReset = () => {
    setRunning(false);
    setElapsed(0);
    setLaps([]);
    warned10Ref.current = false;
    warned5Ref.current = false;
  };

  const handleAddLap = () => {
    setLaps((prev) => [...prev, elapsed]);
    onNotify(`Vuelta #${laps.length + 1} registrada en ${formatDuration(elapsed)}`);
  };

  const handleFinish = () => {
    setRunning(false);
    onFinishExam({
      mode,
      elapsedSeconds: Math.max(1, elapsed),
      targetSeconds,
    });
  };

  return (
    <div className="exam-toolbar" role="region" aria-label="Barra de modo examen">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: 1 }}>
        <span className="badge-pill" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
          {examMeta.level} · {examMeta.board}
        </span>
        {examMeta.paperCode && (
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
            {examMeta.paperCode}
          </span>
        )}
        <span
          className="badge-pill"
          style={{ background: mastery.bg, color: mastery.color }}
        >
          {mastery.emoji} {mastery.label}
        </span>
        {examMeta.medal !== 'none' && (
          <span className="badge-pill" style={{ background: 'rgba(245, 158, 11, 0.16)', color: medal.color }}>
            <Award size={12} /> {medal.emoji}
          </span>
        )}

        {/* Mode Switcher */}
        <div style={{ display: 'inline-flex', gap: 4, marginLeft: 4 }}>
          <button
            type="button"
            className="pencil-badge"
            aria-pressed={mode === 'exam'}
            onClick={() => {
              setMode('exam');
              setRunning(false);
            }}
          >
            <Timer size={13} /> {t(lang, 'examModeTimer')}
          </button>
          <button
            type="button"
            className="pencil-badge"
            aria-pressed={mode === 'practice'}
            onClick={() => {
              setMode('practice');
              setRunning(false);
            }}
          >
            <Watch size={13} /> {t(lang, 'examModeStopwatch')}
          </button>
        </div>

        {/* Clock Display */}
        <div
          className="exam-clock"
          style={{
            color: isOvertime ? 'var(--danger)' : running ? 'var(--accent)' : 'var(--text-primary)',
          }}
        >
          {mode === 'exam'
            ? isOvertime
              ? `+${formatDuration(Math.abs(remaining))}`
              : formatDuration(remaining)
            : formatDuration(elapsed)}
        </div>

        {/* Controls */}
        <button
          type="button"
          className={running ? 'btn-secondary' : 'btn-primary'}
          style={{ minHeight: 30, fontSize: 12, padding: '0 10px' }}
          onClick={() => setRunning((r) => !r)}
        >
          {running ? <Pause size={13} /> : <Play size={13} />}
          <span>{running ? 'Pausar' : elapsed > 0 ? 'Reanudar' : 'Iniciar'}</span>
        </button>

        {mode === 'practice' && (
          <button
            type="button"
            className="btn-secondary"
            style={{ minHeight: 30, fontSize: 12, padding: '0 10px' }}
            onClick={handleAddLap}
            disabled={elapsed === 0}
          >
            <Flag size={13} /> Vuelta ({laps.length})
          </button>
        )}

        <button
          type="button"
          className="tab-close-btn"
          onClick={handleReset}
          title="Reiniciar tiempo"
          aria-label="Reiniciar tiempo"
        >
          <RotateCcw size={14} />
        </button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <input
          ref={msFileRef}
          type="file"
          accept="application/pdf"
          style={{ display: 'none' }}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) await onAttachMarkScheme(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="btn-secondary"
          style={{ minHeight: 30, fontSize: 12, padding: '0 10px' }}
          onClick={() => msFileRef.current?.click()}
          title="Adjunta el PDF oficial del Mark Scheme para corrección 100% exacta"
        >
          <Paperclip size={13} />
          <span>{examMeta.markSchemeFileName ? `MS: ${examMeta.markSchemeFileName.slice(0, 16)}` : t(lang, 'examAttachMs')}</span>
        </button>

        <button
          type="button"
          className="btn-primary"
          style={{ minHeight: 30, fontSize: 12, padding: '0 12px', background: '#16A34A' }}
          onClick={handleFinish}
        >
          <CheckCircle2 size={14} />
          <span>{t(lang, 'examFinishGrade')}</span>
        </button>
      </div>

      {/* Progress bar in exam timer mode */}
      {mode === 'exam' && (
        <div className="exam-progress-track" aria-hidden="true">
          <div
            className="exam-progress-fill"
            style={{
              width: `${progressPct}%`,
              background: isOvertime ? 'var(--danger)' : progressPct > 80 ? 'var(--warning)' : 'var(--accent)',
            }}
          />
        </div>
      )}

      {/* Practice laps strip */}
      {mode === 'practice' && laps.length > 0 && (
        <div style={{ width: '100%', display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11.5, color: 'var(--text-secondary)' }}>
          {laps.map((l, idx) => (
            <span key={idx} className="badge-pill" style={{ background: 'var(--bg-muted)', color: 'var(--text-secondary)' }}>
              P{idx + 1}: {formatDuration(l)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
