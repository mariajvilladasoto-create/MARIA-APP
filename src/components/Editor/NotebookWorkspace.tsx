import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Copy,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type {
  AISettings,
  AppSettings,
  AudioClip,
  DocumentItem,
  EditorTool,
  EraserMode,
  Flashcard,
  PageData,
  PaperTemplateId,
  PenStyle,
  SelectionState,
  StickyColor,
  Stroke,
  TapeItem,
} from '../../types/models';
import { t } from '../../i18n/translations';
import { createEmptyPage, db, getDocumentPages, savePage } from '../../db/database';
import {
  deleteSelection,
  duplicateSelection,
  recolorSelection,
  scaleSelection,
} from '../../engine/lassoEngine';
import {
  exportDocumentToPdf,
  inspectPdfBuffer,
  renderPageSnapshotDataUrl,
  triggerBlobDownload,
} from '../../engine/pdfService';
import { bestMedal } from '../../engine/examEngine';
import { Toolbar } from './Toolbar';
import { PageSurface } from './PageSurface';
import { PageSidebar } from './PageSidebar';
import { ZoomWindow } from './ZoomWindow';
import { AIPanel } from './AIPanel';
import { AudioRecorderBar } from './AudioRecorderBar';
import { ExportDialog } from './ExportDialog';
import { ExamToolbar } from './ExamToolbar';
import { ExamGradingModal } from './ExamGradingModal';

interface NotebookWorkspaceProps {
  doc: DocumentItem;
  appSettings: AppSettings;
  aiSettings: AISettings;
  onUpdateAppSettings: (patch: Partial<AppSettings>) => void;
  onUpdateDoc: (next: DocumentItem) => void;
  onOpenSettings: () => void;
  onCreateDeckFromAI: (title: string, cards: Array<Pick<Flashcard, 'frontText' | 'backText'>>) => void;
  onExportBackup: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function NotebookWorkspace({
  doc,
  appSettings,
  aiSettings,
  onUpdateAppSettings,
  onUpdateDoc,
  onOpenSettings,
  onCreateDeckFromAI,
  onExportBackup,
  onNotify,
}: NotebookWorkspaceProps) {
  const lang = appSettings.language;
  const [pages, setPages] = useState<PageData[]>([]);
  const [activePageId, setActivePageId] = useState<string>('');
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | undefined>();
  const [clips, setClips] = useState<AudioClip[]>([]);

  // Tool state
  const [activeTool, setActiveTool] = useState<EditorTool>('pen');
  const [penStyle, setPenStyle] = useState<PenStyle>('fountain');
  const [eraserMode, setEraserMode] = useState<EraserMode>('precision');
  const [eraseHighlighterOnly, setEraseHighlighterOnly] = useState(false);
  const [straightHighlighter, setStraightHighlighter] = useState(true);
  const [fillShapes, setFillShapes] = useState(false);
  const [activeColor, setActiveColor] = useState(appSettings.quickColors[0]);
  const [activeWidth, setActiveWidth] = useState(appSettings.quickWidths[0]);
  const [tapeColor, setTapeColor] = useState('#EC4899');
  const [tapePattern, setTapePattern] = useState<TapeItem['pattern']>('stripes');
  const [stickyColor, setStickyColor] = useState<StickyColor>('yellow');
  const [pendingSticker, setPendingSticker] = useState<{ id: string; color: string } | null>(null);
  const [selection, setSelection] = useState<SelectionState | null>(null);

  // Panels & view
  const [zoom, setZoom] = useState(0.95);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [examGradingOpen, setExamGradingOpen] = useState(false);
  const [examSessionResult, setExamSessionResult] = useState<{
    mode: 'exam' | 'practice';
    elapsedSeconds: number;
    targetSeconds: number;
  } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [zoomWindowOpen, setZoomWindowOpen] = useState(false);
  const [zoomBox, setZoomBox] = useState({ x: 40, y: 120, w: 320, h: 120 });
  const [exportOpen, setExportOpen] = useState(false);

  // Undo / redo history per document session
  const [undoStack, setUndoStack] = useState<PageData[]>([]);
  const [redoStack, setRedoStack] = useState<PageData[]>([]);
  const viewportRef = useRef<HTMLDivElement>(null);

  const loadData = useCallback(async () => {
    const loadedPages = await getDocumentPages(doc.id);
    if (loadedPages.length === 0) {
      const p = createEmptyPage(doc.id, 0, doc.type === 'planner' ? 'planner-year-2027' : 'lined-medium');
      await db.pages.put(p);
      setPages([p]);
      setActivePageId(p.id);
    } else {
      setPages(loadedPages);
      setActivePageId((prev) => (loadedPages.some((p) => p.id === prev) ? prev : loadedPages[0].id));
    }

    if (doc.pdfBlobId) {
      const blob = await db.blobs.get(doc.pdfBlobId);
      setPdfBuffer(blob?.data);
    } else {
      setPdfBuffer(undefined);
    }

    const docClips = await db.audioClips.where('documentId').equals(doc.id).toArray();
    setClips(docClips.sort((a, b) => b.createdAt - a.createdAt));
  }, [doc.id, doc.pdfBlobId, doc.type]);

  useEffect(() => {
    loadData();
    setUndoStack([]);
    setRedoStack([]);
    setSelection(null);
  }, [loadData]);

  // Fit page nicely on iPad portrait / landscape on initial mount
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const avail = vp.clientWidth - 48;
    if (avail > 0) {
      const fit = Math.min(1.1, Math.max(0.45, avail / 768));
      setZoom(Number(fit.toFixed(2)));
    }
  }, [doc.id]);

  // Native 2-finger pinch-to-zoom (iPad Safari) and ctrlKey trackpad pinch
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    let pinchStartDist = 0;
    let pinchStartZoom = 1;

    const dist = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchStartDist = dist(e.touches[0], e.touches[1]);
        pinchStartZoom = zoomRef.current;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist > 10) {
        e.preventDefault();
        const ratio = dist(e.touches[0], e.touches[1]) / pinchStartDist;
        const next = Math.max(0.4, Math.min(2.6, pinchStartZoom * ratio));
        setZoom(Number(next.toFixed(2)));
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStartDist = 0;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = -e.deltaY * 0.004;
        const next = Math.max(0.4, Math.min(2.6, zoomRef.current * (1 + delta)));
        setZoom(Number(next.toFixed(2)));
      }
    };

    vp.addEventListener('touchstart', onTouchStart, { passive: true });
    vp.addEventListener('touchmove', onTouchMove, { passive: false });
    vp.addEventListener('touchend', onTouchEnd, { passive: true });
    vp.addEventListener('touchcancel', onTouchEnd, { passive: true });
    vp.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      vp.removeEventListener('touchstart', onTouchStart);
      vp.removeEventListener('touchmove', onTouchMove);
      vp.removeEventListener('touchend', onTouchEnd);
      vp.removeEventListener('touchcancel', onTouchEnd);
      vp.removeEventListener('wheel', onWheel);
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (document.activeElement?.tagName === 'TEXTAREA' || document.activeElement?.tagName === 'INPUT') return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0];
  const activePageIdx = Math.max(0, pages.findIndex((p) => p.id === activePage?.id));

  const commitPage = (next: PageData, pushUndo = true) => {
    const prev = pages.find((p) => p.id === next.id);
    if (pushUndo && prev) {
      setUndoStack((s) => [...s.slice(-39), structuredClone(prev)]);
      setRedoStack([]);
    }
    setPages((list) => list.map((p) => (p.id === next.id ? next : p)));
    savePage(next).catch(() => {});
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    const current = pages.find((p) => p.id === prev.id);
    setUndoStack((s) => s.slice(0, -1));
    if (current) setRedoStack((s) => [...s, structuredClone(current)]);
    setPages((list) => list.map((p) => (p.id === prev.id ? prev : p)));
    savePage(prev).catch(() => {});
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nxt = redoStack[redoStack.length - 1];
    const current = pages.find((p) => p.id === nxt.id);
    setRedoStack((s) => s.slice(0, -1));
    if (current) setUndoStack((s) => [...s, structuredClone(current)]);
    setPages((list) => list.map((p) => (p.id === nxt.id ? nxt : p)));
    savePage(nxt).catch(() => {});
  };

  const handleAddPage = async (templateId?: PaperTemplateId) => {
    const tpl = templateId ?? activePage?.templateId ?? 'lined-medium';
    const col = activePage?.paperColor ?? 'white';
    const newPage = createEmptyPage(doc.id, pages.length, tpl, col, activePage?.width ?? 768, activePage?.height ?? 1024);
    await db.pages.put(newPage);
    setPages((list) => [...list, newPage]);
    setActivePageId(newPage.id);
    onNotify(lang === 'es' ? 'Nueva página añadida' : 'New page added');
  };

  const handleDuplicatePage = async (pageId: string) => {
    const orig = pages.find((p) => p.id === pageId);
    if (!orig) return;
    const clone: PageData = { ...structuredClone(orig), id: uuidv4(), order: pages.length, updatedAt: Date.now() };
    await db.pages.put(clone);
    setPages((list) => [...list, clone]);
    setActivePageId(clone.id);
  };

  const handleRotatePage = async (pageId: string) => {
    const orig = pages.find((p) => p.id === pageId);
    if (!orig) return;
    commitPage({ ...orig, rotation: (orig.rotation + 90) % 360 }, true);
  };

  const handleDeletePage = async (pageId: string) => {
    if (pages.length <= 1) return;
    await db.pages.delete(pageId);
    const remaining = pages.filter((p) => p.id !== pageId).map((p, i) => ({ ...p, order: i }));
    await db.pages.bulkPut(remaining);
    setPages(remaining);
    if (activePageId === pageId) setActivePageId(remaining[0]?.id ?? '');
  };

  const handleMovePage = async (pageId: string, dir: -1 | 1) => {
    const idx = pages.findIndex((p) => p.id === pageId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= pages.length) return;
    const reordered = [...pages];
    const [item] = reordered.splice(idx, 1);
    reordered.splice(target, 0, item);
    const updated = reordered.map((p, i) => ({ ...p, order: i }));
    setPages(updated);
    await db.pages.bulkPut(updated);
  };

  const handleImagePicked = (file: File) => {
    if (!activePage) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const maxW = Math.min(380, activePage.width * 0.65);
        const ratio = img.width > 0 ? img.height / img.width : 1;
        commitPage({
          ...activePage,
          images: [
            ...activePage.images,
            {
              id: uuidv4(),
              x: 80,
              y: 120,
              width: maxW,
              height: Math.round(maxW * ratio),
              dataUrl: reader.result as string,
            },
          ],
        }, true);
        onNotify('Imagen insertada');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleExportPdf = async () => {
    const bytes = await exportDocumentToPdf(doc, pages, pdfBuffer);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    triggerBlobDownload(new Blob([copy], { type: 'application/pdf' }), `${doc.title}.pdf`);
    onNotify('PDF exportado correctamente');
  };

  const handleExportPng = async () => {
    if (!activePage) return;
    const dataUrl = await renderPageSnapshotDataUrl(activePage, doc.pdfBlobId, pdfBuffer, 1600);
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    triggerBlobDownload(blob, `${doc.title}-p${activePageIdx + 1}.png`);
    onNotify('PNG descargado');
  };

  const captureContextForAI = async () => {
    if (!activePage) return { text: '', imageDataUrl: '' };
    const textParts = [
      activePage.pdfText ?? '',
      ...activePage.textBoxes.map((tb) => tb.text),
      ...activePage.stickyNotes.map((sn) => sn.text),
    ].filter(Boolean);
    const imageDataUrl = await renderPageSnapshotDataUrl(activePage, doc.pdfBlobId, pdfBuffer, 1024);
    return { text: textParts.join('\n'), imageDataUrl };
  };

  const scrollToPage = (pageId: string) => {
    setActivePageId(pageId);
    const el = viewportRef.current?.querySelector(`[data-page-id="${pageId}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCommitZoomStroke = (stroke: Stroke) => {
    if (!activePage) return;
    commitPage({ ...activePage, strokes: [...activePage.strokes, stroke] }, true);
  };

  const insertCleanTextOnActivePage = (text: string) => {
    if (!activePage) return;
    commitPage(
      {
        ...activePage,
        textBoxes: [
          ...activePage.textBoxes,
          {
            id: uuidv4(),
            x: 56,
            y: 90,
            width: 560,
            height: 220,
            text,
            fontSize: 13.5,
            fontFamily: 'system-ui, sans-serif',
            color: '#1E293B',
            bold: false,
            italic: false,
            bgColor: 'rgba(238,242,255,0.94)',
          },
        ],
      },
      true
    );
    onNotify('Contenido insertado en la página');
  };

  const handleAttachMarkScheme = async (file: File) => {
    if (!doc.examMeta) return;
    const buffer = await file.arrayBuffer();
    const blobId = uuidv4();
    await db.blobs.put({ id: blobId, mimeType: 'application/pdf', data: buffer });
    onUpdateDoc({
      ...doc,
      updatedAt: Date.now(),
      examMeta: {
        ...doc.examMeta,
        markSchemeBlobId: blobId,
        markSchemeFileName: file.name,
      },
    });
    onNotify(`Mark Scheme adjuntado: ${file.name}`);
  };

  const captureExamContext = async () => {
    const textChunks: string[] = [];
    const pageImages: string[] = [];
    for (const p of pages.slice(0, 4)) {
      const pText = [
        p.pdfText ?? '',
        ...p.textBoxes.map((tb) => tb.text),
        ...p.stickyNotes.map((sn) => sn.text),
      ]
        .filter(Boolean)
        .join('\n');
      if (pText) textChunks.push(`--- Página ${p.order + 1} ---\n${pText}`);
      const snap = await renderPageSnapshotDataUrl(p, doc.pdfBlobId);
      pageImages.push(snap);
    }
    let attachedMarkSchemeText: string | undefined;
    if (doc.examMeta?.markSchemeBlobId) {
      const msBlob = await db.blobs.get(doc.examMeta.markSchemeBlobId);
      if (msBlob) {
        const meta = await inspectPdfBuffer(msBlob.data);
        attachedMarkSchemeText = meta.pages
          .map((mp, idx) => `--- MS p.${idx + 1} ---\n${mp.text}`)
          .join('\n\n');
      }
    }
    return {
      studentText: textChunks.join('\n\n'),
      pageImages,
      attachedMarkSchemeText,
    };
  };

  return (
    <div className="editor-shell">
      <Toolbar
        lang={lang}
        activeTool={activeTool}
        penStyle={penStyle}
        eraserMode={eraserMode}
        eraseHighlighterOnly={eraseHighlighterOnly}
        straightHighlighter={straightHighlighter}
        fillShapes={fillShapes}
        activeColor={activeColor}
        activeWidth={activeWidth}
        quickColors={appSettings.quickColors}
        quickWidths={appSettings.quickWidths}
        tapeColor={tapeColor}
        tapePattern={tapePattern}
        stickyColor={stickyColor}
        applePencilOnly={appSettings.applePencilOnly}
        zoomWindowOpen={zoomWindowOpen}
        sidebarOpen={sidebarOpen}
        aiOpen={aiOpen}
        audioOpen={audioOpen}
        isBookmarked={Boolean(activePage?.bookmarked)}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onSelectTool={(tool) => {
          setActiveTool(tool);
          if (tool !== 'lasso') setSelection(null);
        }}
        onSelectPenStyle={setPenStyle}
        onSelectEraserMode={setEraserMode}
        onToggleEraseHighlighterOnly={() => setEraseHighlighterOnly((v) => !v)}
        onClearPageInk={() => activePage && commitPage({ ...activePage, strokes: [], shapes: [] }, true)}
        onToggleStraightHighlighter={() => setStraightHighlighter((v) => !v)}
        onToggleFillShapes={() => setFillShapes((v) => !v)}
        onSelectColor={setActiveColor}
        onUpdateQuickColor={(idx, c) => {
          const next = [...appSettings.quickColors] as [string, string, string];
          next[idx] = c;
          onUpdateAppSettings({ quickColors: next });
        }}
        onSelectWidth={setActiveWidth}
        onUpdateQuickWidth={(idx, w) => {
          const next = [...appSettings.quickWidths] as [number, number, number];
          next[idx] = w;
          onUpdateAppSettings({ quickWidths: next });
        }}
        onSelectTapeColor={setTapeColor}
        onSelectTapePattern={setTapePattern}
        onRevealAllTape={() =>
          activePage &&
          commitPage({ ...activePage, tapes: activePage.tapes.map((tp) => ({ ...tp, revealed: true })) }, false)
        }
        onHideAllTape={() =>
          activePage &&
          commitPage({ ...activePage, tapes: activePage.tapes.map((tp) => ({ ...tp, revealed: false })) }, false)
        }
        onSelectSticker={(id, color) => {
          setPendingSticker({ id, color });
          setActiveTool('sticker');
          onNotify('Toca la página para pegar el sticker');
        }}
        onSelectStickyColor={setStickyColor}
        onImageFilePicked={handleImagePicked}
        onTogglePalmRejection={() => onUpdateAppSettings({ applePencilOnly: !appSettings.applePencilOnly })}
        onToggleZoomWindow={() => setZoomWindowOpen((v) => !v)}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onToggleAI={() => setAiOpen((v) => !v)}
        onToggleAudio={() => setAudioOpen((v) => !v)}
        onToggleBookmark={() =>
          activePage && commitPage({ ...activePage, bookmarked: !activePage.bookmarked }, false)
        }
        onUndo={handleUndo}
        onRedo={handleRedo}
        onAddPage={() => handleAddPage()}
        onExport={() => setExportOpen(true)}
      />

      {doc.examMeta && (
        <ExamToolbar
          lang={lang}
          examMeta={doc.examMeta}
          onAttachMarkScheme={handleAttachMarkScheme}
          onFinishExam={(res) => {
            setExamSessionResult(res);
            setExamGradingOpen(true);
          }}
          onNotify={onNotify}
        />
      )}

      {audioOpen && activePage && (
        <AudioRecorderBar
          lang={lang}
          customAiLanguage={appSettings.customAiLanguage}
          documentId={doc.id}
          activePageId={activePage.id}
          pageNumber={activePageIdx + 1}
          clips={clips}
          aiSettings={aiSettings}
          onClipsChanged={loadData}
          onInsertTextToPage={insertCleanTextOnActivePage}
          onClose={() => setAudioOpen(false)}
          onNotify={onNotify}
        />
      )}

      {/* Floating Lasso Action Bar */}
      {selection && activePage && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 14px',
            background: 'var(--bg-surface)',
            borderBottom: '1px solid var(--accent)',
            fontSize: 12.5,
            flexWrap: 'wrap',
          }}
        >
          <strong style={{ color: 'var(--accent)' }}>{t(lang, 'lassoMoveHint')}</strong>
          <button type="button" className="btn-secondary" style={{ minHeight: 28, padding: '0 8px' }} onClick={() => commitPage(scaleSelection(activePage, selection, 0.9), true)}>
            <Minus size={13} />
          </button>
          <button type="button" className="btn-secondary" style={{ minHeight: 28, padding: '0 8px' }} onClick={() => commitPage(scaleSelection(activePage, selection, 1.12), true)}>
            <Plus size={13} />
          </button>
          {['#111827', '#007AFF', '#E11D48', '#16A34A', '#7C3AED'].map((c) => (
            <button key={c} type="button" className="swatch-dot-btn" onClick={() => commitPage(recolorSelection(activePage, selection, c), true)}>
              <span className="swatch-dot-inner" style={{ background: c, width: 16, height: 16 }} />
            </button>
          ))}
          <button
            type="button"
            className="btn-secondary"
            style={{ minHeight: 28, fontSize: 12, padding: '0 10px' }}
            onClick={() => {
              const dup = duplicateSelection(activePage, selection);
              commitPage(dup.page, true);
              setSelection(dup.selection);
            }}
          >
            <Copy size={13} /> {t(lang, 'duplicate')}
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ minHeight: 28, fontSize: 12, padding: '0 10px', color: '#7C3AED' }}
            onClick={() => setAiOpen(true)}
          >
            <Sparkles size={13} /> {t(lang, 'askAI')}
          </button>
          <button
            type="button"
            className="btn-danger"
            style={{ minHeight: 28, fontSize: 12, padding: '0 10px' }}
            onClick={() => {
              commitPage(deleteSelection(activePage, selection), true);
              setSelection(null);
            }}
          >
            <Trash2 size={13} /> {t(lang, 'delete')}
          </button>
        </div>
      )}

      <div className="editor-body">
        {sidebarOpen && (
          <PageSidebar
            lang={lang}
            pages={pages}
            activePageId={activePage?.id ?? ''}
            outlines={doc.outlines ?? []}
            onClose={() => setSidebarOpen(false)}
            onSelectPage={scrollToPage}
            onAddPage={(tpl) => handleAddPage(tpl)}
            onDuplicatePage={handleDuplicatePage}
            onRotatePage={handleRotatePage}
            onDeletePage={handleDeletePage}
            onMovePage={handleMovePage}
            onAddOutline={(title, pageId, parentId) => {
              const next = {
                ...doc,
                outlines: [...(doc.outlines ?? []), { id: uuidv4(), title, pageId, parentId }],
                updatedAt: Date.now(),
              };
              onUpdateDoc(next);
            }}
            onToggleOutlineCollapse={(id) => {
              const next = {
                ...doc,
                outlines: (doc.outlines ?? []).map((o) => (o.id === id ? { ...o, collapsed: !o.collapsed } : o)),
              };
              onUpdateDoc(next);
            }}
            onDeleteOutline={(id) => {
              const next = {
                ...doc,
                outlines: (doc.outlines ?? []).filter((o) => o.id !== id && o.parentId !== id),
              };
              onUpdateDoc(next);
            }}
          />
        )}

        <div ref={viewportRef} className="canvas-viewport">
          {pages.map((p) => (
            <PageSurface
              key={p.id}
              page={p}
              pdfBlobId={doc.pdfBlobId}
              pdfBuffer={pdfBuffer}
              zoom={zoom}
              activeTool={activeTool}
              penStyle={penStyle}
              eraserMode={eraserMode}
              eraseHighlighterOnly={eraseHighlighterOnly}
              straightHighlighter={straightHighlighter}
              fillShapes={fillShapes}
              activeColor={activeColor}
              activeWidth={activeWidth}
              tapeColor={tapeColor}
              tapePattern={tapePattern}
              pendingSticker={pendingSticker}
              stickyColor={stickyColor}
              applePencilOnly={appSettings.applePencilOnly}
              pressureSensitivity={appSettings.pressureSensitivity}
              selection={p.id === activePage?.id ? selection : null}
              zoomBox={zoomWindowOpen && p.id === activePage?.id ? zoomBox : null}
              onMoveZoomBox={(x, y) => setZoomBox((b) => ({ ...b, x, y }))}
              onCommitPage={commitPage}
              onSetSelection={setSelection}
              onStickerPlaced={() => {
                setPendingSticker(null);
                setActiveTool('hand');
              }}
              onFocusPage={() => setActivePageId(p.id)}
            />
          ))}
        </div>

        {aiOpen && (
          <AIPanel
            lang={lang}
            customAiLanguage={appSettings.customAiLanguage}
            aiSettings={aiSettings}
            onClose={() => setAiOpen(false)}
            onOpenSettings={onOpenSettings}
            onCaptureContext={captureContextForAI}
            onInsertTextToPage={insertCleanTextOnActivePage}
            onCreateDeckFromCards={(cards) => {
              onCreateDeckFromAI(`${doc.title} — IA`, cards);
              onNotify(`Mazo creado con ${cards.length} flashcards`);
            }}
          />
        )}
      </div>

      {/* Zoom Window dock */}
      {zoomWindowOpen && activePage && (
        <ZoomWindow
          lang={lang}
          page={activePage}
          regionX={zoomBox.x}
          regionY={zoomBox.y}
          regionW={zoomBox.w}
          regionH={zoomBox.h}
          penStyle={penStyle}
          activeColor={activeColor}
          activeWidth={activeWidth}
          applePencilOnly={appSettings.applePencilOnly}
          pressureSensitivity={appSettings.pressureSensitivity}
          autoAdvance={appSettings.autoAdvanceZoom}
          onMoveRegion={(x, y) => setZoomBox((b) => ({ ...b, x, y }))}
          onCommitStroke={handleCommitZoomStroke}
          onClose={() => setZoomWindowOpen(false)}
        />
      )}

      {/* Floating Zoom controls pill */}
      {!zoomWindowOpen && (
        <div
          className={`zoom-pill${aiOpen ? ' zoom-pill--with-drawer' : ''}`}
          aria-label="Control de zoom"
        >
          <button
            type="button"
            className="tab-close-btn"
            onClick={() => setZoom((z) => Number(Math.max(0.4, z - 0.15).toFixed(2)))}
            aria-label="Alejar"
          >
            <ZoomOut size={15} />
          </button>
          <span style={{ fontSize: 12, fontWeight: 700, minWidth: 42, textAlign: 'center' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className="tab-close-btn"
            onClick={() => setZoom((z) => Number(Math.min(2.6, z + 0.15).toFixed(2)))}
            aria-label="Acercar"
          >
            <ZoomIn size={15} />
          </button>
          <span style={{ fontSize: 11, color: 'var(--text-tertiary)', padding: '0 6px' }}>
            {activePageIdx + 1}/{pages.length}
          </span>
        </div>
      )}

      <ExportDialog
        open={exportOpen}
        lang={lang}
        docTitle={doc.title}
        onClose={() => setExportOpen(false)}
        onExportPdf={handleExportPdf}
        onExportPng={handleExportPng}
        onExportBackup={onExportBackup}
      />

      {doc.examMeta && (
        <ExamGradingModal
          open={examGradingOpen}
          lang={lang}
          customAiLanguage={appSettings.customAiLanguage}
          aiSettings={aiSettings}
          examMeta={doc.examMeta}
          sessionResult={examSessionResult}
          onCaptureExamContext={captureExamContext}
          onSaveAttempt={(payload) => {
            const now = Date.now();
            const attempt = {
              id: uuidv4(),
              mode: payload.mode,
              startedAt: now - payload.elapsedSeconds * 1000,
              finishedAt: now,
              elapsedSeconds: payload.elapsedSeconds,
              targetSeconds: payload.targetSeconds,
              medal: payload.medal,
              mastery: payload.mastery,
              maxMarks: doc.examMeta!.maxMarks,
              markSchemeFeedbackMarkdown: payload.feedbackMarkdown,
              sources: payload.sources,
            };
            onUpdateDoc({
              ...doc,
              updatedAt: now,
              examMeta: {
                ...doc.examMeta!,
                status: 'completed',
                mastery: payload.mastery,
                medal: bestMedal(doc.examMeta!.medal, payload.medal),
                attempts: [...doc.examMeta!.attempts, attempt],
              },
            });
            onNotify('Examen guardado en Hechos con tu medalla y evaluación.');
          }}
          onInsertFeedbackToPage={insertCleanTextOnActivePage}
          onOpenSettings={onOpenSettings}
          onClose={() => setExamGradingOpen(false)}
        />
      )}
    </div>
  );
}
