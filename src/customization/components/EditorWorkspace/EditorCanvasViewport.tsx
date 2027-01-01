import {
  Component,
  createRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
  type MouseEvent,
  type PointerEvent,
  type TouchEvent,
} from "react";
import clsx from "clsx";
import { captureVisualFrame, holdVisualFrame } from "render-lattice/editor";
import { editorChromeClasses as chrome } from "./editor-chrome-classes";
type Props = {
  containerRef: RefObject<HTMLDivElement | null>;
  className?: string;
  layerContainerClassName?: string;
  size: CSSProperties;
  margin: CSSProperties;
  /** Anchor only deliberate zoom changes, not layer edits or viewport resize. */
  zoom?: number;
  artboardKey?: string | number;
  engineKey?: string;
  engineReady?: (viewport: HTMLElement) => boolean;
  children: ReactNode;
  controls?: ReactNode;
  /** Opt-in: a click that starts and ends in the empty work area (not artwork/controls). */
  onEmptyWorkspaceClick?: () => void;
};
type Anchor = { x: number; y: number };
type ViewSnapshot = { anchor: Anchor | null; snapshot?: HTMLElement };
function viewportCenter(viewport: HTMLElement) {
  const rect = viewport.getBoundingClientRect();
  return {
    x: rect.left + viewport.clientLeft + viewport.clientWidth / 2,
    y: rect.top + viewport.clientTop + viewport.clientHeight / 2,
  };
}
/** A before-mutation snapshot is essential: after React resizes the canvas,
 * browsers may already clamp scroll positions (especially when zooming out).
 * The class lifecycle captures the actual pre-update viewport, rather than a
 * stale scroll event, and corrects both scroll axes in the same commit. */
export class EditorCanvasViewport extends Component<
  Props,
  Record<string, never>,
  ViewSnapshot | null
> {
  private surfaceRef = createRef<HTMLDivElement>();
  private spacerRef = createRef<HTMLDivElement>();
  private blankStart: Anchor | null = null;
  private releaseTransition?: () => void;
  componentWillUnmount() {
    this.releaseTransition?.();
  }

  private clearBlankStart = () => {
    this.blankStart = null;
  };

  private cancelMovedBlank = (event: PointerEvent<HTMLDivElement>) => {
    const start = this.blankStart;
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5)
      this.clearBlankStart();
  };

  private isEmptyWorkspace(target: EventTarget | null, x: number, y: number) {
    const viewport = this.props.containerRef.current;
    const surface = this.surfaceRef.current;
    if (!viewport || !surface) return false;
    // Only the inert viewport/spacer or the interactive Canvas's blank padding
    // can count as empty. SVG control DOM, menus and functional child elements
    // are deliberately excluded. A Canvas hit stops native down/click bubbling.
    if (
      target !== viewport &&
      target !== this.spacerRef.current &&
      !(
        target instanceof HTMLCanvasElement &&
        ((target.hasAttribute("data-artwork-canvas") && surface.contains(target)) ||
          (target.hasAttribute("data-model-composition-canvas") && viewport.contains(target)) ||
          (target.hasAttribute("data-editor-controls-canvas") && viewport.contains(target)))
      )
    )
      return false;
    const view = viewport.getBoundingClientRect();
    const left = view.left + viewport.clientLeft;
    const top = view.top + viewport.clientTop;
    if (x < left || x >= left + viewport.clientWidth || y < top || y >= top + viewport.clientHeight)
      return false;
    const rect = surface.getBoundingClientRect();
    return x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom;
  }

  private rememberBlankMouse = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button === 0 && this.isEmptyWorkspace(event.target, event.clientX, event.clientY))
      this.blankStart = { x: event.clientX, y: event.clientY };
  };

  private rememberBlankTouch = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length !== 1) return this.clearBlankStart();
    const { clientX: x, clientY: y } = event.touches[0];
    if (this.isEmptyWorkspace(event.target, x, y)) this.blankStart = { x, y };
  };

  private handleWorkspaceClick = (event: MouseEvent<HTMLDivElement>) => {
    const start = this.blankStart;
    this.clearBlankStart();
    if (
      !start ||
      !event.detail ||
      event.button !== 0 ||
      Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5 ||
      !this.isEmptyWorkspace(event.target, event.clientX, event.clientY)
    )
      return;
    this.props.onEmptyWorkspaceClick?.();
  };

  getSnapshotBeforeUpdate(previous: Readonly<Props>): ViewSnapshot | null {
    const { containerRef, zoom, artboardKey, engineKey } = this.props;
    const snapshot =
      previous.engineKey !== undefined &&
      engineKey !== previous.engineKey &&
      artboardKey === previous.artboardKey &&
      containerRef.current
        ? captureVisualFrame(containerRef.current)
        : undefined;
    const result: ViewSnapshot = { anchor: null, snapshot };
    if (
      !Number.isFinite(zoom) ||
      !Number.isFinite(previous.zoom) ||
      previous.zoom === zoom ||
      previous.artboardKey !== artboardKey
    )
      return result;
    const viewport = containerRef.current,
      surface = this.surfaceRef.current;
    if (!viewport || !surface || !viewport.clientWidth || !viewport.clientHeight) return result;
    const rect = surface.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return result;
    const center = viewportCenter(viewport);
    return {
      ...result,
      anchor: { x: (center.x - rect.left) / rect.width, y: (center.y - rect.top) / rect.height },
    };
  }

  componentDidUpdate(
    previous: Readonly<Props>,
    _state: Readonly<Record<string, never>>,
    state: ViewSnapshot | null,
  ) {
    const viewport = this.props.containerRef.current,
      surface = this.surfaceRef.current;
    if (!viewport || !surface) return;
    if (state?.snapshot) {
      this.releaseTransition?.();
      this.releaseTransition = holdVisualFrame(
        viewport,
        state.snapshot,
        () => this.props.engineReady?.(viewport) ?? true,
      );
    }
    const anchor = state?.anchor;
    if (previous.artboardKey !== this.props.artboardKey) {
      viewport.scrollLeft = viewport.scrollTop = 0;
      return;
    }
    if (!anchor) return;
    const rect = surface.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return;
    const center = viewportCenter(viewport);
    // Once the whole artwork fits on an axis, center it even when the fixed
    // editing gutters themselves still overflow on a small viewport.
    const x = rect.width <= viewport.clientWidth + 1 ? 0.5 : anchor.x;
    const y = rect.height <= viewport.clientHeight + 1 ? 0.5 : anchor.y;
    viewport.scrollLeft = viewport.scrollLeft + rect.left + x * rect.width - center.x;
    viewport.scrollTop = viewport.scrollTop + rect.top + y * rect.height - center.y;
  }

  render() {
    const { containerRef, className, layerContainerClassName, size, margin, children, controls } =
      this.props;
    const dismiss = !!this.props.onEmptyWorkspaceClick;
    return (
      // The viewport remains an inert work area. The editor's existing Escape
      // shortcut is the accessible keyboard equivalent of this pointer action.
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events
      <div
        data-editor-viewport
        dir="ltr"
        className={clsx(chrome.canvas, className)}
        ref={containerRef}
        style={{ overflowAnchor: "none" }}
        onPointerDownCapture={dismiss ? this.clearBlankStart : undefined}
        onPointerMoveCapture={dismiss ? this.cancelMovedBlank : undefined}
        onPointerLeave={dismiss ? this.clearBlankStart : undefined}
        onPointerCancelCapture={dismiss ? this.clearBlankStart : undefined}
        onMouseDown={dismiss ? this.rememberBlankMouse : undefined}
        onTouchStart={dismiss ? this.rememberBlankTouch : undefined}
        onClick={dismiss ? this.handleWorkspaceClick : undefined}
      >
        <div ref={this.spacerRef} style={size} />
        <div
          data-editor-canvas-surface
          ref={this.surfaceRef}
          className={clsx(chrome.canvasSurface, layerContainerClassName)}
          style={{ position: "absolute", ...margin, ...size }}
        >
          {children}
        </div>
        {controls}
      </div>
    );
  }
}
