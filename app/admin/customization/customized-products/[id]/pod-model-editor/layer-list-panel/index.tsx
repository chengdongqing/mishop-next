"use no memo";
import classNames from "classnames";
import chrome from "@pod/components/EditorWorkspace/EditorChrome.module.css";
import { useAdminT } from "@/i18n/admin/client";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import ActionBar from "../action-bar";
import LayerList from "../layer-list";
import styles from "./styles.module.css";

export default function LayerListPanel() {
  const t = useAdminT();
  const context = useMockupEditorContext().value;

  function unselectLayer() {
    if (context.currentLayerId) {
      context.currentLayerId = null;
    }
  }

  return (
    <>
      <div className={classNames(chrome.sectionBar, chrome.sectionHeading)}>
        {t("binding.region")}
      </div>
      <div className={styles.body} onClick={unselectLayer}>
        <LayerList />
        <ActionBar />
      </div>
    </>
  );
}
