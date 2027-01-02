"use client";
import PresentationEditor from "./presentation-editor";
import CompositionPreview from "./composition-preview";
import { orderedGallery } from "@/modules/customization/presentation-gallery-order";
import { publicationIssues } from "@/modules/customization/product-presentation-model";
import { DropdownButton } from "@pod/components/DropdownButton/DropdownButton";
import MockupEditor from "./mockup-editor";
import { cloneMockupDraft } from "./native-model-adapter";
import ArtworkEditorModal from "./artwork-editor-modal";
import UnlinkArtworkButton from "./unlink-artwork-button";
import type { IBasicArtwork } from "@pod/types/artwork";
import type { NativeMockupComposition } from "@/modules/customization/native-mockup";
import { useAdminT } from "@/i18n/admin/client";
import { localizeBindingError } from "@/i18n/admin/binding-errors";
import { useLocale } from "next-intl";
import { Alert, Button, App, Space, Tag, Collapse, Input, Modal, Tooltip } from "antd";
import {
  EditOutlined,
  HolderOutlined,
  PlusOutlined,
  SwapOutlined,
  LinkOutlined,
  SaveOutlined,
  RocketOutlined,
} from "@ant-design/icons";
import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Scaffold } from "@pod/components/Scaffold/Scaffold";
import { useRouter } from "next/navigation";
import { useReturnToList } from "return-kit";
import StepCard from "./step-card";
import DesignPicker from "./design-picker";
import ProductAssociationModal from "./product-association-modal";
import { hasProductSpecificDraft, retargetDraftPresentation } from "./draft-product-switch";
import { useDraftArtworkDetails } from "./draft-artwork-details";
import styles from "./campaign-detail.module.css";

const noticeClass = "m-0 [@media(max-width:768px)]:mx-[12px] [@media(max-width:768px)]:mt-[12px]";
const basicFieldClass = "mb-[20px] flex flex-col items-start gap-[10px] [&_label]:font-medium";
const thumbnailTextClass =
  "flex min-w-0 flex-1 flex-col gap-[4px] px-[12px] [&_strong]:truncate [&_strong]:font-medium [&_small]:text-[12px] [&_small]:text-[var(--pod-admin-muted)]";
import { storefrontPreviewUrl } from "./storefront-preview";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import {
  findCustomizationDesignOptions,
  openCustomizationProductDraft,
  saveProductCustomization,
  publishProductCustomization,
} from "@/services/customization-bindings";
import {
  maxProductDesigns,
  type ProductCustomizationDraft,
  type DesignOption,
} from "@/modules/customization/product-binding-model";
export default function ProductBindingEditor({
  model: initialModel,
  initialOptions,
  checkoutTesting = null,
}: {
  model: ProductCustomizationDraft;
  initialOptions: DesignOption[];
  checkoutTesting?: "manual" | "local_development" | "isolated_fixture" | null;
}) {
  const t = useAdminT(),
    locale = useLocale(),
    router = useRouter();
  const backToList = useReturnToList("/admin/customization/customized-products");
  const { modal, message } = App.useApp();
  const [model, setModel] = useState(initialModel);
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [changingProduct, setChangingProduct] = useState(false);
  const productChangeInFlight = useRef(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [allMappingOpen, setAllMappingOpen] = useState(false);
  const [printSizeOpen, setPrintSizeOpen] = useState(false);
  const [editingArtworkId, setEditingArtworkId] = useState<number>();
  const [artworkRevisions, setArtworkRevisions] = useState<Record<number, number>>({});
  const closeArtworkEditor = useCallback(() => setEditingArtworkId(undefined), []);
  const designSortId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [revision, setRevision] = useState(model.revision);
  const [previewState, setPreviewState] = useState(model.previewState);
  const [selected, setSelected] = useState(model.designs.map((d) => d.id));
  const designDetails = useDraftArtworkDetails(
    model.product.id,
    selected,
    model.artworkDetails,
    model.editable && model.presentationAvailable,
  );
  const [options, setOptions] = useState(() =>
    Array.from(new Map([...model.designs, ...initialOptions].map((d) => [d.id, d])).values()),
  );
  const [saved, setSaved] = useState(model.designs.map((d) => d.id));
  const [presentation, setPresentation] = useState(model.presentation);
  const [savedPresentation, setSavedPresentation] = useState(model.presentation);
  const [mockupEditorId, setMockupEditorId] = useState<number>();
  const [mockupDraft, setMockupDraft] = useState<NativeMockupComposition[] | null>(null);
  const [status, setStatus] = useState("");
  const [pending, start] = useTransition();
  const [searching, setSearching] = useState(false);
  const searchVersion = useRef(0);
  const selectedRef = useRef(model.designs.map((d) => d.id));
  useEffect(
    () => () => {
      searchVersion.current++;
    },
    [],
  );
  const artworkDirty = JSON.stringify(selected) !== JSON.stringify(saved);
  const dirty = artworkDirty || JSON.stringify(presentation) !== JSON.stringify(savedPresentation);
  function artworkSaved(artwork: IBasicArtwork) {
    if (!selectedRef.current.includes(artwork.id)) return;
    setOptions((previous) => [
      ...previous.filter((option) => option.id !== artwork.id),
      {
        id: artwork.id,
        name: artwork.name,
        previewUrl: artwork.thumb_image || artwork.preview_image,
        width: artwork.width,
        height: artwork.high,
      },
    ]);
    setPreviewState((previous) => (previous === "published" ? "stale" : previous));
    setArtworkRevisions((previous) => ({
      ...previous,
      [artwork.id]: (previous[artwork.id] ?? 0) + 1,
    }));
    void designDetails.refreshArtwork(artwork.id);
  }
  function search(value: string) {
    const version = ++searchVersion.current;
    setSearching(true);
    void findCustomizationDesignOptions(value)
      .then((result) => {
        if (searchVersion.current !== version) return;
        setOptions((prev) =>
          Array.from(
            new Map(
              [...prev.filter((d) => selectedRef.current.includes(d.id)), ...result].map((d) => [
                d.id,
                d,
              ]),
            ).values(),
          ),
        );
      })
      .catch(() => {
        if (searchVersion.current === version) setStatus("搜索设计失败，请重试");
      })
      .finally(() => {
        if (searchVersion.current === version) setSearching(false);
      });
  }
  function changeDesigns(value: number[]) {
    if (!model.editable || pending || value.length > maxProductDesigns) return;
    selectedRef.current = value;
    setSelected(value);
    setPresentation((previous) => {
      const mockups = previous.mockups
        .map((c) => ({
          ...c,
          layers: c.layers.filter((l) => l.type === "image" || value.includes(l.artworkId)),
        }))
        .filter((c) => c.layers.some((l) => l.type !== "image"));
      return {
        ...previous,
        mockups,
        display: mockups.length
          ? previous.display
          : { ...previous.display, previewButton: false, mobilePreview: false },
        regions: previous.regions.filter((r) => value.includes(r.artworkId)),
        skuRules: previous.skuRules.flatMap((r) => {
          const designs = r.designs.filter((d) => value.includes(d.artworkId));
          return designs.length ? [{ ...r, designs }] : [];
        }),
      };
    });
  }
  function dragEnd({ active, over }: DragEndEvent) {
    if (!model.editable || pending || !over || active.id === over.id) return;
    const from = selected.indexOf(Number(active.id)),
      to = selected.indexOf(Number(over.id));
    if (from < 0 || to < 0) return;
    const next = arrayMove(selected, from, to);
    selectedRef.current = next;
    setSelected(next);
  }
  function save(andPublish = false) {
    if (andPublish && publishIssues.length) {
      setStatus(publishIssues[0]);
      return;
    }
    if (presentation.configurationName !== undefined && !presentation.configurationName.trim()) {
      message.error(t("binding.campaignNameRequired"));
      return;
    }
    const nextPresentation =
      presentation.configurationName === undefined
        ? presentation
        : { ...presentation, configurationName: presentation.configurationName.trim() };
    setStatus("");
    start(async () => {
      const result = await saveProductCustomization({
        productId: model.product.id,
        revision,
        artworkIds: selected,
        ...(model.presentationAvailable ? { presentation: nextPresentation } : {}),
      });
      if (!result.ok) {
        setStatus(result.message);
        return;
      }
      setRevision(result.revision);
      setSaved(selected);
      setPresentation(nextPresentation);
      setSavedPresentation(nextPresentation);
      setStatus("草稿已保存");
      if (previewState === "published") setPreviewState("stale");
      if (andPublish) {
        const pub = await publishProductCustomization(model.product.id, result.revision, true);
        if (pub.ok) {
          setRevision(pub.revision);
          setPreviewState("published");
          setStatus("顾客定制预览已发布");
        } else setStatus(pub.message);
      }
      if (model.product.id !== initialModel.product.id) {
        router.replace("/admin/customization/customized-products/" + model.product.id);
      }
    });
  }
  async function applyProduct(productId: number) {
    if (
      revision !== 0 ||
      pending ||
      productChangeInFlight.current ||
      productId === model.product.id
    )
      return;
    productChangeInFlight.current = true;
    setChangingProduct(true);
    try {
      const result = await openCustomizationProductDraft(productId);
      if (!result.ok) {
        message.error(t("binding.productSelectionFailed"));
        return;
      }
      const next = result.draft;
      setModel(next);
      setRevision(0);
      setPreviewState("draft");
      setSaved(next.designs.map((design) => design.id));
      setSavedPresentation(next.presentation);
      // Retain linked design IDs and generic form preferences; all physical
      // product/SKU-specific placements must be configured against this new catalog product.
      setPresentation(retargetDraftPresentation);
      setMockupEditorId(undefined);
      setMockupDraft(null);
      setStatus("");
      setProductPickerOpen(false);
    } catch {
      message.error(t("binding.productSelectionFailed"));
    } finally {
      productChangeInFlight.current = false;
      setChangingProduct(false);
    }
  }
  function changeProduct(productId: number) {
    if (revision !== 0 || productId === model.product.id || changingProduct) return;
    if (hasProductSpecificDraft(presentation)) {
      modal.confirm({
        title: t("binding.confirmChangeDraftProduct"),
        onOk: () => applyProduct(productId),
      });
    } else void applyProduct(productId);
  }

  function cancel() {
    if (dirty)
      modal.confirm({
        title: t("binding.discardChanges"),
        onOk: backToList,
      });
    else backToList();
  }
  function publishCurrent() {
    if (publishIssues.length) {
      setStatus(publishIssues[0]);
      return;
    }
    setStatus("");
    start(async () => {
      const result = await publishProductCustomization(model.product.id, revision, true);
      if (result.ok) {
        setRevision(result.revision);
        setPreviewState("published");
        setStatus("顾客定制预览已发布");
      } else setStatus(result.message);
    });
  }
  const editDisabledReason = !model.editable
    ? t("binding.readOnly")
    : !model.presentationAvailable
      ? t("binding.presentationUnavailable")
      : pending
        ? t("common.loading")
        : !selected.length
          ? t("binding.previewNoDesigns")
          : designDetails.status === "error"
            ? t("binding.draftArtworkDetailsFailed")
            : designDetails.status === "loading"
              ? t("binding.previewLoading")
              : undefined;
  const canConfigure = !editDisabledReason;
  const publishIssues = publicationIssues(presentation, selected, model.skus);
  function requestPublish() {
    if (publishIssues.length) {
      setStatus(publishIssues[0]);
      if (publishIssues[0].startsWith("请先绑定") && canConfigure) setAllMappingOpen(true);
      else if (publishIssues[0].startsWith("请先设置打印尺寸") && canConfigure)
        setPrintSizeOpen(true);
      return;
    }
    modal.confirm({
      title: t("binding.confirmPublish"),
      content: t(
        checkoutTesting === "manual"
          ? "binding.confirmInfoManual"
          : checkoutTesting
            ? "binding.confirmInfoLocal"
            : "binding.confirmInfo",
      ),
      onOk: () => (dirty ? save(true) : publishCurrent()),
    });
  }
  const storefrontUrl = storefrontPreviewUrl({
    productId: model.product.id,
    productEnabled: model.product.enabled,
    revision,
  });
  const presentationProps = {
    value: presentation,
    onChange: setPresentation,
    artworks: designDetails.artworks,
    skus: model.skus,
    disabled: !canConfigure,
  };
  return (
    <Scaffold
      title={t(revision === 0 ? "binding.addProduct" : "binding.editMeta")}
      cardWrap={false}
      actions={
        <Space
          wrap
          align="center"
          size={8}
          className={styles.headerActions}
          inert={editingArtworkId !== undefined}
        >
          {previewState !== "draft" && (
            <Tag color={previewState === "published" ? "success" : "warning"}>
              {t(previewState === "published" ? "binding.previewPublished" : "binding.stale")}
            </Tag>
          )}
          <Button type="text" className={styles.originalHeaderButton} onClick={cancel}>
            {t("common.cancel")}
          </Button>
          <Tooltip title={storefrontUrl ? undefined : t("binding.previewNeedsCreated")}>
            <span className="inline-flex">
              <Button
                type="text"
                icon={<LinkOutlined />}
                className={styles.originalPreviewButton}
                href={storefrontUrl}
                disabled={!storefrontUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("binding.previewAction")}
              </Button>
            </span>
          </Tooltip>
          <DropdownButton
            text={t("common.save")}
            icon={<SaveOutlined />}
            loading={pending}
            disabled={!model.editable || !dirty}
            dropdownClassName="group"
            dropdownPlacement="bottomRight"
            dropdownContent={
              model.publishable ? (
                <Button
                  size="middle"
                  icon={<RocketOutlined />}
                  loading={pending}
                  disabled={
                    pending ||
                    !model.product.enabled ||
                    !selected.length ||
                    (!dirty && revision === 0)
                  }
                  className="group-hover:!bg-[var(--color-primary)] group-hover:!text-white"
                  onClick={requestPublish}
                >
                  {t("binding.saveUpdate")}
                </Button>
              ) : undefined
            }
            onClick={() => save()}
          />
        </Space>
      }
    >
      <div className="flex min-w-0 flex-col gap-[20px]" inert={editingArtworkId !== undefined}>
        {status && (
          <div className={noticeClass}>
            <Alert
              showIcon
              type={
                ["草稿已保存", "顾客定制预览已发布", "顾客定制预览已撤下"].includes(status)
                  ? "success"
                  : "error"
              }
              title={
                status === "草稿已保存"
                  ? t("binding.saved")
                  : status === "顾客定制预览已发布"
                    ? t("binding.published")
                    : status === "顾客定制预览已撤下"
                      ? t("binding.unpublished")
                      : status === "搜索设计失败，请重试"
                        ? t("binding.searchError")
                        : localizeBindingError(locale, status)
              }
            />
          </div>
        )}
        {!model.editable && (
          <div className={noticeClass}>
            <Alert type="info" title={t("binding.readOnly")} />
          </div>
        )}
        <StepCard title={t("binding.basicInfo")}>
          <div className={basicFieldClass}>
            <label>{t("binding.campaignName")}</label>
            <Input
              aria-label={t("binding.campaignName")}
              value={presentation.configurationName ?? model.product.name}
              readOnly={!model.editable || !model.presentationAvailable}
              disabled={pending}
              maxLength={200}
              status={
                presentation.configurationName !== undefined &&
                !presentation.configurationName.trim()
                  ? "error"
                  : undefined
              }
              onChange={(event) => {
                const configurationName = event.target.value;
                setPresentation((previous) => ({ ...previous, configurationName }));
              }}
              size="large"
              className="w-[min(100%,480px)]!"
            />
          </div>
          <div className={basicFieldClass}>
            <label>{t("binding.linkProduct")}</label>
            <div className={styles.thumbnailBlock}>
              {model.product.imageUrl && <img src={model.product.imageUrl} alt="" />}
              <div className={thumbnailTextClass}>
                <strong>{model.product.name}</strong>
                <small>
                  #{model.product.id} · {model.skus.length} SKU
                </small>
              </div>
              <Link href={"/admin/products/" + model.product.id} target="_blank" rel="noreferrer">
                <Button type="link" icon={<LinkOutlined />}>
                  {t("binding.skuLink")}
                </Button>
              </Link>
            </div>
            {revision === 0 && model.editable && (
              <Button
                icon={<SwapOutlined />}
                disabled={pending}
                onClick={() => setProductPickerOpen(true)}
              >
                {t("binding.changeProduct")}
              </Button>
            )}
          </div>
          <div className={basicFieldClass}>
            <div className={styles.designAssociationHeader}>
              <label>{t("binding.designs")}</label>
              <Button
                type="link"
                icon={<LinkOutlined />}
                disabled={!selected.length || !model.skus.length || !canConfigure}
                onClick={() => setAllMappingOpen(true)}
              >
                {t("binding.connectDesignAndSku")}
              </Button>
              <Button
                type="link"
                disabled={!selected.length || !canConfigure}
                onClick={() => setPrintSizeOpen(true)}
              >
                {t("binding.printSize")}
              </Button>
            </div>
            {selected.length > 0 && publishIssues.length > 0 && (
              <Alert
                type="warning"
                showIcon
                title={
                  <Space orientation="vertical" size={2}>
                    {publishIssues.map((issue) => (
                      <span key={issue}>{localizeBindingError(locale, issue)}</span>
                    ))}
                  </Space>
                }
              />
            )}
            <DndContext id={designSortId} sensors={sensors} onDragEnd={dragEnd}>
              <SortableContext items={selected} strategy={verticalListSortingStrategy}>
                <div className="flex max-w-full flex-col gap-0 [@media(max-width:768px)]:w-full">
                  {selected.map((id) => {
                    const option = options.find((d) => d.id === id),
                      detail = designDetails.artworks.find((a) => a.id === id);
                    return (
                      <DesignRow
                        key={id}
                        id={id}
                        name={option?.name ?? t("binding.designPrefix") + id}
                        image={detail?.previewUrl ?? option?.previewUrl}
                        width={detail?.width ?? option?.width}
                        height={detail?.height ?? option?.height}
                        disabled={!model.editable || pending}
                        onEdit={() => setEditingArtworkId(id)}
                        onRemove={() => changeDesigns(selected.filter((x) => x !== id))}
                      />
                    );
                  })}
                </div>
              </SortableContext>
            </DndContext>
            <Button
              aria-label={t("binding.designs")}
              title={t("binding.designs")}
              icon={<PlusOutlined />}
              disabled={!model.editable || pending || selected.length >= maxProductDesigns}
              onClick={() => {
                setPickerOpen(true);
                search("");
              }}
            />
            {pickerOpen && (
              <DesignPicker
                open
                onCancel={() => setPickerOpen(false)}
                onSelect={(id) => {
                  if (!selected.includes(id)) changeDesigns([...selected, id]);
                  setPickerOpen(false);
                }}
                options={options}
                selected={selected}
                searching={searching}
                search={search}
              />
            )}
          </div>
          {model.presentationAvailable && (
            <Collapse
              ghost
              items={[
                {
                  key: "display",
                  label: t("binding.moreSettings"),
                  children: <PresentationEditor {...presentationProps} section="display" />,
                },
              ]}
            />
          )}
        </StepCard>
        <div>
          <CompositionPreview
            key={model.product.id}
            model={model}
            artworkDetails={designDetails.artworks}
            artworkRevisions={artworkRevisions}
            ids={selected}
            presentation={presentation}
            canEditMockup={canConfigure}
            canOpenPublishedCheckout={
              previewState === "published" && !dirty && !pending && model.product.enabled
            }
            editDisabledReason={editDisabledReason}
            retryDesignDetails={designDetails.status === "error" ? designDetails.retry : undefined}
            onEditMockup={(id) => {
              if (!canConfigure) return;
              setMockupEditorId(id);
              setMockupDraft(cloneMockupDraft(presentation.mockups));
            }}
            onAddMockup={(name, image, skuIds = []) => {
              if (!canConfigure || presentation.mockups.length >= 30) return;
              const id = Math.max(0, ...presentation.mockups.map((c) => c.id)) + 1;
              setMockupEditorId(id);
              setMockupDraft([
                ...cloneMockupDraft(presentation.mockups),
                { id, name, ...image, skuIds, layers: [] },
              ]);
              return id;
            }}
            onReorderGallery={(keys) =>
              setPresentation((previous) => ({
                ...previous,
                galleryOrder: keys,
                mockups: orderedGallery(
                  previous.mockups.map((model) => ({ key: "mockup:" + model.id, model })),
                  keys,
                ).map((item) => item.model),
              }))
            }
            onAssignMockup={(id, skuIds) =>
              setPresentation((previous) => ({
                ...previous,
                mockups: previous.mockups.map((c) => (c.id === id ? { ...c, skuIds } : c)),
              }))
            }
            onHideCatalogImage={(url) =>
              setPresentation((previous) => ({
                ...previous,
                hiddenCatalogImages: [...new Set([...(previous.hiddenCatalogImages ?? []), url])],
                galleryOrder: previous.galleryOrder?.filter((key) => key !== "catalog:" + url),
              }))
            }
            onRestoreCatalogImages={(urls) =>
              setPresentation((previous) => {
                const hidden = previous.hiddenCatalogImages?.filter((url) => !urls.includes(url));
                return { ...previous, hiddenCatalogImages: hidden?.length ? hidden : undefined };
              })
            }
            onRemoveMockup={(id) =>
              setPresentation((previous) => {
                const mockups = previous.mockups.filter((c) => c.id !== id);
                return {
                  ...previous,
                  mockups,
                  galleryOrder: previous.galleryOrder?.filter((key) => key !== "mockup:" + id),
                  display: mockups.length
                    ? previous.display
                    : { ...previous.display, previewButton: false, mobilePreview: false },
                };
              })
            }
            renderConfiguration={(skuId) =>
              model.presentationAvailable && designDetails.status === "ready" ? (
                <PresentationEditor {...presentationProps} section="mapping" skuId={skuId} />
              ) : (
                <Alert
                  type="info"
                  title={editDisabledReason ?? t("binding.presentationUnavailable")}
                />
              )
            }
          />
        </div>
        {productPickerOpen && (
          <ProductAssociationModal
            open
            currentProductId={model.product.id}
            changing={changingProduct}
            onCancel={() => setProductPickerOpen(false)}
            onSelect={changeProduct}
          />
        )}
        <Modal
          title={t("binding.printSize")}
          open={printSizeOpen}
          width={760}
          onCancel={() => setPrintSizeOpen(false)}
          onOk={() => setPrintSizeOpen(false)}
          destroyOnHidden
        >
          <PresentationEditor {...presentationProps} section="regions" />
        </Modal>
        <Modal
          title={t("binding.connectDesignAndSku")}
          open={allMappingOpen}
          width={760}
          onCancel={() => setAllMappingOpen(false)}
          onOk={() => setAllMappingOpen(false)}
          destroyOnHidden
        >
          <PresentationEditor {...presentationProps} section="mapping" />
        </Modal>
        {editingArtworkId !== undefined && (
          <ArtworkEditorModal
            key={editingArtworkId}
            productId={model.product.id}
            artworkId={editingArtworkId}
            onClose={closeArtworkEditor}
            onSaved={artworkSaved}
          />
        )}
        {mockupDraft && (
          <MockupEditor
            key={mockupEditorId}
            initialMockupId={mockupEditorId}
            value={mockupDraft}
            artworks={designDetails.artworks}
            disabled={!model.editable || pending}
            onCancel={() => setMockupDraft(null)}
            onConfirm={(next) => {
              setPresentation((previous) => ({
                ...previous,
                mockups: next,
                display: next.length
                  ? previous.display
                  : { ...previous.display, previewButton: false, mobilePreview: false },
              }));
              setMockupDraft(null);
            }}
          />
        )}
      </div>
    </Scaffold>
  );
}
function DesignRow({
  id,
  name,
  image,
  width,
  height,
  disabled,
  onEdit,
  onRemove,
}: {
  id: number;
  name: string;
  image?: string;
  width?: number;
  height?: number;
  disabled: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const t = useAdminT();
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id,
    disabled,
  });
  return (
    <div
      className={styles.designRow}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        type="button"
        className={styles.dragHandle}
        disabled={disabled}
        aria-label={name + " " + t("binding.reorderDesign")}
        {...attributes}
        {...listeners}
      >
        <HolderOutlined />
      </button>
      <div className={styles.thumbnailBlock}>
        {image && <img src={image} alt="" />}
        <div className={thumbnailTextClass}>
          <strong>{name}</strong>
          <small>{width && height ? width + " × " + height : "#" + id}</small>
        </div>
        <UnlinkArtworkButton disabled={disabled} onConfirm={onRemove} />
      </div>
      <Button type="link" disabled={disabled} onClick={onEdit} size="small" icon={<EditOutlined />}>
        {t("binding.edit")}
      </Button>
    </div>
  );
}
