import { useEditorT } from "@/i18n/admin/editor-client";
import { FormOutlined } from "@ant-design/icons";
import { Button } from "antd";

export default function EditButton({ onClick }: { onClick: () => void }) {
  const editorT = useEditorT();

  return (
    <Button
      type={"text"}
      size={"small"}
      icon={<FormOutlined />}
      className={"ml-2 !text-[var(--editor-text)]"}
      onClick={onClick}
      title={editorT("编辑")}
    />
  );
}
