import {
  fetchAdditionalCategories,
  cloneAdditionalCategory,
  deleteAdditionalCategory,
} from "@pod/services/additionalProduct";
import { ManagedResourceWorkspace } from "@pod/components/ResourceWorkspace";
import { useTable } from "@pod/hooks/useTable";
import { ResourceCategoryDetails } from "@pod/components/ResourceWorkspace/CategoryDetails";
import CategoryChildren from "./category-children";

export default function AdditionalProductsPage() {
  const { loading, setParams, refresh, pagination, tableData } = useTable(
    fetchAdditionalCategories,
    {
      pageSize: 20,
      defaultParams: { orderType: "desc", orderBy: "id" },
    },
  );
  return (
    <ManagedResourceWorkspace
      titleKey="nativeLibrary.additionalProducts"
      helpUrl="https://doc.shoppaas.co/web/#/5/173"
      loading={loading}
      categories={tableData?.rows}
      cloneCategory={cloneAdditionalCategory}
      deleteCategory={deleteAdditionalCategory}
      onChange={refresh}
      BasicInformation={BasicInformation}
      CategoryChildren={CategoryChildren}
      pagination={pagination}
      onSearch={(name) => setParams({ name })}
    />
  );
}

function BasicInformation({ id, onChange }: { id: number | null; onChange(id: number): void }) {
  return <ResourceCategoryDetails kind="additional-products" id={id} onChange={onChange} />;
}
