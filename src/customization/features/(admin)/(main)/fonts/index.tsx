import { fetchFontCategories, cloneFontCategory, deleteFontCategory } from "@pod/services/font";
import { ManagedResourceWorkspace } from "@pod/components/ResourceWorkspace";
import { useRequest } from "ahooks";
import { ResourceCategoryDetails } from "@pod/components/ResourceWorkspace/CategoryDetails";
import CategoryChildren from "./category-children";

export default function FontsPage() {
  const {
    data: categories,
    loading,
    refresh,
  } = useRequest(async () => (await fetchFontCategories()).data?.rows);
  return (
    <ManagedResourceWorkspace
      titleKey="nativeLibrary.fontCategories"
      helpUrl="https://doc.shoppaas.co/web/#/5/176"
      loading={loading}
      categories={categories}
      cloneCategory={cloneFontCategory}
      deleteCategory={deleteFontCategory}
      onChange={refresh}
      BasicInformation={BasicInformation}
      CategoryChildren={CategoryChildren}
    />
  );
}

function BasicInformation({ id, onChange }: { id: number | null; onChange(id: number): void }) {
  return <ResourceCategoryDetails kind="font-categories" id={id} onChange={onChange} />;
}
