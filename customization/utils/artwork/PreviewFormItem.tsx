import { memo } from "react";
import type { IFormGroup, IFormItem } from "@pod/types/preview";
import type { PreviewSession } from "@pod/stores/preview/preview-session";
import { usePreviewSnapshot } from "@pod/hooks/artwork/usePreviewSession";
import renderFormItem from "./renderFormItem";

/** Individual controlled buyer widgets are independently subscribed. */
const PreviewFormItem = memo(function PreviewFormItem({
  session,
  formGroup,
  formItem,
  direction,
  onChange,
}: {
  session: PreviewSession;
  formGroup: IFormGroup;
  formItem: IFormItem;
  direction?: string;
  onChange?: (groupKey: string, itemKey: string, value: unknown) => void;
}) {
  // renderFormItem is an intentionally imperative adapter: selection handlers
  // write the source form item. React Compiler must not cache its JSX by the
  // stable object identity; the existing per-item subscription is authoritative.
  "use no memo";
  usePreviewSnapshot(session, () => session.getItemRevision(formItem.key));
  return renderFormItem({ formItem, formGroup, direction, onChange });
});
export default PreviewFormItem;
