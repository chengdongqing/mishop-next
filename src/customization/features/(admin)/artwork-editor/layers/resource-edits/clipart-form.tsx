import { useEditorT } from "@/i18n/admin/editor-client";
import BasicInformation from "@pod/features/(admin)/(main)/cliparts/basic-information";
import CategoryChildren from "@pod/features/(admin)/(main)/cliparts/category-children";
import FormModal from "./form-modal";

export default function ClipartFormModal({
  open,
  id,
  onCancel,
  onChange,
}: {
  open?: boolean;
  id: number | null;
  onCancel: () => void;
  onChange: (id: number) => void;
}) {
  const editorT = useEditorT();

  return (
    <FormModal
      id={id}
      open={open}
      onCancel={onCancel}
      label={editorT("剪贴画")}
      details={<BasicInformation id={id} parentId={null} onChange={onChange} />}
      assets={!!id && <CategoryChildren categoryId={id} />}
    />
  );
}
