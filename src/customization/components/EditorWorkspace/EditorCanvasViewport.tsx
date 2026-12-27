import type { CSSProperties, ReactNode, RefObject } from "react";
import classNames from "classnames";
import { editorChromeClasses as chrome } from "./editor-chrome-classes";
type Props = {
  containerRef: RefObject<HTMLDivElement | null>;
  className?: string;
  layerContainerClassName?: string;
  size: CSSProperties;
  margin: CSSProperties;
  children: ReactNode;
  controls?: ReactNode;
};
export function EditorCanvasViewport({
  containerRef,
  className,
  layerContainerClassName,
  size,
  margin,
  children,
  controls,
}: Props) {
  return (
    <div
      data-editor-viewport
      dir="ltr"
      className={classNames(chrome.canvas, className)}
      ref={containerRef}
    >
      <div style={size} />
      <div
        data-editor-canvas-surface
        className={classNames(chrome.canvasSurface, layerContainerClassName)}
        style={{ position: "absolute", ...margin, ...size }}
      >
        {children}
      </div>
      {controls}
    </div>
  );
}
