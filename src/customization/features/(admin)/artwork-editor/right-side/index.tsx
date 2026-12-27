import SegmentedControl from "@/components/ui/segmented-control";
import { useLocale } from "next-intl";
import { localeDirection, parseLocale } from "@/i18n/locales";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { EyeOutlined } from "@ant-design/icons";
import { Radio, Space } from "antd";
import { memo, useState } from "react";
import PreviewPanel from "../preview-panel";
import ReorderPanel from "../reorder-panel";
import { editorSideClasses as styles } from "./editor-side-classes";

export default function RightSide() {
  const editorT = useEditorT();

  const direction = localeDirection(parseLocale(useLocale()));
  const showPreview = useEditor((state) => state.settings.showPreview);
  const { updateSettings } = useEditorActions();

  return (
    <aside
      data-artwork-preview-panel
      className={styles.bar}
      style={{
        transform: `translateX(${showPreview ? 0 : direction === "rtl" ? "-100%" : "100%"})`,
      }}
    >
      <button
        type="button"
        aria-expanded={showPreview}
        data-artwork-preview-toggle
        className={styles.toggle}
        onClick={() => {
          updateSettings({
            showPreview: !showPreview,
          });
        }}
      >
        <EyeOutlined aria-hidden="true" /> {editorT("预览表单")}
      </button>

      <RightBarInner />
    </aside>
  );
}

const RightBarInner = memo(() => {
  const editorT = useEditorT();

  const [mode, setMode] = useState(1);

  return (
    <div data-artwork-preview-inner className={styles.wrapper}>
      <Space>
        {editorT("模式:")}
        <SegmentedControl
          as={Radio.Group}
          value={mode}
          buttonStyle={"solid"}
          onChange={(e) => {
            setMode(e.target.value);
          }}
        >
          <Radio.Button value={1}>{editorT("预览")}</Radio.Button>
          <Radio.Button value={2}>{editorT("排序")}</Radio.Button>
        </SegmentedControl>
      </Space>

      {mode === 1 ? <PreviewPanel /> : <ReorderPanel />}
    </div>
  );
});
RightBarInner.displayName = "RightBarInner";
