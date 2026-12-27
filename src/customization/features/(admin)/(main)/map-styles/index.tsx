import { fetchMapStyles, cloneMapStyle, deleteMapStyle } from "@pod/services/mapStyles";
import { ManagedResourceWorkspace } from "@pod/components/ResourceWorkspace";
import { useTable } from "@pod/hooks/useTable";
import { ResourceCategoryDetails } from "@pod/components/ResourceWorkspace/CategoryDetails";
import CategoryChildren from "./category-children";

export default function MapStylesPage() {
  const { loading, setParams, refresh, pagination, tableData } = useTable(fetchMapStyles, {
    pageSize: 20,
    defaultParams: { orderType: "desc", orderBy: "id" },
  });
  return (
    <ManagedResourceWorkspace
      titleKey="nativeLibrary.mapStyles"
      helpUrl="https://doc.shoppaas.co/web/#/5/238"
      loading={loading}
      categories={tableData?.rows}
      cloneCategory={cloneMapStyle}
      deleteCategory={deleteMapStyle}
      onChange={refresh}
      BasicInformation={BasicInformation}
      CategoryChildren={CategoryChildren}
      pagination={pagination}
      onSearch={(name) => setParams({ name })}
    />
  );
}

function BasicInformation({ id, onChange }: { id: number | null; onChange(id: number): void }) {
  return <ResourceCategoryDetails kind="map-styles" id={id} onChange={onChange} />;
}
