/** Diagnostic-only hardware/control comparisons. The production toolbar has
 * no settings menu; explicit test contexts still exercise alternate paths. */
import {
  ArtworkEngineContext,
  ArtworkMaterial2DContext,
  EditorControlModeContext,
  type EditorControlMode,
} from "@/contexts/artwork-engine";
import {
  EngineControl as ProductionEngineControl,
  EditorEngineProvider as ProductionEngineProvider,
} from "@pod/features/(admin)/artwork-editor/engine-control";
import ToolbarOptionToggle from "@/components/ui/toolbar-option-toggle";
import { createContext, useContext, useState, type ReactNode } from "react";
const SetCpu = createContext<((cpu: boolean) => void) | null>(null);
const SetControls = createContext<((mode: EditorControlMode) => void) | null>(null);
export function EditorEngineProvider({ children }: { children: ReactNode }) {
  const [cpu, setCpu] = useState(false);
  const [controls, setControls] = useState<EditorControlMode>("canvas-inline");
  return (
    <ProductionEngineProvider>
      <SetCpu.Provider value={setCpu}>
        <ArtworkMaterial2DContext.Provider value={cpu}>
          <SetControls.Provider value={setControls}>
            <EditorControlModeContext.Provider value={controls}>
              {children}
            </EditorControlModeContext.Provider>
          </SetControls.Provider>
        </ArtworkMaterial2DContext.Provider>
      </SetCpu.Provider>
    </ProductionEngineProvider>
  );
}
export function EngineControl({
  gpuComparison = false,
  htmlControlComparison = false,
}: { gpuComparison?: boolean; htmlControlComparison?: boolean } = {}) {
  const engine = useContext(ArtworkEngineContext),
    cpu = useContext(ArtworkMaterial2DContext),
    mode = useContext(EditorControlModeContext),
    setCpu = useContext(SetCpu),
    setMode = useContext(SetControls);
  return (
    <div
      data-fixture-comparison
      style={{
        display: "inline-grid",
        gridTemplateColumns: gpuComparison ? "1fr auto 1fr" : undefined,
        columnGap: 8,
        alignItems: "center",
      }}
    >
      <div style={{ gridColumn: gpuComparison ? 2 : undefined }}>
        <ProductionEngineControl />
      </div>
      {gpuComparison && (
        <div
          data-editor-gpu-slot
          aria-hidden={engine !== "canvas" || undefined}
          style={{ gridColumn: 3, visibility: engine === "canvas" ? "visible" : "hidden" }}
        >
          {engine === "canvas" ? (
            <ToolbarOptionToggle
              label="GPU acceleration"
              buttonLabel="GPU acceleration"
              tooltip={false}
              checked={!cpu}
              onChange={(enabled) => setCpu?.(!enabled)}
              additionalOptions={
                htmlControlComparison && setMode
                  ? [
                      {
                        key: "html-controls",
                        label: "HTML Control Layer",
                        checked: mode === "html",
                        onChange: (enabled) => setMode(enabled ? "html" : "canvas-inline"),
                      },
                      {
                        key: "canvas-controls",
                        label: "Canvas Control Layer",
                        checked: mode === "canvas-overlay",
                        onChange: (enabled) =>
                          setMode(enabled ? "canvas-overlay" : "canvas-inline"),
                      },
                    ]
                  : undefined
              }
            />
          ) : (
            <span style={{ display: "inline-block", width: 32, height: 32 }} />
          )}
        </div>
      )}
    </div>
  );
}
