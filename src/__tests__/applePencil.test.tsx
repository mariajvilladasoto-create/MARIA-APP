import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { PageSurface } from '../components/Editor/PageSurface';
import { createEmptyPage } from '../db/database';

describe('Apple Pencil (iPadOS Safari palm + stylus)', () => {
  it('draws and commits a pen stroke even when isPrimary=false (palm resting) and ignores stray palm pointerUp', () => {
    // Polyfill PointerEvent for jsdom so pointerId/pointerType/isPrimary/pressure are preserved
    if (typeof window.PointerEvent === 'undefined') {
      class MockPointerEvent extends MouseEvent {
        pointerId: number;
        pointerType: string;
        isPrimary: boolean;
        pressure: number;
        constructor(type: string, props: PointerEventInit = {}) {
          super(type, props);
          this.pointerId = props.pointerId ?? 0;
          this.pointerType = props.pointerType ?? '';
          this.isPrimary = props.isPrimary ?? false;
          this.pressure = props.pressure ?? 0.5;
        }
      }
      (window as unknown as { PointerEvent: typeof MockPointerEvent }).PointerEvent = MockPointerEvent;
    }

    // jsdom canvas stub
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      setLineDash: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn(() => ({ width: 10 })),
    })) as unknown as typeof HTMLCanvasElement.prototype.getContext;

    const onCommitPage = vi.fn();
    const page = createEmptyPage('doc-1', 0, 'blank', 'white', 768, 1024);

    const { container } = render(
      <PageSurface
        page={page}
        zoom={1}
        activeTool="pen"
        penStyle="fountain"
        eraserMode="precision"
        eraseHighlighterOnly={false}
        straightHighlighter={true}
        fillShapes={false}
        activeColor="#007AFF"
        activeWidth={3}
        tapeColor="#EC4899"
        tapePattern="stripes"
        pendingSticker={null}
        stickyColor="yellow"
        applePencilOnly={true}
        pressureSensitivity={1}
        selection={null}
        onCommitPage={onCommitPage}
        onSetSelection={vi.fn()}
        onStickerPlaced={vi.fn()}
        onFocusPage={vi.fn()}
      />
    );

    const surface = container.querySelector('[data-ink-surface="true"]') as HTMLCanvasElement;
    expect(surface).toBeTruthy();
    surface.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 768, height: 1024, right: 768, bottom: 1024, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    // 1. Palm rests first (touch, pointerId 1, isPrimary true) -> ignored because applePencilOnly=true
    fireEvent.pointerDown(surface, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 500, clientY: 600 });

    // 2. Apple Pencil touches down while palm is resting (pen, pointerId 2, isPrimary FALSE!)
    fireEvent.pointerDown(surface, { pointerId: 2, pointerType: 'pen', isPrimary: false, pressure: 0.65, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(surface, { pointerId: 2, pointerType: 'pen', isPrimary: false, pressure: 0.72, clientX: 140, clientY: 130 });

    // 3. Palm lifts mid-stroke (pointerId 1) -> must NOT cut the Apple Pencil stroke!
    fireEvent.pointerUp(surface, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 500, clientY: 600 });
    expect(onCommitPage).not.toHaveBeenCalled();

    // 4. Apple Pencil continues and lifts (pointerId 2) -> commits the full stroke!
    fireEvent.pointerMove(surface, { pointerId: 2, pointerType: 'pen', isPrimary: false, pressure: 0.8, clientX: 180, clientY: 160 });
    fireEvent.pointerUp(surface, { pointerId: 2, pointerType: 'pen', isPrimary: false, clientX: 180, clientY: 160 });

    expect(onCommitPage).toHaveBeenCalledTimes(1);
    const committed = onCommitPage.mock.calls[0][0];
    expect(committed.strokes.length).toBe(1);
    expect(committed.strokes[0].points.length).toBe(3);
  });
});
