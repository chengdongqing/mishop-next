import { useEditorT } from "@/i18n/admin/editor-client";
import { selectCurrentLayer, useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { useToolbarFields } from "./toolbar-fields";
import { useLayerEdit } from "../../layers/use-layer-edit";
import { recomputeTextLayout } from "@pod/hooks/useTextChange";
import { formatNumber } from "@pod/utils/format";
import { CaretDownOutlined } from "@ant-design/icons";
import { Dropdown, InputNumber, Tooltip } from "antd";
import { memo, useMemo } from "react";
import { toolbarClasses as styles } from "../toolbar-classes";

const FontSizeControl = memo(function FontSizeControl() {
  const editorT = useEditorT();

  const tools = useToolbarFields("fontSize");
  const type = useEditor((state) => selectCurrentLayer(state)?.type);
  const wrapped = type === "paragraph" || type === "neon";
  const edit = useLayerEdit();

  function handleSizeChange(fontSize: number) {
    edit((draft) => {
      draft.tools.fontSize = fontSize;
      if (draft.type === "paragraph" || draft.type === "neon") draft.tools.fontSizeMode = "fixed";
      recomputeTextLayout(draft);
    });
  }

  const sizes = useMemo(() => {
    const items = getSizes((value) => {
      handleSizeChange(value);
    }).map((item) => ({ ...item, key: String(item.key) }));
    return wrapped
      ? [
          {
            key: "auto-fit",
            label: editorT("自动缩放"),
            onClick: () =>
              edit((draft) => {
                draft.tools.fontSizeMode = "auto";
                recomputeTextLayout(draft);
              }),
          },
          ...items,
        ]
      : items;
  }, [edit, wrapped, editorT]);

  return (
    <Dropdown menu={{ items: sizes }} trigger={["click"]}>
      <Tooltip title={editorT("字体大小")} placement={"top"}>
        <InputNumber
          aria-label={editorT("字体大小")}
          className={styles.input}
          suffix={<CaretDownOutlined aria-hidden="true" className={styles.caretDownIcon} />}
          controls={false}
          size={"small"}
          precision={0}
          max={9999}
          min={1}
          value={
            typeof tools.fontSize === "number" && Number.isFinite(tools.fontSize)
              ? formatNumber(tools.fontSize)
              : undefined
          }
          onChange={(value) => {
            if (value) {
              handleSizeChange(value);
            }
          }}
        />
      </Tooltip>
    </Dropdown>
  );
});

function getSizes(onClick: (value: number) => void) {
  return [
    80, 100, 120, 140, 180, 240, 300, 360, 480, 600, 720, 960, 2000, 2400, 3000, 3600, 4800,
  ].map((item) => ({
    key: item,
    label: item,
    onClick() {
      onClick(item);
    },
  }));
}

export default FontSizeControl;
