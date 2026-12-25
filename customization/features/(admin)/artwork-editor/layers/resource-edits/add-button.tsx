import { useEditorT } from "@/i18n/admin/editor-client";
import { PlusSquareOutlined } from "@ant-design/icons";
import { Button } from "antd";

export default function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  const editorT = useEditorT();

  return (
    <div className={"flex w-full items-center"}>
      <span
        className={"flex-1"}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " "))
            e.preventDefault();
        }}
        onClick={(e) => e.preventDefault()}
      >
        {label}:
      </span>
      <Button
        type={"text"}
        size={"small"}
        icon={<PlusSquareOutlined />}
        className={"mr-[-20px] !text-[var(--editor-text)]"}
        onClick={onClick}
      >
        {editorT("新增")}
      </Button>
    </div>
  );
}

export function AddButton1({ onClick }: { onClick: () => void }) {
  const editorT = useEditorT();

  return (
    <div className={"flex justify-end"}>
      <Button
        type={"text"}
        size={"small"}
        icon={<PlusSquareOutlined />}
        className={"mt-2 mr-[-6px] !text-[var(--editor-text)]"}
        onClick={onClick}
      >
        {editorT("新增")}
      </Button>
    </div>
  );
}
