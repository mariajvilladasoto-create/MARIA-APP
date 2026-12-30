import { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type {
  EditorTool,
  EraserMode,
  PageData,
  PenStyle,
  SelectionState,
  ShapeItem,
  StickyColor,
  Stroke,
  StrokePoint,
  TapeItem,
} from '../../types/models';
import { drawShapeOnCanvas, drawStrokeOnCanvas } from '../../engine/inkRenderer';
import { recognizeShape } from '../../engine/shapeRecognizer';
import { selectItemsInPolygon, translateSelection } from '../../engine/lassoEngine';
import { applyEraser } from '../../engine/eraserEngine';
import { renderPaperTemplate } from '../../templates/paperTemplates';
import { drawStickerOnCanvas } from '../../templates/stickers';
import { renderPdfPageToCanvas } from '../../engine/pdfService';

const STICKY_HEX: Record<StickyColor, string> = {
  yellow: '#FEF08A',
  pink: '#FBCFE8',
  blue: '#BAE6FD',
  green: '#BBF7D0',
  purple: '#DDD6FE',
};

interface LaserTrailPoint {
  x: number;
  y: number;
  t: number;
}

interface PageSurfaceProps {
  page: PageData;
  pdfBlobId?: string;
  pdfBuffer?: ArrayBuffer;
  zoom: number;
  activeTool: EditorTool;
  penStyle: PenStyle;
  eraserMode: EraserMode;
  eraseHighlighterOnly: boolean;
  straightHighlighter: boolean;
  fillShapes: boolean;
  activeColor: string;
  activeWidth: number;
  tapeColor: string;
  tapePattern: TapeItem['pattern'];
  pendingSticker: { id: string; color: string } | null;
  stickyColor: StickyColor;
  applePencilOnly: boolean;
  pressureSensitivity: number;
  selection: SelectionState | null;
  zoomBox?: { x: number; y: number; w: number; h: number } | null;
  onMoveZoomBox?: (x: number, y: number) => void;
  onCommitPage: (next: PageData, pushUndo?: boolean) => void;
  onSetSelection: (sel: SelectionState | null) => void;
  onStickerPlaced: () => void;
  onFocusPage: () => void;
}

export function PageSurface({
  page,
  pdfBlobId,
  pdfBuffer,
  zoom,
  activeTool,
  penStyle,
  eraserMode,
  eraseHighlighterOnly,
  straightHighlighter,
  fillShapes,
  activeColor,
  activeWidth,
  tapeColor,
  tapePattern,
  pendingSticker,
  stickyColor,
  applePencilOnly,
  pressureSensitivity,
  selection,
  zoomBox,
  onMoveZoomBox,
  onCommitPage,
  onSetSelection,
  onStickerPlaced,
  onFocusPage,
}: PageSurfaceProps) {
  const baseCanvasRef = useRef<HTMLCanvasElement>(null);
  const hlCanvasRef = useRef<HTMLCanvasElement>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement>(null);

  const livePtsRef = useRef<StrokePoint[]>([]);
  const liveTapeStartRef = useRef<{ x: number; y: number } | null>(null);
  const liveTapeCurRef = useRef<{ x: number; y: number } | null>(null);
  const dragLassoRef = useRef<{ startX: number; startY: number; origPage: PageData; origSel: SelectionState } | null>(null);
  const drawingModeRef = useRef<'none' | 'ink' | 'erase' | 'lasso' | 'tape' | 'laser' | 'move-sel'>('none');
  const activePointerIdRef = useRef<number | null>(null);
  const fxRafRef = useRef<number | null>(null);
  const eraserDirtyRef = useRef(false);
  const eraserWorkingPageRef = useRef<PageData | null>(null);
  const laserTrailRef = useRef<LaserTrailPoint[]>([]);
  const laserRafRef = useRef<number | null>(null);
  const [stickerTick, setStickerTick] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);

  const displayW = page.width * zoom;
  const displayH = page.height * zoom;

  const shouldDraw = (pointerType: string): boolean => {
    if (activeTool === 'hand') return false;
    if (pointerType === 'touch' && applePencilOnly) return false;
    return true;
  };

  const getLocalPoint = (e: PointerEvent | React.PointerEvent): StrokePoint => {
    const canvas = fxCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / (rect.width / page.width);
    const y = (e.clientY - rect.top) / (rect.height / page.height);
    const rawP = e.pointerType === 'pen' ? (e.pressure > 0 ? e.pressure : 0.5) : 0.5;
    return {
      x: Math.max(0, Math.min(page.width, x)),
      y: Math.max(0, Math.min(page.height, y)),
      pressure: rawP,
      tiltX: e.tiltX,
      tiltY: e.tiltY,
      t: Date.now(),
    };
  };

  // Base layer (PDF or vector template)
  useEffect(() => {
    const canvas = baseCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (page.pdfPageIndex !== undefined && pdfBlobId && pdfBuffer) {
      let cancelled = false;
      renderPdfPageToCanvas(pdfBlobId, pdfBuffer, page.pdfPageIndex, canvas, page.width, page.height, Math.min(2, dpr * Math.max(1, zoom)))
        .catch(() => {
          if (cancelled) return;
          canvas.width = page.width * dpr;
          canvas.height = page.height * dpr;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderPaperTemplate(ctx, page.width, page.height, page.templateId, page.paperColor);
          }
        });
      return () => {
        cancelled = true;
      };
    }

    canvas.width = Math.round(page.width * dpr);
    canvas.height = Math.round(page.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderPaperTemplate(ctx, page.width, page.height, page.templateId, page.paperColor);
  }, [page.id, page.width, page.height, page.templateId, page.paperColor, page.pdfPageIndex, pdfBlobId, pdfBuffer, zoom]);

  // Highlighter & Ink layers
  const redrawCommittedLayers = useCallback((sourcePage: PageData) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const hlCanvas = hlCanvasRef.current;
    const inkCanvas = inkCanvasRef.current;
    if (!hlCanvas || !inkCanvas) return;

    const cw = Math.round(sourcePage.width * dpr);
    const ch = Math.round(sourcePage.height * dpr);
    if (hlCanvas.width !== cw || hlCanvas.height !== ch) {
      hlCanvas.width = cw;
      hlCanvas.height = ch;
    }
    if (inkCanvas.width !== cw || inkCanvas.height !== ch) {
      inkCanvas.width = cw;
      inkCanvas.height = ch;
    }

    const hlCtx = hlCanvas.getContext('2d');
    const inkCtx = inkCanvas.getContext('2d');
    if (!hlCtx || !inkCtx) return;

    hlCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hlCtx.clearRect(0, 0, sourcePage.width, sourcePage.height);
    for (const s of sourcePage.strokes) {
      if (s.tool === 'highlighter') drawStrokeOnCanvas(hlCtx, s, pressureSensitivity);
    }

    inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    inkCtx.clearRect(0, 0, sourcePage.width, sourcePage.height);
    for (const im of sourcePage.images) {
      // images rendered in DOM overlay below text/ink or here
      void im;
    }
    for (const sh of sourcePage.shapes) drawShapeOnCanvas(inkCtx, sh);
    for (const s of sourcePage.strokes) {
      if (s.tool !== 'highlighter') drawStrokeOnCanvas(inkCtx, s, pressureSensitivity);
    }
    for (const st of sourcePage.stickers) {
      drawStickerOnCanvas(inkCtx, st.stickerId, st.x, st.y, st.width, st.height, st.color, () => {
        setStickerTick((n) => n + 1);
      });
    }
  }, [pressureSensitivity]);

  useEffect(() => {
    redrawCommittedLayers(page);
  }, [page, stickerTick, redrawCommittedLayers]);

  // FX / Live stroke / Selection / Laser layer
  const drawFxLayer = useCallback(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.round(page.width * dpr);
    const ch = Math.round(page.height * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, page.width, page.height);

    // Live stroke
    if (drawingModeRef.current === 'ink' && livePtsRef.current.length > 0) {
      const preview: Stroke = {
        id: 'preview',
        tool: activeTool === 'highlighter' ? 'highlighter' : penStyle,
        color: activeColor,
        width: activeTool === 'highlighter' ? Math.max(14, activeWidth * 3.8) : activeWidth,
        opacity: activeTool === 'highlighter' ? 0.36 : 1,
        straightLine: activeTool === 'highlighter' && straightHighlighter,
        points: livePtsRef.current,
      };
      drawStrokeOnCanvas(ctx, preview, pressureSensitivity);
    }

    // Live lasso polygon
    if (drawingModeRef.current === 'lasso' && livePtsRef.current.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#007AFF';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.fillStyle = 'rgba(0,122,255,0.08)';
      ctx.beginPath();
      ctx.moveTo(livePtsRef.current[0].x, livePtsRef.current[0].y);
      for (let i = 1; i < livePtsRef.current.length; i++) {
        ctx.lineTo(livePtsRef.current[i].x, livePtsRef.current[i].y);
      }
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }

    // Live tape preview
    if (drawingModeRef.current === 'tape' && liveTapeStartRef.current && liveTapeCurRef.current) {
      const a = liveTapeStartRef.current;
      const b = liveTapeCurRef.current;
      ctx.save();
      ctx.fillStyle = tapeColor;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(
        Math.min(a.x, b.x),
        Math.min(a.y, b.y),
        Math.max(20, Math.abs(b.x - a.x)),
        Math.max(24, Math.abs(b.y - a.y))
      );
      ctx.restore();
    }

    // Active lasso selection box
    if (selection) {
      ctx.save();
      ctx.strokeStyle = '#007AFF';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.fillStyle = 'rgba(0, 122, 255, 0.06)';
      ctx.fillRect(selection.bounds.x, selection.bounds.y, selection.bounds.width, selection.bounds.height);
      ctx.strokeRect(selection.bounds.x, selection.bounds.y, selection.bounds.width, selection.bounds.height);
      ctx.restore();
    }

    // Zoom Window indicator box
    if (zoomBox) {
      ctx.save();
      ctx.strokeStyle = '#007AFF';
      ctx.lineWidth = 2.5;
      ctx.fillStyle = 'rgba(0, 122, 255, 0.07)';
      ctx.fillRect(zoomBox.x, zoomBox.y, zoomBox.w, zoomBox.h);
      ctx.strokeRect(zoomBox.x, zoomBox.y, zoomBox.w, zoomBox.h);
      ctx.restore();
    }

    // Laser trail
    const now = Date.now();
    const alive = laserTrailRef.current.filter((p) => now - p.t < 1100);
    laserTrailRef.current = alive;
    if (alive.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < alive.length; i++) {
        const age = (now - alive[i].t) / 1100;
        const alpha = Math.max(0, 1 - age);
        ctx.strokeStyle = `rgba(239, 68, 68, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 6 * alpha + 2;
        ctx.beginPath();
        ctx.moveTo(alive[i - 1].x, alive[i - 1].y);
        ctx.lineTo(alive[i].x, alive[i].y);
        ctx.stroke();
      }
      const head = alive[alive.length - 1];
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = '#EF4444';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, [page.width, page.height, activeTool, penStyle, activeColor, activeWidth, straightHighlighter, pressureSensitivity, tapeColor, selection, zoomBox]);

  useEffect(() => {
    drawFxLayer();
  }, [drawFxLayer]);

  const pumpLaser = () => {
    if (laserRafRef.current) return;
    const step = () => {
      drawFxLayer();
      if (laserTrailRef.current.length > 0) {
        laserRafRef.current = requestAnimationFrame(step);
      } else {
        laserRafRef.current = null;
      }
    };
    laserRafRef.current = requestAnimationFrame(step);
  };

  const scheduleFxDraw = useCallback(() => {
    if (fxRafRef.current !== null) return;
    fxRafRef.current = requestAnimationFrame(() => {
      fxRafRef.current = null;
      drawFxLayer();
    });
  }, [drawFxLayer]);

  useEffect(() => {
    return () => {
      if (laserRafRef.current) cancelAnimationFrame(laserRafRef.current);
      if (fxRafRef.current !== null) cancelAnimationFrame(fxRafRef.current);
    };
  }, []);

  // Critical iPadOS Safari Apple Pencil fix:
  // Prevent Safari scroll/Scribble/selection whenever a stylus touch starts or moves,
  // while still allowing finger pan/pinch when applePencilOnly is enabled.
  useEffect(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas) return;

    const hasStylusTouch = (ev: TouchEvent): boolean => {
      for (let i = 0; i < ev.touches.length; i++) {
        const t = ev.touches[i] as Touch & { touchType?: string };
        if (t.touchType === 'stylus') return true;
      }
      for (let i = 0; i < ev.changedTouches.length; i++) {
        const t = ev.changedTouches[i] as Touch & { touchType?: string };
        if (t.touchType === 'stylus') return true;
      }
      return false;
    };

    const onTouchStart = (ev: TouchEvent) => {
      if (activeTool === 'hand') return;
      if (!applePencilOnly || hasStylusTouch(ev)) {
        ev.preventDefault();
      }
    };

    const onTouchMove = (ev: TouchEvent) => {
      if (activeTool === 'hand') return;
      if (drawingModeRef.current !== 'none' || !applePencilOnly || hasStylusTouch(ev)) {
        ev.preventDefault();
      }
    };

    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
    };
  }, [activeTool, applePencilOnly]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    onFocusPage();

    const isPen = e.pointerType === 'pen';
    // Palm-safe rule: NEVER reject Apple Pencil (pen) when !e.isPrimary, because
    // resting a palm on iPad before lowering the pencil makes the palm isPrimary=true
    // and the Apple Pencil isPrimary=false!
    if (!isPen && !e.isPrimary) return;

    // If a pen stroke is already active, ignore stray finger/palm touches completely
    if (drawingModeRef.current !== 'none' && activePointerIdRef.current !== null && !isPen) {
      return;
    }

    const pt = getLocalPoint(e);

    // Clicking inside zoom box repositions zoom window smoothly
    if (zoomBox && onMoveZoomBox && e.pointerType === 'touch' && applePencilOnly) {
      if (pt.x >= zoomBox.x && pt.x <= zoomBox.x + zoomBox.w && pt.y >= zoomBox.y && pt.y <= zoomBox.y + zoomBox.h) {
        onMoveZoomBox(Math.max(0, Math.min(page.width - zoomBox.w, pt.x - zoomBox.w / 2)), Math.max(0, Math.min(page.height - zoomBox.h, pt.y - zoomBox.h / 2)));
        return;
      }
    }

    if (!shouldDraw(e.pointerType)) {
      return;
    }

    // Check clicking inside existing selection box to drag it
    if (activeTool === 'lasso' && selection) {
      const b = selection.bounds;
      if (pt.x >= b.x && pt.x <= b.x + b.width && pt.y >= b.y && pt.y <= b.y + b.height) {
        e.preventDefault();
        activePointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        drawingModeRef.current = 'move-sel';
        dragLassoRef.current = { startX: pt.x, startY: pt.y, origPage: page, origSel: selection };
        return;
      } else {
        onSetSelection(null);
      }
    }

    // Instant placement tools
    if (activeTool === 'text') {
      const id = uuidv4();
      const next: PageData = {
        ...page,
        textBoxes: [
          ...page.textBoxes,
          {
            id,
            x: Math.max(12, Math.min(page.width - 230, pt.x)),
            y: Math.max(12, Math.min(page.height - 80, pt.y)),
            width: 220,
            height: 64,
            text: '',
            fontSize: 16,
            fontFamily: 'system-ui, sans-serif',
            color: activeColor,
            bold: false,
            italic: false,
            bgColor: 'transparent',
          },
        ],
      };
      onCommitPage(next, true);
      setEditingId(id);
      return;
    }

    if (activeTool === 'sticky') {
      const id = uuidv4();
      const next: PageData = {
        ...page,
        stickyNotes: [
          ...page.stickyNotes,
          {
            id,
            x: Math.max(12, Math.min(page.width - 210, pt.x - 100)),
            y: Math.max(12, Math.min(page.height - 170, pt.y - 40)),
            width: 200,
            height: 160,
            text: '',
            color: stickyColor,
          },
        ],
      };
      onCommitPage(next, true);
      setEditingId(id);
      return;
    }

    if (activeTool === 'sticker' && pendingSticker) {
      const next: PageData = {
        ...page,
        stickers: [
          ...page.stickers,
          {
            id: uuidv4(),
            x: Math.max(8, pt.x - 44),
            y: Math.max(8, pt.y - 44),
            width: 88,
            height: 88,
            stickerId: pendingSticker.id,
            color: pendingSticker.color,
          },
        ],
      };
      onCommitPage(next, true);
      onStickerPlaced();
      return;
    }

    e.preventDefault();
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/expired pointer capture errors on Safari iPadOS
    }

    if (activeTool === 'laser') {
      drawingModeRef.current = 'laser';
      laserTrailRef.current.push({ x: pt.x, y: pt.y, t: Date.now() });
      pumpLaser();
      return;
    }

    if (activeTool === 'eraser') {
      drawingModeRef.current = 'erase';
      eraserDirtyRef.current = false;
      const res = applyEraser(page, pt.x, pt.y, Math.max(14, activeWidth * 3), eraserMode, eraseHighlighterOnly);
      eraserWorkingPageRef.current = res.page;
      if (res.changed) {
        eraserDirtyRef.current = true;
        redrawCommittedLayers(res.page);
      }
      return;
    }

    if (activeTool === 'lasso') {
      drawingModeRef.current = 'lasso';
      livePtsRef.current = [pt];
      drawFxLayer();
      return;
    }

    if (activeTool === 'tape') {
      drawingModeRef.current = 'tape';
      liveTapeStartRef.current = { x: pt.x, y: pt.y };
      liveTapeCurRef.current = { x: pt.x, y: pt.y };
      drawFxLayer();
      return;
    }

    // Pen / Highlighter / Shape
    drawingModeRef.current = 'ink';
    livePtsRef.current = [pt];
    drawFxLayer();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingModeRef.current === 'none') return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    if (e.pointerType === 'pen') e.preventDefault();

    const native = e.nativeEvent as PointerEvent;
    const coalesced =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
    const samples = coalesced.length > 0 ? coalesced : [native];
    const canvas = fxCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / page.width;
    const scaleY = rect.height / page.height;

    const mapPt = (sp: PointerEvent): StrokePoint => ({
      x: Math.max(0, Math.min(page.width, (sp.clientX - rect.left) / scaleX)),
      y: Math.max(0, Math.min(page.height, (sp.clientY - rect.top) / scaleY)),
      pressure: sp.pointerType === 'pen' ? (sp.pressure > 0 ? sp.pressure : 0.5) : 0.5,
      tiltX: sp.tiltX,
      tiltY: sp.tiltY,
      t: Date.now(),
    });

    if (drawingModeRef.current === 'move-sel' && dragLassoRef.current) {
      const pt = mapPt(native);
      const dx = pt.x - dragLassoRef.current.startX;
      const dy = pt.y - dragLassoRef.current.startY;
      const moved = translateSelection(dragLassoRef.current.origPage, dragLassoRef.current.origSel, dx, dy);
      eraserWorkingPageRef.current = moved;
      redrawCommittedLayers(moved);
      onSetSelection({
        ...dragLassoRef.current.origSel,
        bounds: {
          ...dragLassoRef.current.origSel.bounds,
          x: dragLassoRef.current.origSel.bounds.x + dx,
          y: dragLassoRef.current.origSel.bounds.y + dy,
        },
      });
      return;
    }

    if (drawingModeRef.current === 'laser') {
      for (const s of samples) {
        const pt = mapPt(s);
        laserTrailRef.current.push({ x: pt.x, y: pt.y, t: Date.now() });
      }
      pumpLaser();
      return;
    }

    if (drawingModeRef.current === 'erase' && eraserWorkingPageRef.current) {
      let cur = eraserWorkingPageRef.current;
      let anyChange = false;
      for (const s of samples) {
        const pt = mapPt(s);
        const res = applyEraser(cur, pt.x, pt.y, Math.max(14, activeWidth * 3), eraserMode, eraseHighlighterOnly);
        if (res.changed) {
          cur = res.page;
          anyChange = true;
        }
      }
      if (anyChange) {
        eraserWorkingPageRef.current = cur;
        eraserDirtyRef.current = true;
        redrawCommittedLayers(cur);
      }
      return;
    }

    if (drawingModeRef.current === 'tape') {
      liveTapeCurRef.current = mapPt(native);
      drawFxLayer();
      return;
    }

    if (drawingModeRef.current === 'ink' || drawingModeRef.current === 'lasso') {
      for (const s of samples) {
        livePtsRef.current.push(mapPt(s));
      }
      scheduleFxDraw();
    }
  };

  const handlePointerUp = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (e && activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
      return;
    }
    activePointerIdRef.current = null;
    if (fxRafRef.current !== null) {
      cancelAnimationFrame(fxRafRef.current);
      fxRafRef.current = null;
    }
    const mode = drawingModeRef.current;
    drawingModeRef.current = 'none';

    if (mode === 'move-sel' && dragLassoRef.current) {
      if (eraserWorkingPageRef.current) {
        onCommitPage(eraserWorkingPageRef.current, true);
      }
      dragLassoRef.current = null;
      eraserWorkingPageRef.current = null;
      drawFxLayer();
      return;
    }

    if (mode === 'erase') {
      if (eraserDirtyRef.current && eraserWorkingPageRef.current) {
        onCommitPage(eraserWorkingPageRef.current, true);
      }
      eraserWorkingPageRef.current = null;
      eraserDirtyRef.current = false;
      return;
    }

    if (mode === 'tape' && liveTapeStartRef.current && liveTapeCurRef.current) {
      const a = liveTapeStartRef.current;
      const b = liveTapeCurRef.current;
      const w = Math.abs(b.x - a.x);
      const h = Math.abs(b.y - a.y);
      liveTapeStartRef.current = null;
      liveTapeCurRef.current = null;
      if (w >= 14 || h >= 14) {
        const tape: TapeItem = {
          id: uuidv4(),
          x: Math.min(a.x, b.x),
          y: Math.min(a.y, b.y),
          width: Math.max(40, w),
          height: Math.max(28, h),
          color: tapeColor,
          pattern: tapePattern,
          revealed: false,
        };
        onCommitPage({ ...page, tapes: [...page.tapes, tape] }, true);
      }
      drawFxLayer();
      return;
    }

    if (mode === 'lasso') {
      const poly = [...livePtsRef.current];
      livePtsRef.current = [];
      const sel = selectItemsInPolygon(page, poly);
      onSetSelection(sel);
      drawFxLayer();
      return;
    }

    if (mode === 'ink') {
      const pts = [...livePtsRef.current];
      livePtsRef.current = [];
      if (pts.length > 0) {
        if (activeTool === 'shape') {
          const shape: ShapeItem = recognizeShape(
            pts,
            activeColor,
            activeWidth,
            fillShapes ? `${activeColor}28` : undefined
          );
          onCommitPage({ ...page, shapes: [...page.shapes, shape] }, true);
        } else {
          const stroke: Stroke = {
            id: uuidv4(),
            tool: activeTool === 'highlighter' ? 'highlighter' : penStyle,
            color: activeColor,
            width: activeTool === 'highlighter' ? Math.max(14, activeWidth * 3.8) : activeWidth,
            opacity: activeTool === 'highlighter' ? 0.36 : 1,
            straightLine: activeTool === 'highlighter' && straightHighlighter,
            points: pts,
          };
          onCommitPage({ ...page, strokes: [...page.strokes, stroke] }, true);
        }
      }
      drawFxLayer();
    }
  };

  const toggleTape = (id: string) => {
    onCommitPage({
      ...page,
      tapes: page.tapes.map((tp) => (tp.id === id ? { ...tp, revealed: !tp.revealed } : tp)),
    }, false);
  };

  const tapePatternStyle = (tp: TapeItem): React.CSSProperties => {
    if (tp.revealed) {
      return {
        background: 'transparent',
        border: `2px dashed ${tp.color}`,
        opacity: 0.45,
      };
    }
    if (tp.pattern === 'stripes') {
      return {
        background: `repeating-linear-gradient(45deg, ${tp.color}, ${tp.color} 10px, rgba(255,255,255,0.22) 10px, rgba(255,255,255,0.22) 16px)`,
      };
    }
    if (tp.pattern === 'dots') {
      return {
        backgroundColor: tp.color,
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.45) 2px, transparent 2px)',
        backgroundSize: '12px 12px',
      };
    }
    return { backgroundColor: tp.color };
  };

  const canInteractDomOverlay = activeTool === 'hand' || activeTool === 'text' || activeTool === 'sticky' || activeTool === 'tape';

  return (
    <div
      className="page-frame"
      data-page-id={page.id}
      style={{
        width: displayW,
        height: displayH,
        transform: page.rotation ? `rotate(${page.rotation}deg)` : undefined,
        touchAction: activeTool === 'hand' || applePencilOnly ? 'pan-x pan-y pinch-zoom' : 'none',
      }}
    >
      {/* Layer 1: Paper template or PDF page */}
      <canvas ref={baseCanvasRef} className="page-layer-canvas" style={{ zIndex: 1 }} />

      {/* Layer 2: Embedded Images */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none' }}>
        {page.images.map((im) => (
          <img
            key={im.id}
            src={im.dataUrl}
            alt=""
            style={{
              position: 'absolute',
              left: im.x * zoom,
              top: im.y * zoom,
              width: im.width * zoom,
              height: im.height * zoom,
              objectFit: 'contain',
              pointerEvents: activeTool === 'hand' ? 'auto' : 'none',
            }}
          />
        ))}
      </div>

      {/* Layer 3: Highlighter (always below ink!) */}
      <canvas
        ref={hlCanvasRef}
        className="page-layer-canvas"
        style={{
          zIndex: 3,
          mixBlendMode: page.paperColor === 'dark' || page.templateId === 'dark-grid' ? 'screen' : 'multiply',
          pointerEvents: 'none',
        }}
      />

      {/* Layer 4: Ink Strokes, Shapes & Stickers */}
      <canvas ref={inkCanvasRef} className="page-layer-canvas" style={{ zIndex: 4, pointerEvents: 'none' }} />

      {/* Layer 5: Interactive Drawing / Gesture Surface */}
      <canvas
        ref={fxCanvasRef}
        className="page-layer-canvas"
        data-ink-surface="true"
        style={{
          zIndex: 5,
          cursor: activeTool === 'hand' ? 'grab' : activeTool === 'eraser' ? 'cell' : 'crosshair',
          touchAction: activeTool === 'hand' || applePencilOnly ? 'pan-x pan-y pinch-zoom' : 'none',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />

      {/* Layer 6: Text Boxes, Sticky Notes & Study Tape */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 6, pointerEvents: 'none' }}>
        {page.textBoxes.map((tb) => {
          const isEdit = editingId === tb.id;
          return (
            <div
              key={tb.id}
              style={{
                position: 'absolute',
                left: tb.x * zoom,
                top: tb.y * zoom,
                width: tb.width * zoom,
                minHeight: tb.height * zoom,
                background: tb.bgColor,
                borderRadius: 8,
                padding: `${6 * zoom}px ${8 * zoom}px`,
                border: isEdit ? '1.5px solid var(--accent)' : '1px solid transparent',
                pointerEvents: canInteractDomOverlay || isEdit ? 'auto' : 'none',
              }}
              onDoubleClick={() => setEditingId(tb.id)}
            >
              {isEdit ? (
                <div style={{ position: 'relative' }}>
                  <textarea
                    autoFocus
                    value={tb.text}
                    onChange={(e) =>
                      onCommitPage({
                        ...page,
                        textBoxes: page.textBoxes.map((x) => (x.id === tb.id ? { ...x, text: e.target.value } : x)),
                      }, false)
                    }
                    onBlur={() => setEditingId(null)}
                    style={{
                      width: '100%',
                      minHeight: Math.max(40, tb.height * zoom - 12),
                      background: 'transparent',
                      border: 'none',
                      outline: 'none',
                      resize: 'both',
                      fontSize: tb.fontSize * zoom,
                      fontFamily: tb.fontFamily,
                      fontWeight: tb.bold ? 700 : 400,
                      fontStyle: tb.italic ? 'italic' : 'normal',
                      color: tb.color,
                      lineHeight: 1.32,
                    }}
                  />
                  <button
                    type="button"
                    className="tab-close-btn"
                    style={{ position: 'absolute', top: -24, right: -4, background: 'var(--bg-surface)', boxShadow: '0 2px 6px rgba(0,0,0,0.2)' }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onCommitPage({ ...page, textBoxes: page.textBoxes.filter((x) => x.id !== tb.id) }, true);
                      setEditingId(null);
                    }}
                    aria-label="Eliminar texto"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ) : (
                <div
                  style={{
                    fontSize: tb.fontSize * zoom,
                    fontFamily: tb.fontFamily,
                    fontWeight: tb.bold ? 700 : 400,
                    fontStyle: tb.italic ? 'italic' : 'normal',
                    color: tb.color,
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.32,
                    cursor: 'text',
                  }}
                >
                  {tb.text}
                </div>
              )}
            </div>
          );
        })}

        {page.stickyNotes.map((sn) => {
          const isEdit = editingId === sn.id;
          return (
            <div
              key={sn.id}
              style={{
                position: 'absolute',
                left: sn.x * zoom,
                top: sn.y * zoom,
                width: sn.width * zoom,
                height: sn.height * zoom,
                background: STICKY_HEX[sn.color] ?? '#FEF08A',
                color: '#1F2937',
                borderRadius: 6,
                padding: `${10 * zoom}px`,
                boxShadow: '0 6px 18px rgba(0,0,0,0.14)',
                border: isEdit ? '2px solid var(--accent)' : '1px solid rgba(0,0,0,0.08)',
                pointerEvents: canInteractDomOverlay || isEdit ? 'auto' : 'none',
                display: 'flex',
                flexDirection: 'column',
              }}
              onClick={() => activeTool === 'sticky' && setEditingId(sn.id)}
              onDoubleClick={() => setEditingId(sn.id)}
            >
              {isEdit ? (
                <>
                  <textarea
                    autoFocus
                    value={sn.text}
                    onChange={(e) =>
                      onCommitPage({
                        ...page,
                        stickyNotes: page.stickyNotes.map((x) => (x.id === sn.id ? { ...x, text: e.target.value } : x)),
                      }, false)
                    }
                    onBlur={() => setEditingId(null)}
                    style={{
                      flex: 1,
                      background: 'transparent',
                      border: 'none',
                      outline: 'none',
                      resize: 'none',
                      fontSize: 13 * zoom,
                      color: '#1F2937',
                      lineHeight: 1.38,
                    }}
                  />
                  <button
                    type="button"
                    className="tab-close-btn"
                    style={{ position: 'absolute', top: 4, right: 4 }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onCommitPage({ ...page, stickyNotes: page.stickyNotes.filter((x) => x.id !== sn.id) }, true);
                      setEditingId(null);
                    }}
                    aria-label="Eliminar nota"
                  >
                    <Trash2 size={12} />
                  </button>
                </>
              ) : (
                <div style={{ fontSize: 13 * zoom, whiteSpace: 'pre-wrap', lineHeight: 1.38, overflow: 'hidden' }}>
                  {sn.text || 'Nota adhesiva...'}
                </div>
              )}
            </div>
          );
        })}

        {/* Active Recall Tape strips */}
        {page.tapes.map((tp) => (
          <button
            key={tp.id}
            type="button"
            data-tape-id={tp.id}
            data-revealed={tp.revealed ? 'true' : 'false'}
            aria-label={tp.revealed ? 'Ocultar respuesta' : 'Revelar respuesta oculta'}
            onClick={() => toggleTape(tp.id)}
            style={{
              position: 'absolute',
              left: tp.x * zoom,
              top: tp.y * zoom,
              width: tp.width * zoom,
              height: tp.height * zoom,
              borderRadius: 6,
              border: 'none',
              boxShadow: tp.revealed ? 'none' : '0 2px 8px rgba(0,0,0,0.16)',
              pointerEvents: activeTool === 'hand' || activeTool === 'tape' ? 'auto' : 'none',
              cursor: 'pointer',
              transition: 'opacity 0.2s ease, background 0.2s ease',
              ...tapePatternStyle(tp),
            }}
          />
        ))}
      </div>
    </div>
  );
}
