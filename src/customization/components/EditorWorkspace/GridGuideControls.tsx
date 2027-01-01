import { EditorButton } from "@pod/components/EditorButton/EditorButton";
import { EditorPopover } from "@pod/components/EditorPopover/EditorPopover";
import { TableOutlined } from "@ant-design/icons";
import { Space, Switch } from "antd";
import { useState } from "react";
type Props = {
  showGrid: boolean;
  smartGuides: boolean;
  onGridChange: (value: boolean) => void;
  onGuidesChange: (value: boolean) => void;
  labels: { grid: string; guides: string; title: string };
};
export function GridGuideControls({
  showGrid,
  smartGuides,
  onGridChange,
  onGuidesChange,
  labels,
}: Props) {
  const [open, setOpen] = useState(false);
  return (
    <EditorPopover
      open={open}
      onOpenChange={setOpen}
      content={
        <Space orientation="vertical" style={{ fontSize: "12px" }}>
          <Space size={4}>
            <Switch
              size="small"
              aria-label={labels.grid}
              checked={showGrid}
              onChange={onGridChange}
            />
            <div style={{ paddingTop: "4px" }}>{labels.grid}</div>
          </Space>
          <Space size={4}>
            <Switch
              size="small"
              aria-label={labels.guides}
              checked={smartGuides}
              onChange={onGuidesChange}
            />
            <div style={{ paddingTop: "4px" }}>{labels.guides}</div>
          </Space>
        </Space>
      }
    >
      <span style={{ display: "inline-flex" }}>
        <EditorButton title={labels.title} aria-label={labels.title} aria-expanded={open} small>
          <TableOutlined />
        </EditorButton>
      </span>
    </EditorPopover>
  );
}
