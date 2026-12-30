import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  Eraser,
  Hand,
  Highlighter,
  PenTool,
  Shapes,
  StickyNote,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type { AppSettings, DocumentItem, PageData, StickyColor, Stroke, StrokePoint } from '../../types/models';
import { t } from '../../i18n/translations';
import { createEmptyPage, db, getDocumentPages, savePage } from '../../db/database';
import { drawShapeOnCanvas, drawStrokeOnCanvas } from '../../engine/inkRenderer';
import { recognizeShape } from '../../engine/shapeRecognizer';
import { applyEraser } from '../../engine/eraserEngine';
import { renderPageSnapshotDataUrl, triggerBlobDownload } from '../../engine/pdfService';

const STICKY_HEX: Record<StickyColor, string> = {
  yellow: '#FEF08A',
  pink: '#FBCFE8',
  blue: '#BAE6FD',
  green: '#BBF7D0',
  purple: '#DDD6FE',
};

interface WhiteboardWorkspaceProps {
  doc: DocumentItem;
  appSettings: AppSettings;
  onUpdateDoc: (next: DocumentItem) => void;
  onNotify: (msg: string) => void;
}

export function WhiteboardWorkspace({ doc, appSettings, onUpdateDoc, onNotify }: WhiteboardWorkspaceProps) {
  const lang = appSettings.language;
  const [page, setPage] = useState<PageData | null>(null);
  const [tool, setTool] = useState<'hand' | 'pen' | 'highlighter' | 'shape' | 'eraser' | 'sticky'>('pen');
  const [color, setColor] = useState('#007AFF');
  const [cam, setCam] = useState(doc.whiteboardViewport ?? { x: 860, y: 460, zoom: 1 });
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const livePtsRef = useRef<StrokePoint[]>([]);
  const modeRef = useRef<'none' | 'pan' | 'draw' | 'erase'>('none');
  const activePointerIdRef = useRef<number | null>(null);
  const panStartRef = useRef({ sx: 0, sy: 0, cx: 0, cy: 0 });
  const workingPageRef = useRef<PageData | null>(null);

  useEffect(() => {
    (async () => {
      const list = await getDocumentPages(doc.id);
      if (list.length > 0) {
        setPage(list[0]);
      } else {
        const p = createEmptyPage(doc.id, 0, 'dot-grid', 'white', 2400, 1600);
        await db.pages.put(p);
        setPage(p);
      }
    })();
  }, [doc.id]);

  const drawCanvas = useCallback(
    (srcPage: PageData | null) => {
      const canvas = canvasRef.current;
      if (!canvas || !srcPage) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const computedBg =
        (containerRef.current && getComputedStyle(containerRef.current).backgroundColor) ||
        getComputedStyle(document.body).backgroundColor;
      ctx.fillStyle =
        computedBg && computedBg !== 'rgba(0, 0, 0, 0)' && computedBg !== 'transparent'
          ? computedBg
          : '#EEF2F7';
      ctx.fillRect(0, 0, cw, ch);

      // Infinite adaptive dot grid
      const step = 32 * cam.zoom;
      if (step >= 10) {
        const ox = ((-cam.x * cam.zoom) % step + step) % step;
        const oy = ((-cam.y * cam.zoom) % step + step) % step;
        ctx.fillStyle = 'rgba(100, 116, 139, 0.28)';
        for (let x = ox; x < cw; x += step) {
          for (let y = oy; y < ch; y += step) {
            ctx.beginPath();
            ctx.arc(x, y, 1.35, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      ctx.translate(-cam.x * cam.zoom, -cam.y * cam.zoom);
      ctx.scale(cam.zoom, cam.zoom);

      // Highlighters
      for (const s of srcPage.strokes) {
        if (s.tool === 'highlighter') drawStrokeOnCanvas(ctx, s, appSettings.pressureSensitivity);
      }
      // Shapes
      for (const sh of srcPage.shapes) drawShapeOnCanvas(ctx, sh);
      // Ink
      for (const s of srcPage.strokes) {
        if (s.tool !== 'highlighter') drawStrokeOnCanvas(ctx, s, appSettings.pressureSensitivity);
      }

      // Live stroke
      if (modeRef.current === 'draw' && livePtsRef.current.length > 0) {
        drawStrokeOnCanvas(
          ctx,
          {
            id: 'live',
            tool: tool === 'highlighter' ? 'highlighter' : 'fountain',
            color,
            width: tool === 'highlighter' ? 18 : 3.2,
            opacity: tool === 'highlighter' ? 0.35 : 1,
            points: livePtsRef.current,
          },
          appSettings.pressureSensitivity
        );
      }
      ctx.restore();
    },
    [cam, tool, color, appSettings.pressureSensitivity, appSettings.theme]
  );

  useEffect(() => {
    drawCanvas(page);
  }, [page, drawCanvas]);

  // Native 2-finger pinch-to-zoom (iPad Safari) and ctrlKey wheel zoom
  const camZoomRef = useRef(cam.zoom);
  camZoomRef.current = cam.zoom;
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let pinchStartDist = 0;
    let pinchStartZoom = 1;
    const dist = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchStartDist = dist(e.touches[0], e.touches[1]);
        pinchStartZoom = camZoomRef.current;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist > 10) {
        e.preventDefault();
        const ratio = dist(e.touches[0], e.touches[1]) / pinchStartDist;
        const nextZoom = Math.max(0.35, Math.min(2.5, pinchStartZoom * ratio));
        setCam((c) => ({ ...c, zoom: Number(nextZoom.toFixed(2)) }));
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchStartDist = 0;
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = -e.deltaY * 0.004;
        const nextZoom = Math.max(0.35, Math.min(2.5, camZoomRef.current * (1 + delta)));
        setCam((c) => ({ ...c, zoom: Number(nextZoom.toFixed(2)) }));
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, []);

  const toWorld = (e: React.PointerEvent): StrokePoint => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / cam.zoom + cam.x,
      y: (e.clientY - rect.top) / cam.zoom + cam.y,
      pressure: e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5,
      t: Date.now(),
    };
  };

  const commit = (next: PageData) => {
    setPage(next);
    savePage(next).catch(() => {});
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!page) return;
    const isPen = e.pointerType === 'pen';
    if (modeRef.current !== 'none' && !isPen) return;
    if (tool === 'hand' || (!isPen && appSettings.applePencilOnly && e.pointerType === 'touch')) {
      activePointerIdRef.current = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic/expired pointer capture errors on Safari iPadOS
      }
      modeRef.current = 'pan';
      panStartRef.current = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y };
      return;
    }

    const pt = toWorld(e);
    if (tool === 'sticky') {
      commit({
        ...page,
        stickyNotes: [
          ...page.stickyNotes,
          { id: uuidv4(), x: pt.x - 100, y: pt.y - 60, width: 210, height: 140, text: 'Nueva idea...', color: 'yellow' },
        ],
      });
      return;
    }

    e.preventDefault();
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic/expired pointer capture errors on Safari iPadOS
    }
    if (tool === 'eraser') {
      modeRef.current = 'erase';
      workingPageRef.current = applyEraser(page, pt.x, pt.y, 18 / cam.zoom, 'stroke', false).page;
      drawCanvas(workingPageRef.current);
      return;
    }
    modeRef.current = 'draw';
    livePtsRef.current = [pt];
    drawCanvas(page);
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (modeRef.current === 'none') return;
    if (activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    if (e.pointerType === 'pen') e.preventDefault();
    if (modeRef.current === 'pan') {
      const dx = (e.clientX - panStartRef.current.sx) / cam.zoom;
      const dy = (e.clientY - panStartRef.current.sy) / cam.zoom;
      setCam((c) => ({ ...c, x: panStartRef.current.cx - dx, y: panStartRef.current.cy - dy }));
      return;
    }
    const pt = toWorld(e);
    if (modeRef.current === 'erase' && workingPageRef.current) {
      workingPageRef.current = applyEraser(workingPageRef.current, pt.x, pt.y, 18 / cam.zoom, 'stroke', false).page;
      drawCanvas(workingPageRef.current);
      return;
    }
    if (modeRef.current === 'draw') {
      livePtsRef.current.push(pt);
      drawCanvas(page);
    }
  };

  const onUp = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (e && activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) return;
    activePointerIdRef.current = null;
    const m = modeRef.current;
    modeRef.current = 'none';
    if (m === 'pan') {
      onUpdateDoc({ ...doc, whiteboardViewport: cam });
      return;
    }
    if (m === 'erase' && workingPageRef.current) {
      commit(workingPageRef.current);
      workingPageRef.current = null;
      return;
    }
    if (m === 'draw' && page) {
      const pts = [...livePtsRef.current];
      livePtsRef.current = [];
      if (pts.length > 0) {
        if (tool === 'shape') {
          commit({ ...page, shapes: [...page.shapes, recognizeShape(pts, color, 3)] });
        } else {
          const stroke: Stroke = {
            id: uuidv4(),
            tool: tool === 'highlighter' ? 'highlighter' : 'fountain',
            color,
            width: tool === 'highlighter' ? 18 : 3.2,
            opacity: tool === 'highlighter' ? 0.35 : 1,
            points: pts,
          };
          commit({ ...page, strokes: [...page.strokes, stroke] });
        }
      }
    }
  };

  const exportPng = async () => {
    if (!page) return;
    const url = await renderPageSnapshotDataUrl(page, undefined, undefined, 1600);
    const res = await fetch(url);
    triggerBlobDownload(await res.blob(), `${doc.title}.png`);
    onNotify('PNG descargado');
  };

  return (
    <div className="editor-shell">
      <div className="gn-toolbar" style={{ justifyContent: 'space-between' }}>
        <div className="gn-toolbar-group">
          <button type="button" className="tool-btn" aria-pressed={tool === 'pen'} onClick={() => setTool('pen')} title={t(lang, 'toolPen')}><PenTool size={17} /></button>
          <button type="button" className="tool-btn" aria-pressed={tool === 'highlighter'} onClick={() => setTool('highlighter')} title={t(lang, 'toolHighlighter')}><Highlighter size={17} /></button>
          <button type="button" className="tool-btn" aria-pressed={tool === 'shape'} onClick={() => setTool('shape')} title={t(lang, 'toolShape')}><Shapes size={17} /></button>
          <button type="button" className="tool-btn" aria-pressed={tool === 'eraser'} onClick={() => setTool('eraser')} title={t(lang, 'toolEraser')}><Eraser size={17} /></button>
          <button type="button" className="tool-btn" aria-pressed={tool === 'sticky'} onClick={() => setTool('sticky')} title={t(lang, 'toolSticky')}><StickyNote size={17} /></button>
          <button type="button" className="tool-btn" aria-pressed={tool === 'hand'} onClick={() => setTool('hand')} title={t(lang, 'toolHand')}><Hand size={17} /></button>
          <span className="gn-toolbar-sep" />
          {['#111827', '#007AFF', '#16A34A', '#EC4899', '#F59E0B'].map((c) => (
            <button key={c} type="button" className="swatch-dot-btn" aria-pressed={color === c} onClick={() => setColor(c)}>
              <span className="swatch-dot-inner" style={{ background: c }} />
            </button>
          ))}
        </div>

        <div className="gn-toolbar-group">
          <button type="button" className="btn-secondary" style={{ minHeight: 32, fontSize: 12 }} onClick={() => setCam({ x: 860, y: 460, zoom: 1 })}>
            <Crosshair size={14} /> {t(lang, 'wbFit')}
          </button>
          <button type="button" className="btn-secondary" style={{ minHeight: 32, fontSize: 12 }} onClick={exportPng}>
            <Download size={14} /> {t(lang, 'wbExportPng')}
          </button>
        </div>
      </div>

      <div ref={containerRef} style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none', cursor: tool === 'hand' ? 'grab' : 'crosshair' }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        />

        {/* Whiteboard Sticky Notes overlay */}
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
          {page?.stickyNotes.map((sn) => (
            <textarea
              key={sn.id}
              value={sn.text}
              onChange={(e) =>
                commit({
                  ...page,
                  stickyNotes: page.stickyNotes.map((x) => (x.id === sn.id ? { ...x, text: e.target.value } : x)),
                })
              }
              style={{
                position: 'absolute',
                left: (sn.x - cam.x) * cam.zoom,
                top: (sn.y - cam.y) * cam.zoom,
                width: sn.width * cam.zoom,
                height: sn.height * cam.zoom,
                background: STICKY_HEX[sn.color] ?? '#FEF08A',
                color: '#1F2937',
                border: '1px solid rgba(0,0,0,0.12)',
                borderRadius: 8,
                padding: 10 * cam.zoom,
                fontSize: 13 * cam.zoom,
                boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
                resize: 'none',
                pointerEvents: 'auto',
              }}
            />
          ))}
        </div>

        <div className="zoom-pill">
          <button type="button" className="tab-close-btn" onClick={() => setCam((c) => ({ ...c, zoom: Math.max(0.4, Number((c.zoom - 0.15).toFixed(2))) }))}><ZoomOut size={15} /></button>
          <span style={{ fontSize: 12, fontWeight: 700, minWidth: 42, textAlign: 'center' }}>{Math.round(cam.zoom * 100)}%</span>
          <button type="button" className="tab-close-btn" onClick={() => setCam((c) => ({ ...c, zoom: Math.min(2.4, Number((c.zoom + 0.15).toFixed(2))) }))}><ZoomIn size={15} /></button>
        </div>
      </div>
    </div>
  );
}
