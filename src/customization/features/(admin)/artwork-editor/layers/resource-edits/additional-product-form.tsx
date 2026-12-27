import { useEditorT } from "@/i18n/admin/editor-client";
import { ResourceCategoryDetails } from "@pod/components/ResourceWorkspace/CategoryDetails";
import CategoryChildren from "@pod/features/(admin)/(main)/additional-products/category-children";
import FormModal from "./form-modal";

export default function AdditionalProductFormModal({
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
    <FormModal id={id} open={open} onCancel={onCancel} label={editorT("附加商品")}>
      <ResourceCategoryDetails kind="additional-products" id={id} onChange={onChange} />
      {!!id && (
        <div className="flex-1 overflow-hidden">
          <CategoryChildren categoryId={id} />
        </div>
      )}
    </FormModal>
  );
}
