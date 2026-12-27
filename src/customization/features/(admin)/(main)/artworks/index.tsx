import Pagination, { type PaginationProps } from "@/components/ui/pagination";
import { AdminSearchGlyph } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import {
  ImportJobsButton,
  useTeeinblueJobs,
} from "@pod/features/standalone/imports/teeinblue-jobs";
import { useAdminSession } from "@pod/contexts/admin-session";
import { LazyContainer, Scaffold } from "@pod/components";
import { ParamsType, useTable } from "@pod/hooks/useTable";
import { fetchArtworkCategoryTree, fetchArtworkPageable } from "@pod/services/artwork";
import { useArtworkTableStore } from "@pod/stores/artwork/artworkTable";
import { IArtworkCategory, IBasicArtwork } from "@pod/types/artwork";
import { adjustImageSize } from "@pod/utils/document";
import { Page } from "@pod/utils/request";
import {
  AppstoreOutlined,
  ImportOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import {
  useDebounceFn,
  useLocalStorageState,
  useMemoizedFn,
  useRequest,
  useToggle,
  useUpdateEffect,
} from "ahooks";
import { Button, Empty, Input, Modal, Skeleton, Space, Tooltip } from "antd";
import { useMemo, useState } from "react";
import { useNavigate } from "@pod/routing/navigation";
import styles from "./styles.module.css";
import ArtworkCard, { type ArtworkViewMode } from "./artwork-card";
import CategoryTree from "./category-tree";
import ImportModal from "./import-modal";

export default function ArtworksPage() {
  const t = useAdminT();
  const { tableData, queryParams, categoryTree, setTableData, setQueryParams, setCategoryTree } =
    useArtworkTableStore();

  const { loading: categoryLoading, refresh: refreshCategoryTree } = useRequest(async () => {
    const tree = (await fetchArtworkCategoryTree()).data;
    setCategoryTree(tree || []);
  });

  const {
    loading: tableLoading,
    fetchData,
    params,
    setParams,
    pagination,
  } = useTable(fetchArtworkPageable, {
    defaultParams: {
      status: "all",
      ...queryParams,
    },
    defaultTableData: tableData,
    onSuccess(data) {
      setTableData(data);
    },
  });

  const completedImportVersion = useTeeinblueJobs((state) => state.completedVersion);
  useUpdateEffect(() => {
    fetchData();
  }, [completedImportVersion]);

  useUpdateEffect(() => {
    setQueryParams(params);
  }, [params]);

  const handleCategorySelect = useMemoizedFn((id) => {
    setParams({
      category_id: id,
      page: 1,
    });
  });

  const [categoryPanelOpen, setCategoryPanelOpen] = useLocalStorageState<boolean>(
    "artworks_category_panel_open",
    {
      defaultValue: true,
    },
  );

  return (
    <Scaffold
      title={t("nativeLibrary.designLibrary")}
      description={t("nativeLibrary.designDescription")}
      actions={<Header categoryTree={categoryTree} params={params} refreshArtworks={fetchData} />}
    >
      <div className={styles.library} data-categories-open={categoryPanelOpen === true}>
        <aside
          id="artwork-categories"
          inert={!categoryPanelOpen}
          aria-hidden={!categoryPanelOpen}
          className="min-w-0 self-stretch border-e border-[var(--pod-admin-border)] pe-[16px] [@media(max-width:850px)]:border-e-0 [@media(max-width:850px)]:border-b [@media(max-width:850px)]:px-0 [@media(max-width:850px)]:pt-0 [@media(max-width:850px)]:pb-[12px]"
          hidden={!categoryPanelOpen}
          aria-label={t("nativeLibrary.designCategory")}
          aria-busy={categoryLoading}
        >
          {categoryLoading && !categoryTree.length ? (
            <Skeleton active title={false} paragraph={{ rows: 4 }} />
          ) : (
            <CategoryTree
              categoryTree={categoryTree}
              selectedId={params.category_id as number}
              onSelect={handleCategorySelect}
              onChange={refreshCategoryTree}
            />
          )}
        </aside>
        <SearchableArtworkGrid
          tableData={tableData}
          loading={tableLoading}
          pagination={pagination}
          params={params}
          setParams={setParams}
          fetchData={fetchData}
          categoryPanelOpen={categoryPanelOpen}
          toggleCategoryPanelOpen={() => {
            setCategoryPanelOpen((open) => !open);
          }}
        />
      </div>
    </Scaffold>
  );
}

function Header({
  categoryTree,
  params,
  refreshArtworks,
}: {
  categoryTree: IArtworkCategory[];
  params: ParamsType;
  refreshArtworks(): void;
}) {
  const t = useAdminT();
  const readOnly = useAdminSession()?.readOnly === true;
  const designOnly = useAdminSession()?.scope === "design";
  const [importOpen, { toggle: toggleImport }] = useToggle();
  const navigate = useNavigate();
  const categoryId = params.category_id as number | undefined;

  return (
    <>
      <Space size={8}>
        <Tooltip title={t("nativeLibrary.help")}>
          <Button
            aria-label={t("nativeLibrary.help")}
            type="text"
            icon={<QuestionCircleOutlined />}
            href="https://doc.shoppaas.co/web/#/5/187"
            target="_blank"
            rel="noopener noreferrer"
          />
        </Tooltip>
        {!designOnly && (
          <Button
            icon={<ImportOutlined />}
            aria-label={t("nativeLibrary.importDesign")}
            onClick={toggleImport}
          >
            {t("nativeLibrary.importDesign")}
          </Button>
        )}
        {!readOnly && <ImportJobsButton />}
        {!readOnly && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            aria-label={t("nativeLibrary.createDesign")}
            onClick={() => navigate(`/artworks/create?categoryId=${categoryId || ""}`)}
          >
            {t("nativeLibrary.createDesign")}
          </Button>
        )}
      </Space>

      {!designOnly && (
        <LazyContainer open={importOpen} destroyOnHidden>
          <ImportModal
            categoryTree={categoryTree}
            categoryId={categoryId}
            onCancel={toggleImport}
            onImported={refreshArtworks}
          />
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
  categoryPanelOpen,
  toggleCategoryPanelOpen,
}: {
  tableData?: Page<IBasicArtwork>;
  loading: boolean;
  pagination: PaginationProps;
  params: ParamsType;
  fetchData(): void;
  setParams: (params: ParamsType) => void;
  categoryPanelOpen?: boolean;
  toggleCategoryPanelOpen: () => void;
}) {
  const t = useAdminT();
  const [previewItem, setPreviewItem] = useState<IBasicArtwork | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [storedViewMode, setViewMode] = useLocalStorageState<ArtworkViewMode>(
    "artworks_view_mode",
    { defaultValue: "grid" },
  );
  const viewMode: ArtworkViewMode = storedViewMode === "list" ? "list" : "grid";

  const { run: handleSearch } = useDebounceFn(
    (value: string) => {
      setParams({
        name: value,
        page: 1,
      });
    },
    { wait: 500 },
  );

  return (
    <>
      <section className="min-w-0" aria-label={t("nativeLibrary.designList")} aria-busy={loading}>
        <div className="flex flex-wrap items-center justify-between gap-[10px]">
          <div className="flex min-w-0 flex-1 items-center gap-[8px] [&>button]:flex-[0_0_auto]">
            <Button
              title={
                categoryPanelOpen
                  ? t("nativeLibrary.hideCategories")
                  : t("nativeLibrary.showCategories")
              }
              aria-label={
                categoryPanelOpen
                  ? t("nativeLibrary.hideCategories")
                  : t("nativeLibrary.showCategories")
              }
              aria-expanded={categoryPanelOpen}
              aria-controls="artwork-categories"
              onClick={toggleCategoryPanelOpen}
            >
              {categoryPanelOpen ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
            </Button>
            <Input
              allowClear
              className="admin-search-control min-w-0 max-w-[300px] flex-1"
              placeholder={t("nativeLibrary.designName")}
              aria-label={t("nativeLibrary.searchDesign")}
              prefix={<AdminSearchGlyph classic={<SearchOutlined />} />}
              defaultValue={typeof params.name === "string" ? params.name : undefined}
              onChange={(e) => {
                handleSearch(e.target.value);
              }}
            />
          </div>
          <div className="flex flex-[0_0_auto] items-center gap-[6px] [@container_(max-width:480px)]:w-full [@container_(max-width:480px)]:justify-between">
            <div
              className="flex flex-[0_0_auto] items-center gap-[6px]"
              role="group"
              aria-label={t("nativeLibrary.designView")}
            >
              <Tooltip title={t("nativeLibrary.gridView")}>
                <Button
                  aria-label={t("nativeLibrary.gridView")}
                  aria-pressed={viewMode === "grid"}
                  type={viewMode === "grid" ? "primary" : "default"}
                  icon={<AppstoreOutlined aria-hidden="true" />}
                  onClick={() => setViewMode("grid")}
                />
              </Tooltip>
              <Tooltip title={t("nativeLibrary.listView")}>
                <Button
                  aria-label={t("nativeLibrary.listView")}
                  aria-pressed={viewMode === "list"}
                  type={viewMode === "list" ? "primary" : "default"}
                  icon={<UnorderedListOutlined aria-hidden="true" />}
                  onClick={() => setViewMode("list")}
                />
              </Tooltip>
            </div>
            <Button icon={<ReloadOutlined />} onClick={fetchData} loading={loading}>
              {t("common.refresh")}
            </Button>
          </div>
        </div>
        <p className="mt-[16px] mb-[10px] text-[13px] text-[var(--pod-admin-muted)]" role="status">
          {tableData
            ? t("nativeLibrary.totalDesigns", { n: tableData.total })
            : t("nativeLibrary.loadingDesigns")}
        </p>
        {loading && !tableData ? (
          <div className={styles.grid} data-artwork-view={viewMode} aria-hidden="true">
            {Array.from({ length: 6 }, (_, key) => (
              <div key={key} className={styles.skeleton_card} data-artwork-card-view={viewMode}>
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
            <div className="mt-[20px] flex justify-end border-t border-[var(--pod-admin-border)] pt-[14px]">
              <Pagination compact {...pagination} pageSizeOptions={[12, 24, 36, 48]} />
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
