import {
  fetchMulticolorCategories,
  cloneMulticolorCategory,
  deleteMulticolorCategory,
} from "@pod/services/multicolor";
import { ManagedResourceWorkspace } from "@pod/components/ResourceWorkspace";
import { useRequest } from "ahooks";
import { ResourceCategoryDetails } from "@pod/components/ResourceWorkspace/CategoryDetails";
import CategoryChildren from "./category-children";

export default function MultiColorsPage() {
  const {
    data: categories,
    loading,
    refresh,
  } = useRequest(async () => (await fetchMulticolorCategories()).data?.rows);
  return (
    <ManagedResourceWorkspace
      titleKey="nativeLibrary.multicolorCategories"
      helpUrl="https://doc.shoppaas.co/web/#/5/237"
      loading={loading}
      categories={categories}
      cloneCategory={cloneMulticolorCategory}
      deleteCategory={deleteMulticolorCategory}
      onChange={refresh}
      BasicInformation={BasicInformation}
      CategoryChildren={CategoryChildren}
    />
  );
}

function BasicInformation({ id, onChange }: { id: number | null; onChange(id: number): void }) {
  return <ResourceCategoryDetails kind="multicolor-categories" id={id} onChange={onChange} />;
}
