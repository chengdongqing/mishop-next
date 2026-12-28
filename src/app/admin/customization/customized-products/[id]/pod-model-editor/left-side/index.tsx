"use no memo";
import clsx from "clsx";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import { useMockupComputedContext } from "@pod/contexts/campaign/MockupComputedContext";
import LayerListPanel from "../layer-list-panel";
import LayerOptionsPanel from "../layer-options-panel";

export default function LeftSide() {
  const { currentLayer } = useMockupComputedContext();

  return (
    <aside
      data-editor-sidebar
      className={clsx(chrome.sidebar, "w-1/4 min-w-[min(300px,45vw)] h-full overflow-y-auto")}
    >
      <LayerListPanel />
      {currentLayer && <LayerOptionsPanel key={currentLayer.id} />}
    </aside>
  );
}
