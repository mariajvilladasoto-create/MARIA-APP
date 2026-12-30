import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, CornerDownLeft, X } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type { Language, PageData, PenStyle, Stroke, StrokePoint } from '../../types/models';
import { t } from '../../i18n/translations';
import { drawShapeOnCanvas, drawStrokeOnCanvas } from '../../engine/inkRenderer';
import { renderPaperTemplate } from '../../templates/paperTemplates';

interface ZoomWindowProps {
  lang: Language;
  page: PageData;
  regionX: number;
  regionY: number;
  regionW: number;
  regionH: number;
  penStyle: PenStyle;
  activeColor: string;
  activeWidth: number;
  applePencilOnly: boolean;
  pressureSensitivity: number;
  autoAdvance: boolean;
  onMoveRegion: (x: number, y: number) => void;
  onCommitStroke: (stroke: Stroke) => void;
  onClose: () => void;
}

export function ZoomWindow({
  lang,
  page,
  regionX,
  regionY,
  regionW,
  regionH,
  penStyle,
  activeColor,
  activeWidth,
  applePencilOnly,
  pressureSensitivity,
  autoAdvance,
  onMoveRegion,
  onCommitStroke,
  onClose,
}: ZoomWindowProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const livePtsRef = useRef<StrokePoint[]>([]);
  const drawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);

  // Prevent iPadOS Safari scroll/Scribble on stylus touch inside ZoomWindow
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blockTouch = (ev: TouchEvent) => {
      for (let i = 0; i < ev.touches.length; i++) {
        const t = ev.touches[i] as Touch & { touchType?: string };
        if (t.touchType === 'stylus' || !applePencilOnly) {
          ev.preventDefault();
          return;
        }
      }
    };
    canvas.addEventListener('touchstart', blockTouch, { passive: false });
    canvas.addEventListener('touchmove', blockTouch, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', blockTouch);
      canvas.removeEventListener('touchmove', blockTouch);
    };
  }, [applePencilOnly]);

  const renderCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, Math.round(rect.width * dpr));
    const ch = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const scaleX = rect.width / regionW;
    const scaleY = rect.height / regionH;
    const scale = Math.min(scaleX, scaleY);
    const offsetX = (rect.width - regionW * scale) / 2;
    const offsetY = (rect.height - regionH * scale) / 2;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    ctx.translate(-regionX, -regionY);

    renderPaperTemplate(ctx, page.width, page.height, page.templateId, page.paperColor);
    for (const s of page.strokes) {
      if (s.tool === 'highlighter') drawStrokeOnCanvas(ctx, s, pressureSensitivity);
    }
    for (const sh of page.shapes) drawShapeOnCanvas(ctx, sh);
    for (const s of page.strokes) {
      if (s.tool !== 'highlighter') drawStrokeOnCanvas(ctx, s, pressureSensitivity);
    }
    if (livePtsRef.current.length > 0) {
      drawStrokeOnCanvas(
        ctx,
        {
          id: 'live',
          tool: penStyle,
          color: activeColor,
          width: activeWidth,
          opacity: 1,
          points: livePtsRef.current,
        },
        pressureSensitivity
      );
    }
    ctx.restore();

    // Auto-advance blue guide zone on right 22%
    if (autoAdvance) {
      ctx.fillStyle = 'rgba(0, 122, 255, 0.1)';
      ctx.fillRect(rect.width * 0.78, 0, rect.width * 0.22, rect.height);
      ctx.strokeStyle = 'rgba(0, 122, 255, 0.45)';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(rect.width * 0.78, 0);
      ctx.lineTo(rect.width * 0.78, rect.height);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  };

  useEffect(() => {
    renderCanvas();
  });

  const clampPt = (x: number, y: number, p: number, tiltX?: number, tiltY?: number): StrokePoint => ({
    x: Math.max(0, Math.min(page.width, x)),
    y: Math.max(0, Math.min(page.height, y)),
    pressure: p,
    tiltX,
    tiltY,
    t: Date.now(),
  });

  const toPageCoords = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / regionW, rect.height / regionH);
    const offsetX = (rect.width - regionW * scale) / 2;
    const offsetY = (rect.height - regionH * scale) / 2;
    return clampPt(
      regionX + (e.clientX - rect.left - offsetX) / scale,
      regionY + (e.clientY - rect.top - offsetY) / scale,
      e.pointerType === 'pen' ? (e.pressure > 0 ? e.pressure : 0.5) : 0.5,
      e.tiltX,
      e.tiltY
    );
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const isPen = e.pointerType === 'pen';
    if (!isPen && applePencilOnly && e.pointerType === 'touch') return;
    if (drawingRef.current && !isPen) return;
    e.preventDefault();
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/expired pointer capture errors on Safari iPadOS
    }
    drawingRef.current = true;
    livePtsRef.current = [toPageCoords(e)];
    renderCanvas();
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    if (e.pointerType === 'pen') e.preventDefault();
    const native = e.nativeEvent as PointerEvent;
    const coalesced =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const samples = coalesced.length > 0 ? coalesced : [native];
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / regionW, rect.height / regionH);
    const offsetX = (rect.width - regionW * scale) / 2;
    const offsetY = (rect.height - regionH * scale) / 2;

    for (const s of samples) {
      livePtsRef.current.push(
        clampPt(
          regionX + (s.clientX - rect.left - offsetX) / scale,
          regionY + (s.clientY - rect.top - offsetY) / scale,
          s.pointerType === 'pen' ? (s.pressure > 0 ? s.pressure : 0.5) : 0.5,
          s.tiltX,
          s.tiltY
        )
      );
    }
    renderCanvas();
  };

  const handleUp = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (e && activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    activePointerIdRef.current = null;
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const pts = [...livePtsRef.current];
    livePtsRef.current = [];
    if (pts.length > 0) {
      onCommitStroke({
        id: uuidv4(),
        tool: penStyle,
        color: activeColor,
        width: activeWidth,
        opacity: 1,
        points: pts,
      });
      const lastX = pts[pts.length - 1].x;
      if (autoAdvance && lastX > regionX + regionW * 0.78) {
        if (regionX + regionW * 0.65 < page.width - 20) {
          onMoveRegion(Math.min(page.width - regionW, regionX + regionW * 0.55), regionY);
        } else {
          onMoveRegion(20, Math.min(page.height - regionH, regionY + regionH * 0.78));
        }
      }
    }
    renderCanvas();
  };

  return (
    <div className="zoom-window-dock" aria-label={t(lang, 'zoomWindowTitle')}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '5px 12px', borderBottom: '1px solid var(--border-subtle)', fontSize: 12 }}>
        <strong style={{ color: 'var(--accent)' }}>{t(lang, 'zoomWindowTitle')}</strong>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="tool-btn"
            style={{ minInlineSize: 32, minBlockSize: 30 }}
            onClick={() => onMoveRegion(Math.max(0, regionX - regionW * 0.5), regionY)}
            aria-label="Anterior"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="tool-btn"
            style={{ minInlineSize: 32, minBlockSize: 30 }}
            onClick={() => onMoveRegion(Math.min(page.width - regionW, regionX + regionW * 0.5), regionY)}
            aria-label="Siguiente"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            className="tool-btn"
            style={{ minInlineSize: 32, minBlockSize: 30 }}
            onClick={() => onMoveRegion(20, Math.min(page.height - regionH, regionY + regionH * 0.78))}
            aria-label="Nueva línea"
            title="Salto de línea"
          >
            <CornerDownLeft size={15} />
          </button>
          <button type="button" className="tool-btn" style={{ minInlineSize: 32, minBlockSize: 30 }} onClick={onClose} aria-label={t(lang, 'close')}>
            <X size={16} />
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: 180, display: 'block', touchAction: 'none', cursor: 'crosshair' }}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
      />
    </div>
  );
}
