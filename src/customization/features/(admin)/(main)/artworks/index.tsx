import Pagination, { type PaginationProps } from "@/components/ui/pagination";
import {
  AdminViewSwitcher,
  AdminRefreshButton,
  AdminCollectionAction,
} from "@/components/admin/collection-controls";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import {
  ImportJobsButton,
  useTeeinblueJobs,
} from "@pod/features/standalone/imports/teeinblue-jobs";
import { useAdminSession } from "@pod/contexts/admin-session";
import { LazyContainer, Scaffold } from "@pod/components";
import { ParamsType, useTable } from "@pod/hooks/useTable";
import { fetchArtworkPageable } from "@pod/services/artwork";
import { useArtworkListRetention } from "@pod/routing/artwork-list-retention";
import { IBasicArtwork } from "@pod/types/artwork";
import { adjustImageSize } from "@pod/utils/document";
import { Page } from "@pod/utils/request";
import { useLocalStorageState, useToggle, useUpdateEffect } from "ahooks";
import { Empty, Modal, Skeleton, Space } from "antd";
import { useMemo, useState, useEffect } from "react";
import { useNavigate } from "@pod/routing/navigation";
import styles from "./styles.module.css";
import ArtworkCard, { type ArtworkViewMode } from "./artwork-card";
import ImportModal from "./import-modal";

export default function ArtworksPage() {
  const t = useAdminT();
  const retention = useArtworkListRetention();

  const {
    loading: tableLoading,
    tableData: loadedTableData,
    fetchData,
    params,
    setParams,
    pagination,
  } = useTable(fetchArtworkPageable, {
    manual: true,
    defaultParams: { status: "all", page: 1, limit: 12 },
    onSuccess() {
      retention?.clearSaved();
    },
  });

  // Activity reconnects effects when the list becomes visible again. The
  // original table data remains mounted; don't launch a new initial request.
  useEffect(() => {
    if (!loadedTableData) fetchData();
  }, [fetchData, loadedTableData]);

  const completedImportVersion = useTeeinblueJobs((state) => state.completedVersion);
  useUpdateEffect(() => {
    fetchData();
  }, [completedImportVersion]);

  const savedArtworks = retention?.saved;
  const displayTableData = useMemo(
    () =>
      loadedTableData && {
        ...loadedTableData,
        rows: loadedTableData.rows.map((artwork) => savedArtworks?.get(artwork.id) ?? artwork),
      },
    [loadedTableData, savedArtworks],
  );

  return (
    <Scaffold
      title={t("nativeLibrary.designLibrary")}
      cardWrap={false}
      description={t("nativeLibrary.designDescription")}
      actions={<Header refreshArtworks={fetchData} />}
    >
      <div className={styles.library}>
        <SearchableArtworkGrid
          tableData={displayTableData}
          loading={tableLoading || !loadedTableData}
          pagination={pagination}
          params={params}
          setParams={setParams}
          fetchData={fetchData}
        />
      </div>
    </Scaffold>
  );
}

function Header({ refreshArtworks }: { refreshArtworks(): void }) {
  const t = useAdminT();
  const readOnly = useAdminSession()?.readOnly === true;
  const designOnly = useAdminSession()?.scope === "design";
  const [importOpen, { toggle: toggleImport }] = useToggle();
  const navigate = useNavigate();

  return (
    <>
      <Space size={8}>
        {!designOnly && (
          <AdminCollectionAction kind="import" onClick={toggleImport}>
            {t("common.import")}
          </AdminCollectionAction>
        )}
        {!readOnly && <ImportJobsButton />}
        {!readOnly && (
          <AdminCollectionAction kind="create" onClick={() => navigate("/artworks/create")} />
        )}
      </Space>

      {!designOnly && (
        <LazyContainer open={importOpen} destroyOnHidden>
          <ImportModal onCancel={toggleImport} onImported={refreshArtworks} />
        </LazyContainer>
      )}
    </>
  );
}

function SearchableArtworkGrid({
  tableData,
  loading,
  pagination,
  params,
  fetchData,
  setParams,
}: {
  tableData?: Page<IBasicArtwork>;
  loading: boolean;
  pagination: PaginationProps;
  params: ParamsType;
  fetchData(): void;
  setParams: (params: ParamsType) => void;
}) {
  const t = useAdminT();
  const [previewItem, setPreviewItem] = useState<IBasicArtwork | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [storedViewMode, setViewMode] = useLocalStorageState<ArtworkViewMode>(
    "artworks_view_mode",
    { defaultValue: "grid" },
  );
  const viewMode: ArtworkViewMode = storedViewMode === "list" ? "list" : "grid";

  const handleSearch = (name: string) => setParams({ name, page: 1 });

  return (
    <>
      <section className="min-w-0" aria-label={t("nativeLibrary.designList")} aria-busy={loading}>
        <div data-admin-collection-toolbar className={styles.toolbar}>
          <div className={styles.search_area}>
            <AdminSubmitSearch
              allowClear
              className="admin-search-control min-w-0 max-w-[300px] flex-1"
              placeholder={t("nativeLibrary.designName")}
              aria-label={t("nativeLibrary.searchDesign")}

              defaultValue={typeof params.name === "string" ? params.name : undefined}
              onSearch={handleSearch}
            />
          </div>
          <div className={styles.toolbar_actions}>
            <AdminViewSwitcher
              value={viewMode}
              onChange={setViewMode}
              label={t("nativeLibrary.designView")}
              gridLabel={t("nativeLibrary.gridView")}
              listLabel={t("nativeLibrary.listView")}
            />
            <AdminRefreshButton loading={loading} onRefresh={fetchData} />
          </div>
        </div>

        {loading ? (
          <div className={styles.grid} data-artwork-view={viewMode} aria-hidden="true">
            {Array.from({ length: Math.max(tableData?.rows.length ?? 0, 6) }, (_, key) => (
              <div
                key={key}
                data-admin-collection-card
                className={styles.skeleton_card}
                data-artwork-card-view={viewMode}
              >
                <Skeleton.Image active className={styles.skeleton_image} />
                <Skeleton active paragraph={{ rows: 1 }} />
              </div>
            ))}
          </div>
        ) : tableData?.total ? (
          <div>
            <div className={styles.grid} data-artwork-view={viewMode}>
              {tableData.rows.map((artwork) => (
                <ArtworkCard
                  key={artwork.id}
                  artwork={artwork}
                  viewMode={viewMode}
                  onRefresh={fetchData}
                  onPreview={(artwork) => {
                    setPreviewItem(artwork);
                    setPreviewOpen(true);
                  }}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="grid min-h-[320px] place-items-center rounded-[var(--pod-admin-card-radius)] border border-dashed border-[var(--pod-admin-border)] bg-[var(--pod-admin-subtle)]">
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                params.name ? t("nativeLibrary.noMatchingDesign") : t("nativeLibrary.noDesigns")
              }
            />
          </div>
        )}
        {!!tableData?.total && (
          <div className="mt-[20px] flex justify-end border-t border-[var(--pod-admin-border)] pt-[14px]">
            <Pagination compact {...pagination} pageSizeOptions={[12, 24, 36, 48]} />
          </div>
        )}
      </section>

      {previewItem && (
        <PreviewModal
          artwork={previewItem}
          open={previewOpen}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </>
  );
}

function PreviewModal({
  artwork,
  open,
  onClose,
}: {
  artwork: IBasicArtwork;
  open: boolean;
  onClose(): void;
}) {
  const t = useAdminT();
  // Retain the same selected artwork through the closing animation; destroy
  // only the modal contents once hidden rather than replacing its props with null.
  const width = useMemo(() => {
    if (
      !Number.isFinite(artwork.width) ||
      !Number.isFinite(artwork.high) ||
      artwork.width <= 0 ||
      artwork.high <= 0
    )
      return undefined;
    return Math.min(artwork.width, adjustImageSize(artwork.width, artwork.high).width);
  }, [artwork]);

  return (
    <Modal
      open={open}
      destroyOnHidden
      title={artwork.name}
      width={width}
      okText={t("nativeLibrary.previewImage")}
      okButtonProps={{ disabled: !artwork.preview_image }}
      onOk={() => {
        if (artwork.preview_image)
          window.open(artwork.preview_image, "_blank", "noopener,noreferrer");
      }}
      onCancel={onClose}
    >
      <div
        className="mt-[20px] bg-[#fff]! shadow-[0_3px_10px_rgb(0_0_0/10%)]"
        data-artwork-preview-surface=""
      >
        {artwork.preview_image ? (
          <img
            alt={artwork.name}
            src={artwork.preview_image}
            className="m-auto max-w-full object-scale-down"
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("nativeLibrary.noPreview")} />
        )}
      </div>
    </Modal>
  );
}
