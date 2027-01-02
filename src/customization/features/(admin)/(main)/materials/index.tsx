"use client";
import { ManagedResourceWorkspace } from "@pod/components/ResourceWorkspace";
import { ResourceCategoryDetails } from "@pod/components/ResourceWorkspace/CategoryDetails";
import { categoryList, categoryClone, removeResource } from "@pod/services/resource-adapter";
import type { IResourceCategory } from "@pod/types/resource";
import { useRequest } from "ahooks";
import CategoryChildren from "@pod/features/(admin)/(main)/materials/category-children";

export default function MaterialCategories() {
  const {
    data: categories,
    loading,
    refresh,
  } = useRequest(
    async () => (await categoryList<IResourceCategory>("material-categories")).data.rows,
  );
  return (
    <ManagedResourceWorkspace
      titleKey="nativeLibrary.materialCategories"
      loading={loading}
      categories={categories}
      cloneCategory={(id) => categoryClone("material-categories", id)}
      deleteCategory={(id) => removeResource("material-categories", id)}
      onChange={refresh}
      BasicInformation={BasicInformation}
      CategoryChildren={CategoryChildren}
    />
  );
}
function BasicInformation({ id, onChange }: { id: number | null; onChange(id: number): void }) {
  return <ResourceCategoryDetails kind="material-categories" id={id} onChange={onChange} />;
}
