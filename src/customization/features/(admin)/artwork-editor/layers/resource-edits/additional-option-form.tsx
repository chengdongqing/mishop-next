import { useEditorT } from "@/i18n/admin/editor-client";
import { ResourceCategoryDetails } from "@pod/components/ResourceWorkspace/CategoryDetails";
import CategoryChildren from "@pod/features/(admin)/(main)/additional-options/category-children";
import FormModal from "./form-modal";

export default function AdditionalOptionFormModal({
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
      label={editorT("附加选项")}
      details={<ResourceCategoryDetails kind="additional-options" id={id} onChange={onChange} />}
      assets={!!id && <CategoryChildren categoryId={id} />}
    />
  );
}
