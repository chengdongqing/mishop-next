import { useEditorT } from "@/i18n/admin/editor-client";
import { ResourceCategoryDetails } from "@pod/components/ResourceWorkspace/CategoryDetails";
import CategoryChildren from "@pod/features/(admin)/(main)/colors/category-children";
import FormModal from "./form-modal";

export default function ColorFormModal({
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
      label={editorT("颜色类别")}
      details={<ResourceCategoryDetails kind="color-categories" id={id} onChange={onChange} />}
      assets={!!id && <CategoryChildren categoryId={id} />}
    />
  );
}
