"use client";
import { useState } from "react";
import { useEditorT } from "@/i18n/admin/editor-client";
import { ResourceCategoryDetails } from "@pod/components/ResourceWorkspace/CategoryDetails";
import CategoryChildren from "@pod/features/(admin)/(main)/materials/category-children";
import FormModal from "@pod/features/(admin)/artwork-editor/layers/resource-edits/form-modal";
import { fetchMaterialCategories } from "@pod/services/material-categories";
import type { IResourceCategory } from "@pod/types/resource";

export function MaterialCategoryDialog({
  id,
  open,
  onClose,
  onSaved,
}: {
  id: number | null;
  open?: boolean;
  onClose(): void;
  onSaved(category: IResourceCategory): void;
}) {
  const t = useEditorT(),
    [categoryId, setCategoryId] = useState(id);
  async function changed(id: number) {
    const editing = categoryId !== null;
    setCategoryId(id);
    const result = await fetchMaterialCategories();
    if (result.ok) {
      const category = result.data.find((c) => c.id === id);
      if (category) {
        onSaved(category);
        if (editing) onClose();
      }
    }
  }
  return (
    <FormModal
      open={open}
      id={categoryId}
      label={t("材质类别")}
      onCancel={onClose}
      details={
        <ResourceCategoryDetails kind="material-categories" id={categoryId} onChange={changed} />
      }
      assets={!!categoryId && <CategoryChildren categoryId={categoryId} onChange={onSaved} />}
    />
  );
}
