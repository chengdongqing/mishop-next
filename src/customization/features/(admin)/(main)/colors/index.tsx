import { fetchColorCategories, cloneColorCategory, deleteColorCategory } from "@pod/services/color";
import { ManagedResourceWorkspace } from "@pod/components/ResourceWorkspace";
import { useRequest } from "ahooks";
import { ResourceCategoryDetails } from "@pod/components/ResourceWorkspace/CategoryDetails";
import CategoryChildren from "./category-children";

export default function ColorsPage() {
  const {
    data: categories,
    loading,
    refresh,
  } = useRequest(async () => (await fetchColorCategories()).data?.rows);
  return (
    <ManagedResourceWorkspace
      titleKey="nativeLibrary.colorCategories"
      helpUrl="https://doc.shoppaas.co/web/#/5/175"
      loading={loading}
      categories={categories}
      cloneCategory={cloneColorCategory}
      deleteCategory={deleteColorCategory}
      onChange={refresh}
      BasicInformation={BasicInformation}
      CategoryChildren={CategoryChildren}
    />
  );
}

function BasicInformation({ id, onChange }: { id: number | null; onChange(id: number): void }) {
  return <ResourceCategoryDetails kind="color-categories" id={id} onChange={onChange} />;
}
