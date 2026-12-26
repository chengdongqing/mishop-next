import classNames from "classnames";
import chrome from "@pod/components/EditorWorkspace/EditorChrome.module.css";
import { useParams } from "@pod/routing/navigation";
import type { ReactNode } from "react";
import LayerBar from "../layer-bar";
import TemplateBar from "../template-bar";

export default function LeftSide({ children }: { children?: ReactNode }) {
  const { layerId } = useParams();

  return (
    <aside style={{ height: "100%" }}>
      <div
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
