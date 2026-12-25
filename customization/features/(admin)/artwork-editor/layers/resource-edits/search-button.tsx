import { useEditorT } from "@/i18n/admin/editor-client";
import { SearchOutlined } from "@ant-design/icons";
import { Button } from "antd";

export default function SearchButton({ label, onClick }: { label: string; onClick: () => void }) {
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
        icon={<SearchOutlined />}
        className={"mr-[-20px] !text-[var(--editor-text)]"}
        onClick={onClick}
      >
        {editorT("搜索")}
      </Button>
    </div>
  );
}
