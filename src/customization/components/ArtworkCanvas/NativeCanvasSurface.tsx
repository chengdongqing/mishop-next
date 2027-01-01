"use client";
import { useEditorT } from "@/i18n/admin/editor-client";
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CanvasContext, CanvasInteraction } from "./interaction";
import { CanvasControlOverlay } from "./CanvasControlOverlay";
import { useEditorControlMode } from "@/contexts/artwork-engine";
import { mountNativeCanvas } from "./native-renderer";
import { NativeScene, type SceneLayer } from "./native-scene";
import type { AlignmentGuide } from "@pod/components/EditorWorkspace/smart-guide-geometry";

export const NativeSceneContext = createContext<NativeScene | null>(null);
export function useNativeScene() {
  return useContext(NativeSceneContext);
}
export function useSceneLayer(layer: SceneLayer | null) {
  const scene = useNativeScene();
  useLayoutEffect(() => {
    if (scene && layer) return scene.setLayer(layer);
  }, [scene, layer]);
}
export function SceneOrder({ ids }: { ids: readonly number[] }) {
  const scene = useNativeScene();
  useLayoutEffect(() => {
    scene?.setOrder(ids);
  }, [scene, ids]);
  return null;
}
export function SceneGuides({
  grid,
  guides,
}: {
  grid: boolean;
  guides: readonly AlignmentGuide[];
}) {
  const scene = useNativeScene();
  useLayoutEffect(() => {
    scene?.setGuides(grid, guides);
  }, [scene, grid, guides]);
  return null;
}
/** The Canvas backend only receives scene properties and draw commands. */
export function NativeCanvasSurface({
  width,
  height,
  sourceId,
  controls,
  interactive = !!controls,
  children,
}: {
  width: number;
  height: number;
  sourceId?: string;
  controls?: ReactNode;
  interactive?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const controlMode = useEditorControlMode();
  const [scene] = useState(() => new NativeScene());
  const [interaction] = useState(() => (interactive ? new CanvasInteraction() : null));
  const t = useEditorT();
  useLayoutEffect(() => {
    scene.setSize(width, height);
  }, [scene, width, height]);
  useLayoutEffect(() => {
    if (ref.current) return mountNativeCanvas(ref.current, scene, interaction);
  }, [scene, interaction]);
  const pad = interaction?.padding ?? 0;
  return (
    <NativeSceneContext.Provider value={scene}>
      <CanvasContext.Provider value={interaction}>
        <canvas
          ref={ref}
          id={sourceId}
          data-warning={t("部分图层加载失败")}
          data-artwork-renderer="canvas"
          data-artwork-canvas={interaction ? "" : undefined}
          data-native-scene=""
          style={
            interaction
              ? {
                  display: "block",
                  position: "absolute",
                  left: -pad,
                  top: -pad,
                  width: `calc(100% + ${2 * pad}px)`,
                  height: `calc(100% + ${2 * pad}px)`,
                  touchAction: "none",
                }
              : { display: "block", width: "100%", aspectRatio: width / height }
          }
        />
        {children}
        {controls}
        {interaction && controlMode === "canvas-overlay" && (
          <CanvasControlOverlay interaction={interaction} surfaceRef={ref} />
        )}
      </CanvasContext.Provider>
    </NativeSceneContext.Provider>
  );
}
