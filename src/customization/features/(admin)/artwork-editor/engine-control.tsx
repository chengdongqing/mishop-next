import {
  ArtworkEngineContext,
  ArtworkMaterial2DContext,
  type ArtworkEngine,
} from "@/contexts/artwork-engine";
import { useEditorT } from "@/i18n/admin/editor-client";
import SegmentedControl from "@/components/ui/segmented-control";
import { Radio } from "antd";
import ToolbarOptionToggle from "@/components/ui/toolbar-option-toggle";
import { rendererPlugins } from "@pod/rendering/engines";
import { createContext, useContext, useState, type ReactNode } from "react";

const EngineSelection = createContext<((value: ArtworkEngine) => void) | null>(null);
const HTMLControlsContext = createContext(false);
const HTMLControlsSelection = createContext<((value: boolean) => void) | null>(null);
export function useHTMLControls() {
  return useContext(HTMLControlsContext);
}

const Material2DSelection = createContext<((value: boolean) => void) | null>(null);

export function EditorEngineProvider({ children }: { children: ReactNode }) {
  const system = useContext(ArtworkEngineContext);
  const [override, setOverride] = useState<ArtworkEngine | null>(null);
  const [material2D, setMaterial2D] = useState(false);
  const [htmlControls, setHTMLControls] = useState(false);
  // Resume following site settings when both engines agree again.
  if (override === system) setOverride(null);
  return (
    <EngineSelection.Provider value={setOverride}>
      <ArtworkEngineContext.Provider value={override ?? system}>
        <Material2DSelection.Provider value={setMaterial2D}>
          <ArtworkMaterial2DContext.Provider value={material2D}>
            <HTMLControlsSelection.Provider value={setHTMLControls}>
              <HTMLControlsContext.Provider value={htmlControls}>
                {children}
              </HTMLControlsContext.Provider>
            </HTMLControlsSelection.Provider>
          </ArtworkMaterial2DContext.Provider>
        </Material2DSelection.Provider>
      </ArtworkEngineContext.Provider>
    </EngineSelection.Provider>
  );
}

export function EngineControl({
  gpuComparison = false,
  htmlControlComparison = false,
}: { gpuComparison?: boolean; htmlControlComparison?: boolean } = {}) {
  const t = useEditorT();
  const engine = useContext(ArtworkEngineContext);
  const select = useContext(EngineSelection);
  const material2D = useContext(ArtworkMaterial2DContext);
  const selectMaterial2D = useContext(Material2DSelection);
  const htmlControls = useHTMLControls();
  const selectHTMLControls = useContext(HTMLControlsSelection);
  if (!select) return null;
  const label = t("临时切换渲染引擎，仅影响当前编辑器和预览");
  const comparison = gpuComparison && !!selectMaterial2D;
  const showGpu = comparison && engine === "canvas";
  return (
    <div
      data-editor-engine-control
      style={{
        display: comparison ? "inline-grid" : "inline-flex",
        gridTemplateColumns: comparison ? "1fr auto 1fr" : undefined,
        alignItems: "center",
        columnGap: 8,
      }}
    >
      <div
        data-editor-engine-segment
        title={label}
        style={{ gridColumn: comparison ? 2 : undefined }}
      >
        <SegmentedControl
          as={Radio.Group}
          className="[--segment-padding:2px] [--segment-item-height:26px] [&>.ant-radio-button-wrapper]:px-3! [&>.ant-radio-button-wrapper]:text-[12px]!"
          aria-label={label}
          value={engine}
          buttonStyle="solid"
          onChange={(event) => select(event.target.value as ArtworkEngine)}
        >
          {rendererPlugins.values().map((plugin) => (
            <Radio.Button key={plugin.id} value={plugin.id}>
              {plugin.label}
            </Radio.Button>
          ))}
        </SegmentedControl>
      </div>
      {comparison && (
        // Reserve the same right slot in SVG without mounting a hidden input.
        // Matching flexible tracks on either side keep the segment centered.
        <div
          data-editor-gpu-slot
          aria-hidden={!showGpu || undefined}
          style={{
            gridColumn: 3,
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12,
            whiteSpace: "nowrap",
            visibility: showGpu ? "visible" : "hidden",
          }}
        >
          {showGpu ? (
            <ToolbarOptionToggle
              label={t("GPU 加速")}
              buttonLabel={t("GPU 加速")}
              tooltip={false}
              checked={!material2D}
              onChange={(enabled) => selectMaterial2D?.(!enabled)}
              additionalOptions={
                htmlControlComparison && selectHTMLControls
                  ? [
                      {
                        key: "html-controls",
                        label: t("独立图层控件"),
                        checked: htmlControls,
                        onChange: selectHTMLControls,
                      },
                    ]
                  : undefined
              }
            />
          ) : (
            <span style={{ display: "inline-block", width: 32, height: 32, flexShrink: 0 }} />
          )}
        </div>
      )}
    </div>
  );
}
