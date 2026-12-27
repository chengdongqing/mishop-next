import classNames from "classnames";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import { useParams } from "@pod/routing/navigation";
import type { ReactNode } from "react";
import LayerBar from "../layer-bar";
import TemplateBar from "../template-bar";

export default function LeftSide({ children }: { children?: ReactNode }) {
  const { layerId } = useParams();

  return (
    <aside data-editor-sidebar data-artwork-layers style={{ height: "100%" }}>
      <div
        data-artwork-layer-panel
        className={classNames("flex h-full flex-col", chrome.sidebar)}
        style={{ display: layerId ? "none" : "flex" }}
      >
        <TemplateBar />
        <LayerBar />
      </div>
      {layerId && children}
    </aside>
  );
}
