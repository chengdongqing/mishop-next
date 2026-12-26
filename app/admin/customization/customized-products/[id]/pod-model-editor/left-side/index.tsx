"use no memo";
import classNames from "classnames";
import chrome from "@pod/components/EditorWorkspace/EditorChrome.module.css";
import { useMockupComputedContext } from "@pod/contexts/campaign/MockupComputedContext";
import LayerListPanel from "../layer-list-panel";
import LayerOptionsPanel from "../layer-options-panel";
import styles from "./styles.module.css";

export default function LeftSide() {
  const { currentLayer } = useMockupComputedContext();

  return (
    <aside className={classNames(chrome.sidebar, styles.LeftSide)}>
      <LayerListPanel />
      {currentLayer && <LayerOptionsPanel key={currentLayer.id} />}
    </aside>
  );
}
