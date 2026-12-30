import { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, RotateCcw, Sparkles, Trash2, Volume2, VolumeX } from 'lucide-react';
import type { AISettings, Language, Stroke, StrokePoint, StudentProfile } from '../../types/models';
import { resolveAiLanguageLabel } from '../../i18n/translations';
import { drawStrokeOnCanvas } from '../../engine/inkRenderer';
import { callAIWithMeta, hasActiveAIKey } from '../../services/aiClient';
import { MarkdownView, markdownToPlainText } from '../common/MarkdownView';

interface KnowunityWhiteboardProps {
  lang: Language;
  customAiLanguage?: string;
  studentProfile: StudentProfile;
  aiSettings: AISettings;
  applePencilOnly: boolean;
  onAwardXp: (xp: number) => void;
  onNotify: (msg: string) => void;
}

const COLORS = ['#111827', '#007AFF', '#E11D48', '#16A34A', '#7C3AED'];

export function KnowunityWhiteboard({
  lang,
  customAiLanguage,
  studentProfile,
  aiSettings,
  applePencilOnly,
  onAwardXp,
  onNotify,
}: KnowunityWhiteboardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [color, setColor] = useState('#007AFF');
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
  const [questionPrompt, setQuestionPrompt] = useState('');
  const [explanation, setExplanation] = useState('');
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const livePtsRef = useRef<StrokePoint[]>([]);
  const drawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);

  const redraw = useCallback(
    (list: Stroke[]) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth || 680;
      const ch = canvas.clientHeight || 420;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, cw, ch);

      // Subtle dot grid
      ctx.fillStyle = 'rgba(100, 116, 139, 0.22)';
      for (let x = 20; x < cw; x += 24) {
        for (let y = 20; y < ch; y += 24) {
          ctx.beginPath();
          ctx.arc(x, y, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (const s of list) {
        drawStrokeOnCanvas(ctx, s, 1);
      }
      if (drawingRef.current && livePtsRef.current.length > 0) {
        drawStrokeOnCanvas(
          ctx,
          {
            id: 'live',
            tool: 'fountain',
            color: tool === 'eraser' ? '#FFFFFF' : color,
            width: tool === 'eraser' ? 20 : 3.2,
            opacity: 1,
            points: livePtsRef.current,
          },
          1
        );
      }
      ctx.restore();
    },
    [color, tool]
  );

  useEffect(() => {
    redraw(strokes);
  }, [strokes, redraw]);

  // iPadOS Safari stylus protection
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blockStylus = (ev: TouchEvent) => {
      for (let i = 0; i < ev.touches.length; i++) {
        const t = ev.touches[i] as Touch & { touchType?: string };
        if (t.touchType === 'stylus' || !applePencilOnly) {
          ev.preventDefault();
          return;
        }
      }
    };
    canvas.addEventListener('touchstart', blockStylus, { passive: false });
    canvas.addEventListener('touchmove', blockStylus, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', blockStylus);
      canvas.removeEventListener('touchmove', blockStylus);
    };
  }, [applePencilOnly]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toPt = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      pressure: e.pointerType === 'pen' ? (e.pressure > 0 ? e.pressure : 0.5) : 0.5,
      t: Date.now(),
    };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const isPen = e.pointerType === 'pen';
    if (!isPen && applePencilOnly && e.pointerType === 'touch') return;
    if (drawingRef.current && !isPen) return;
    e.preventDefault();
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    drawingRef.current = true;
    livePtsRef.current = [toPt(e)];
    redraw(strokes);
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    if (e.pointerType === 'pen') e.preventDefault();
    livePtsRef.current.push(toPt(e));
    redraw(strokes);
  };

  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    activePointerIdRef.current = null;
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const pts = [...livePtsRef.current];
    livePtsRef.current = [];
    if (pts.length > 0) {
      setStrokes((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random()}`,
          tool: 'fountain',
          color: tool === 'eraser' ? '#FFFFFF' : color,
          width: tool === 'eraser' ? 20 : 3.2,
          opacity: 1,
          points: pts,
        },
      ]);
    }
  };

  const handleExplainBoard = async () => {
    if (!hasActiveAIKey(aiSettings)) {
      onNotify('Configura tu API Key en Ajustes → IA para usar el Tutor visual de la Pizarra Pro.');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    setLoading(true);
    try {
      const imageDataUrl = canvas.toDataURL('image/png');
      const targetLang = resolveAiLanguageLabel(lang, customAiLanguage);
      const res = await callAIWithMeta(aiSettings, {
        imageDataUrl,
        enableWebSearch: true,
        targetLanguage: targetLang,
        prompt: `Actúa como **Knowie Pro** explicando en una pizarra interactiva para **${studentProfile.board} ${studentProfile.level}**.
Analiza el dibujo, ecuación o diagrama de la pizarra${questionPrompt.trim() ? ` y responde: "${questionPrompt.trim()}"` : ' y resuélvelo paso a paso'}.
Responde en **${targetLang}** con Markdown limpio (pasos numerados y negritas).`,
      });
      setExplanation(res.text);
      onAwardXp(25);
      onNotify('✨ Knowie analizó tu pizarra (+25 XP).');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error al analizar la pizarra');
    } finally {
      setLoading(false);
    }
  };

  const toggleSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onNotify('Lectura por voz no disponible en este navegador.');
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    if (!explanation) return;
    const utter = new SpeechSynthesisUtterance(markdownToPlainText(explanation));
    utter.lang = document.documentElement.lang || 'es-ES';
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14, alignItems: 'start' }}>
      {/* Left: Interactive Pro Whiteboard */}
      <div className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button type="button" className="pencil-badge" aria-pressed={tool === 'pen'} onClick={() => setTool('pen')}>
              <PenTool size={13} /> Pluma
            </button>
            <button type="button" className="pencil-badge" aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')}>
              <Eraser size={13} /> Borrador
            </button>
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className="swatch-dot-btn"
                aria-pressed={tool === 'pen' && color === c}
                onClick={() => {
                  setTool('pen');
                  setColor(c);
                }}
              >
                <span className="swatch-dot-inner" style={{ background: c }} />
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 30, fontSize: 12, padding: '0 8px' }}
              disabled={strokes.length === 0}
              onClick={() => setStrokes((s) => s.slice(0, -1))}
            >
              <RotateCcw size={13} /> Deshacer
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ minHeight: 30, fontSize: 12, padding: '0 8px' }}
              onClick={() => setStrokes([])}
            >
              <Trash2 size={13} /> Limpiar
            </button>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          data-knowunity-board="true"
          style={{
            width: '100%',
            height: 400,
            borderRadius: 12,
            border: '1px solid var(--border-subtle)',
            cursor: tool === 'eraser' ? 'cell' : 'crosshair',
            touchAction: applePencilOnly ? 'pan-x pan-y' : 'none',
            background: '#FFFFFF',
          }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        />

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            type="text"
            className="field-input"
            style={{ flex: 1 }}
            value={questionPrompt}
            onChange={(e) => setQuestionPrompt(e.target.value)}
            placeholder="Dibuja una ecuación, gráfica o diagrama y pregunta a Knowie..."
          />
          <button type="button" className="btn-primary" disabled={loading} onClick={handleExplainBoard}>
            <Sparkles size={15} />
            <span>{loading ? 'Explicando...' : 'Explicar Pizarra con Knowie'}</span>
          </button>
        </div>
      </div>

      {/* Right: Knowie Pro Visual Explanation + Voice Readout */}
      <div className="hub-card" style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 400 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 14.5, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={15} style={{ color: '#7C3AED' }} /> Tutor Visual Knowie Pro
          </strong>
          {explanation && (
            <button type="button" className="btn-secondary" style={{ minHeight: 30, fontSize: 12 }} onClick={toggleSpeak}>
              {speaking ? <VolumeX size={14} /> : <Volume2 size={14} />}
              <span>{speaking ? 'Silenciar' : 'Escuchar en voz alta'}</span>
            </button>
          )}
        </div>

        {explanation ? (
          <div style={{ overflowY: 'auto', maxHeight: 420 }}>
            <MarkdownView content={explanation} />
          </div>
        ) : (
          <div className="empty-state" style={{ flex: 1, padding: 20 }}>
            <Sparkles size={32} style={{ color: '#7C3AED', opacity: 0.55 }} />
            <p style={{ margin: 0, fontSize: 13 }}>
              Dibuja con tu <strong>Apple Pencil</strong> o ratón en la pizarra de la izquierda (ecuaciones, circuitos, moléculas, triángulos) y pulsa <strong>Explicar Pizarra con Knowie</strong> para recibir la solución visual paso a paso y escucharla en voz alta.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
