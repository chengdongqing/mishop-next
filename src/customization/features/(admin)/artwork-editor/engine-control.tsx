import {
  ArtworkEngineContext,
  useEditorControlMode,
  useArtworkEngine,
  type ArtworkEngine,
} from "@/contexts/artwork-engine";
import { useEditorT } from "@/i18n/admin/editor-client";
import SegmentedControl from "@/components/ui/segmented-control";
import { Radio } from "antd";
import { rendererPlugins } from "@pod/rendering/engines";
import { createContext, useContext, useState, type ReactNode } from "react";

const EngineSelection = createContext<((value: ArtworkEngine) => void) | null>(null);

export function useHTMLControls() {
  return useEditorControlMode() === "html";
}

/** Use the site engine preference, GPU auto and independent Canvas controls by default.
 * Only the rendering engine can be temporarily switched in the user interface. */
export function EditorEngineProvider({ children }: { children: ReactNode }) {
  const preferred = useArtworkEngine();
  const [override, setEngine] = useState<ArtworkEngine | null>(null);
  const engine = override ?? preferred;
  return (
    <EngineSelection.Provider value={setEngine}>
      <ArtworkEngineContext.Provider value={engine}>{children}</ArtworkEngineContext.Provider>
    </EngineSelection.Provider>
  );
}

export function EngineControl() {
  const t = useEditorT();
  const engine = useContext(ArtworkEngineContext);
  const select = useContext(EngineSelection);
  if (!select) return null;
  const label = t("临时切换渲染引擎，仅影响当前编辑器和预览");
  return (
    <div data-editor-engine-control style={{ display: "inline-flex", alignItems: "center" }}>
      <div data-editor-engine-segment title={label}>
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
    </div>
  );
}
