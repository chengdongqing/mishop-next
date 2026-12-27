import { useEditorT } from "@/i18n/admin/editor-client";
import { ResourceCategoryDetails } from "@pod/components/ResourceWorkspace/CategoryDetails";
import CategoryChildren from "@pod/features/(admin)/(main)/multicolors/category-children";
import FormModal from "./form-modal";

export default function MulticolorFormModal({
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
    <FormModal id={id} open={open} onCancel={onCancel} label={editorT("彩色类别")}>
      <ResourceCategoryDetails kind="multicolor-categories" id={id} onChange={onChange} />
      {!!id && (
        <div className="flex-1 overflow-hidden">
          <CategoryChildren categoryId={id} />
        </div>
      )}
    </FormModal>
  );
}
