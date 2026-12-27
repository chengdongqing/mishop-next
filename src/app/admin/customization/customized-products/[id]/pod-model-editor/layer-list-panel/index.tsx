"use no memo";
import classNames from "classnames";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import { useAdminT } from "@/i18n/admin/client";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import ActionBar from "../action-bar";
import LayerList from "../layer-list";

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
      <div
        className="min-h-[40%] overflow-y-auto"
        role="group"
        aria-label={t("binding.region")}
        tabIndex={0}
        onClick={(event) => {
          if (event.target instanceof Element && !event.target.closest("[data-layer-list]")) {
            unselectLayer();
          }
        }}
        onKeyDown={(event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === "Escape" || event.key === "Enter" || event.key === " ")
          ) {
            event.preventDefault();
            unselectLayer();
          }
        }}
      >
        <LayerList />
        <ActionBar />
      </div>
    </>
  );
}
