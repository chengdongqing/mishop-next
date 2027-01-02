"use client";
import PreviewCanvasSkeleton from "@pod/components/PreviewCanvasSkeleton";
import { useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import { Alert, App, Button, Empty, Modal, Typography, Tooltip, Checkbox } from "antd";
import {
  PlusOutlined,
  EditOutlined,
  DownloadOutlined,
  LeftOutlined,
  RightOutlined,
  ApartmentOutlined,
  LinkOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import StorefrontButton from "@/components/ui/button";
import NumberInput from "@/components/ui/number-input";
import { verifyMockupImage } from "@/modules/customization/native-mockup-readiness";
import { ImagePicker } from "@pod/components/ImagePicker/ImagePicker";
import type { IArtworkImage } from "@pod/types/artwork";
import { useAdminT } from "@/i18n/admin/client";
import { useLocale } from "next-intl";
import { getArtwork } from "@pod/services/rpc-actions";
import type { ArtworkDetail } from "@pod/contracts/api/v1";
import { legacyCampaign } from "@pod/services/canonical-adapters";
import NativeMockup from "@pod/features/native-product-preview/NativeMockup";
import { NativeRepositionMockupContext } from "@pod/features/native-product-preview/NativeRepositionMockupContext";
import NativePersonalizationSkeleton from "@pod/features/native-product-preview/NativePersonalizationSkeleton";
import NativePurchaseDrawer from "@pod/features/native-product-preview/NativePurchaseDrawer";
import {
  NativeArtworkRasterContext,
  type NativeArtworkRaster,
} from "@pod/features/native-product-preview/NativeArtworkRasterBridge";
import { AdminCampaignPreviewContext } from "@pod/features/native-product-preview/AdminCampaignPreviewContext";
import {
  catalogMockupImages,
  type CatalogMockupImage,
} from "@/modules/customization/catalog-mockup-images";
import { adoptCatalogMockup, CatalogMockupAdoptionError } from "./catalog-mockup-asset";
import { renderNativeMockupImage } from "@/modules/customization/native-mockup-raster";
import { canvasToBlob } from "@pod/utils/file";
import { getArtworkRasterSize } from "@pod/utils/artwork/artworkRasterSize";
import {
  buildAdminDraftCampaign,
  draftCompositionChoices,
  draftCompositionMockups,
} from "@/modules/customization/admin-draft-composition";
import type { ProductCustomizationDraft } from "@/modules/customization/product-binding-model";
import type {
  NativeProductPresentation,
  PresentationArtwork,
} from "@/modules/customization/product-presentation-model";
import styles from "./composition-preview.module.css";
import { orderedGallery } from "@/modules/customization/presentation-gallery-order";
import { EditorSortableList } from "@pod/components/EditorWorkspace/EditorSortableList";
import GalleryThumbnail from "./gallery-thumbnail";
import {
  PointerSensor,
  KeyboardSensor,
  useSensors,
  useSensor,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import StepCard from "./step-card";
import SkuSelect from "./sku-select";
function AdminPersonalizationSkeleton() {
  const t = useAdminT();
  return <NativePersonalizationSkeleton label={t("binding.previewLoading")} />;
}
const PodFront = dynamic(() => import("@pod/features/(front)"), {
  ssr: false,
  loading: AdminPersonalizationSkeleton,
});
type PreviewSlot = { name: string; fileName: string; width: number; height: number };
type Generated = PreviewSlot & { url: string };
type Loaded = { key: string; choiceKey: string; designs: ArtworkDetail[]; error: boolean };
export default function CompositionPreview({
  model,
  artworkDetails,
  artworkRevisions,
  ids,
  presentation,
  onEditMockup,
  canEditMockup,
  canOpenPublishedCheckout,
  editDisabledReason,
  retryDesignDetails,
  onAddMockup,
  onAssignMockup,
  onRemoveMockup,
  onHideCatalogImage,
  onRestoreCatalogImages,
  onReorderGallery,
  renderConfiguration,
}: {
  model: ProductCustomizationDraft;
  artworkDetails?: PresentationArtwork[];
  artworkRevisions: Record<number, number>;
  ids: number[];
  presentation: NativeProductPresentation;
  onEditMockup: (id?: number) => void;
  onAddMockup: (
    fileName: string,
    image: { imageUrl: string; width: number; height: number },
    skuIds?: number[],
  ) => number | undefined;
  renderConfiguration: (skuId?: number) => ReactNode;
  onAssignMockup: (id: number, skuIds: number[]) => void;
  onRemoveMockup: (id: number) => void;
  onHideCatalogImage: (url: string) => void;
  onRestoreCatalogImages: (urls: string[]) => void;
  onReorderGallery: (keys: string[]) => void;
  canEditMockup: boolean;
  canOpenPublishedCheckout: boolean;
  editDisabledReason?: string;
  retryDesignDetails?: () => void;
}) {
  const t = useAdminT(),
    locale = useLocale();
  const { message } = App.useApp();
  const [skuId, setSkuId] = useState(model.skus[0]?.id);
  const sku = model.skus.find((s) => s.id === skuId) ?? model.skus[0];
  const choices = draftCompositionChoices(ids, presentation, sku?.id);
  const choiceKey = JSON.stringify(choices);
  const [refresh, setRefresh] = useState(0);
  const versionsKey = JSON.stringify(
    choices.map((c) => [c.artworkId, refresh, artworkRevisions[c.artworkId] ?? 0]),
  );
  const loadKey = choiceKey + "#" + versionsKey;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const cachedDesigns = useRef(new Map<number, { version: string; data: ArtworkDetail }>());
  useEffect(() => {
    const abort = new AbortController();
    const requested = JSON.parse(choiceKey) as ReturnType<typeof draftCompositionChoices>;
    const versions = new Map(
      (JSON.parse(versionsKey) as [number, number, number][]).map(([id, manual, edited]) => [
        id,
        manual + ":" + edited,
      ]),
    );
    const wanted = new Set(requested.map((c) => c.artworkId));
    for (const id of cachedDesigns.current.keys())
      if (!wanted.has(id)) cachedDesigns.current.delete(id);
    if (!requested.length) return;
    void (async () => {
      const designs: ArtworkDetail[] = [];
      for (const choice of requested) {
        if (abort.signal.aborted) return;
        const version = versions.get(choice.artworkId)!;
        const cached = cachedDesigns.current.get(choice.artworkId);
        if (cached?.version === version) {
          designs.push(cached.data);
          continue;
        }
        const payload = await getArtwork(choice.artworkId);
        if (abort.signal.aborted) return;
        if (!payload.ok || payload.data.id !== choice.artworkId) throw Error("Unavailable artwork");
        cachedDesigns.current.set(choice.artworkId, { version, data: payload.data });
        designs.push(payload.data);
      }
      if (!abort.signal.aborted) setLoaded({ key: loadKey, choiceKey, designs, error: false });
    })().catch(() => {
      if (!abort.signal.aborted) setLoaded({ key: loadKey, choiceKey, designs: [], error: true });
    });
    return () => abort.abort();
  }, [choiceKey, loadKey, versionsKey]);
  const native = useMemo(() => {
    if (loaded?.choiceKey !== choiceKey || loaded.error) return null;
    try {
      return legacyCampaign(
        buildAdminDraftCampaign(model.product, sku, loaded.designs, JSON.parse(choiceKey)),
      );
    } catch {
      return null;
    }
  }, [loaded, choiceKey, model.product, sku]);
  const mockups = useMemo(
    () =>
      draftCompositionMockups(
        presentation,
        sku?.id,
        (JSON.parse(choiceKey) as ReturnType<typeof draftCompositionChoices>).map(
          (c) => c.artworkId,
        ),
      ),
    [presentation, sku?.id, choiceKey],
  );
  const [mockupId, setMockupId] = useState<number>();
  const images = presentation.mockups;
  const [catalogUrl, setCatalogUrl] = useState<string>();
  const allCatalog = catalogMockupImages(model.product.imageUrl, model.skus);
  const hiddenUrls = new Set(presentation.hiddenCatalogImages);
  const catalog = allCatalog.filter((c) => !hiddenUrls.has(c.url));
  const hiddenCatalog = allCatalog.filter((c) => hiddenUrls.has(c.url));
  const validCatalogUrl = catalog.some((c) => c.url === catalogUrl) ? catalogUrl : undefined;
  const activeImage =
    images.find((c) => c.id === mockupId) ??
    (validCatalogUrl
      ? undefined
      : (mockups[0] ?? images.find((c) => !c.skuIds.length || c.skuIds.includes(sku?.id ?? 0))));
  const selectedCatalog = activeImage
    ? undefined
    : (catalog.find((c) => c.url === validCatalogUrl) ??
      catalog.find((c) => c.url === sku?.imageUrl) ??
      catalog.find((c) => sku && c.skuIds.includes(sku.id)) ??
      catalog[0]);
  const mockup = mockups.find((c) => c.id === activeImage?.id);
  const gallery = orderedGallery(
    [
      ...images.map((image) => ({
        key: "mockup:" + image.id,
        url: image.imageUrl,
        name: image.name,
        image,
      })),
      ...catalog.map((candidate) => ({
        key: "catalog:" + candidate.url,
        url: candidate.url,
        name: candidate.name,
        candidate,
      })),
    ],
    presentation.galleryOrder,
  );
  const gallerySensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  function reorderGallery({ active, over }: DragEndEvent) {
    if (!canEditMockup || !over || active.id === over.id) return;
    const from = gallery.findIndex((g) => g.key === active.id),
      to = gallery.findIndex((g) => g.key === over.id);
    if (from >= 0 && to >= 0) {
      if (activeKey) selectGallery(activeKey);
      onReorderGallery(arrayMove(gallery, from, to).map((g) => g.key));
    }
  }
  const activeKey = activeImage
    ? "mockup:" + activeImage.id
    : selectedCatalog
      ? "catalog:" + selectedCatalog.url
      : "";
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [restoreCatalogOpen, setRestoreCatalogOpen] = useState(false);
  const [restoreCatalogSelection, setRestoreCatalogSelection] = useState<string[]>([]);
  function hideCatalog(url: string) {
    if (!canEditMockup) return;
    if (catalogUrl === url) setCatalogUrl(undefined);
    onHideCatalogImage(url);
  }
  const [assignId, setAssignId] = useState<number>();
  const [assignSkuIds, setAssignSkuIds] = useState<number[]>([]);
  const [mappingOpen, setMappingOpen] = useState(false);
  function selectGallery(key: string) {
    const item = gallery.find((g) => g.key === key);
    if (!item) return;
    if ("image" in item && item.image) {
      setMockupId(item.image.id);
      setCatalogUrl(undefined);
    } else {
      setCatalogUrl(item.url);
      setMockupId(undefined);
    }
  }
  function moveImage(direction: number) {
    const index = gallery.findIndex((g) => g.key === activeKey);
    if (gallery.length)
      selectGallery(gallery[(index + direction + gallery.length) % gallery.length].key);
  }
  const raster = useRef<NativeArtworkRaster | null>(null);
  const urls = useRef<string[]>([]),
    generation = useRef(0);
  const [dialog, setDialog] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [generated, setGenerated] = useState<Generated[]>([]);
  const [previewSlots, setPreviewSlots] = useState<PreviewSlot[]>([]);
  const [designOnlyPreview, setDesignOnlyPreview] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const maxQuantity = Math.max(1, Math.min(99, sku?.stock ?? 99));
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const latestUpload = useRef({ canEditMockup, onAddMockup });
  useEffect(() => {
    latestUpload.current = { canEditMockup, onAddMockup };
  }, [canEditMockup, onAddMockup]);
  const uploadInFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function addMockupFromLibrary(item: IArtworkImage) {
    if (uploadInFlight.current || !canEditMockup || presentation.mockups.length >= 30) return;
    setImagePickerOpen(false);
    uploadInFlight.current = true;
    setUploading(true);
    setNotice("");
    try {
      const width = Number(item.width),
        height = Number(item.height),
        imageUrl = item.image_url;
      if (
        !/^\/api\/customization\/(?:v1\/assets|media)\/[A-Za-z0-9_-]{1,128}$/.test(imageUrl) ||
        !Number.isSafeInteger(width) ||
        !Number.isSafeInteger(height) ||
        width < 1 ||
        height < 1 ||
        width > 12000 ||
        height > 12000 ||
        width * height > 40_000_000
      )
        throw Error("Invalid image");
      await verifyMockupImage({ url: imageUrl, width, height });
      if (mounted.current && latestUpload.current.canEditMockup) {
        const id = latestUpload.current.onAddMockup(item.name.slice(0, 120) || "Mockup", {
          width,
          height,
          imageUrl,
        });
        if (id !== undefined) {
          setMockupId(id);
        }
      }
    } catch {
      if (mounted.current) setNotice(t("binding.mockupUploadFailed"));
    } finally {
      uploadInFlight.current = false;
      if (mounted.current) setUploading(false);
    }
  }
  function clear() {
    generation.current++;
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current = [];
  }
  function close() {
    clear();
    setDialog(false);
    setBusy(false);
    setGenerated([]);
    setPreviewSlots([]);
  }
  useEffect(
    () => () => {
      generation.current++;
      for (const url of urls.current) URL.revokeObjectURL(url);
    },
    [],
  );
  async function generate() {
    const designOnly = !mockup;
    setNotice("");
    const render = raster.current;
    if (!render) {
      setNotice(t("binding.previewLoading"));
      return;
    }
    clear();
    const seq = generation.current;
    setGenerated([]);
    const slots: PreviewSlot[] = mockup
      ? [
          {
            name: mockup.name,
            fileName: "mockup-" + mockup.id + ".webp",
            width: mockup.width,
            height: mockup.height,
          },
        ]
      : choices.flatMap((choice) => {
          const artwork = loaded?.designs.find((a) => a.id === choice.artworkId);
          if (!artwork?.width || !artwork?.height) return [];
          return [
            {
              name: artwork.name,
              fileName: "design-" + choice.artworkId + ".png",
              ...getArtworkRasterSize(artwork.width, artwork.height, 1),
            },
          ];
        });
    setPreviewSlots(slots);
    setDesignOnlyPreview(designOnly);
    setError("");
    setBusy(true);
    setDialog(true);
    try {
      const append = (blob: Blob, item: PreviewSlot) => {
        if (seq !== generation.current) return;
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        setGenerated((previous) => [...previous, { ...item, url }]);
      };
      if (mockup && !designOnly)
        append(await renderNativeMockupImage(mockup, render, presentation.display.previewQuality), {
          name: mockup.name,
          fileName: "mockup-" + mockup.id + ".webp",
          width: mockup.width,
          height: mockup.height,
        });
      else
        for (const choice of choices) {
          if (seq !== generation.current) return;
          const canvas = await render(choice.artworkId);
          append(await canvasToBlob(canvas, "image/png"), {
            name:
              loaded?.designs.find((d) => d.id === choice.artworkId)?.name ??
              "#" + choice.artworkId,
            fileName: "design-" + choice.artworkId + ".png",
            width: canvas.width,
            height: canvas.height,
          });
        }
    } catch {
      if (seq === generation.current) setError(t("binding.previewFailed"));
    } finally {
      if (seq === generation.current) setBusy(false);
    }
  }
  async function editCatalog(candidate: CatalogMockupImage) {
    if (uploadInFlight.current || !canEditMockup || images.length >= 30) return;
    setUploading(true);
    uploadInFlight.current = true;
    setNotice("");
    try {
      const image = await adoptCatalogMockup(model.product.id, candidate.url);
      if (mounted.current && latestUpload.current.canEditMockup) {
        const id = latestUpload.current.onAddMockup(
          candidate.name.slice(0, 120),
          image,
          candidate.skuIds,
        );
        if (id !== undefined) {
          setCatalogUrl(candidate.url);
          setMockupId(id);
        }
      }
    } catch (error) {
      if (mounted.current)
        setNotice(
          t(
            error instanceof CatalogMockupAdoptionError && error.reason === "network"
              ? "binding.catalogImportNetworkFailed"
              : "binding.catalogImportFailed",
          ),
        );
    } finally {
      uploadInFlight.current = false;
      if (mounted.current) setUploading(false);
    }
  }
  function editActive() {
    if (activeImage) onEditMockup(activeImage.id);
    else if (selectedCatalog) void editCatalog(selectedCatalog);
    else setImagePickerOpen(true);
  }
  const previewReady = !!native && loaded?.key === loadKey;
  const hostImage = activeImage?.imageUrl || selectedCatalog?.url;
  const designNames = choices
    .map((c) =>
      loaded?.key === loadKey
        ? loaded.designs.find((a) => a.id === c.artworkId)?.name
        : (artworkDetails ?? model.artworkDetails).find((a) => a.id === c.artworkId)?.name,
    )
    .filter(Boolean)
    .join(locale === "zh-CN" || locale === "zh-TW" ? "、" : ", ");
  const liveFields = (
    <>
      {native ? (
        <NativeArtworkRasterContext.Provider value={raster}>
          <NativeRepositionMockupContext.Provider
            value={{ mockups, skuId: sku?.id ?? 0, preferredId: mockup?.id }}
          >
            <AdminCampaignPreviewContext.Provider value={true}>
              <PodFront
                key={choiceKey}
                initialCampaign={native}
                previewOnly
                previewDirection={locale === "ar" ? "rtl" : "ltr"}
              />
            </AdminCampaignPreviewContext.Provider>
          </NativeRepositionMockupContext.Provider>
        </NativeArtworkRasterContext.Provider>
      ) : loaded?.key === loadKey ? (
        <Alert type="error" title={t("binding.previewFailed")} />
      ) : (
        <AdminPersonalizationSkeleton />
      )}
    </>
  );
  const formActions = (
    <div className={styles.formActions}>
      <StorefrontButton
        storefrontStyle
        outlined
        size="large"
        className={styles.previewButton}
        aria-label={t("binding.previewAction")}
        disabled={!previewReady || busy}
        onClick={() => void generate()}
      >
        {t("binding.previewAction")}
      </StorefrontButton>
      <div className={styles.purchaseRow}>
        <NumberInput
          min={1}
          max={maxQuantity}
          value={Math.min(quantity, maxQuantity)}
          onChange={setQuantity}
          labels={{
            decrease: t("binding.reduceQuantity"),
            increase: t("binding.increaseQuantity"),
            quantity: t("binding.purchaseQuantity"),
          }}
        />
        <StorefrontButton
          size="large"
          className={styles.cartButton}
          onClick={() => {
            if (!canOpenPublishedCheckout || !sku) {
              message.info(t("binding.checkoutPublishFirst"));
              return;
            }
            if (sku.stock !== undefined && sku.stock <= 0) {
              message.info(t("binding.checkoutOutOfStock"));
              return;
            }
            message.info(t("binding.checkoutConfirmOnStorefront"));
            window.open(
              `/products/${model.product.id}/buy?sku=${sku.id}`,
              "_blank",
              "noopener,noreferrer",
            );
          }}
        >
          {t("binding.addToCart")}
        </StorefrontButton>
      </div>
    </div>
  );
  return (
    <StepCard
      title={t("binding.composition")}
      actions={
        <Tooltip title={t("binding.loadPreview")}>
          <Button
            type="text"
            aria-label={t("binding.loadPreview")}
            icon={<ReloadOutlined />}
            disabled={!choices.length}
            onClick={() => setRefresh((r) => r + 1)}
          />
        </Tooltip>
      }
    >
      {!choices.length ? (
        <Empty description={t("binding.previewNoDesigns")} />
      ) : (
        <div className={styles.workspace}>
          <section className={styles.mockup} aria-label={t("binding.liveMockup")}>
            <div
              className={styles.carousel}
              style={
                mockup
                  ? ({ "--mockup-aspect": mockup.width / mockup.height } as CSSProperties)
                  : undefined
              }
            >
              {mockup && previewReady ? (
                <NativeMockup
                  key={mockup.id}
                  composition={mockup}
                  skuId={sku?.id ?? 0}
                  showCaption={false}
                  labels={{
                    assetInvalid: t("binding.mockupInvalid"),
                    perspectiveUnsupported: t("binding.perspectiveUnsupported"),
                    artworkLoading: t("binding.artworkLoading"),
                    layoutLoading: t("binding.layoutLoading"),
                    imageLoading: t("binding.imageLoading"),
                    caption: t("binding.mockupCaption"),
                  }}
                />
              ) : mockup && loaded?.key !== loadKey ? (
                <div
                  data-native-mockup={mockup.id}
                  role="status"
                  aria-busy="true"
                  aria-label={t("binding.artworkLoading")}
                  className="relative w-full"
                  style={{ aspectRatio: mockup.width / mockup.height }}
                >
                  <PreviewCanvasSkeleton />
                </div>
              ) : hostImage ? (
                <img className={styles.productImage} src={hostImage} alt={model.product.name} />
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
              )}
              <Tooltip title={editDisabledReason ?? t("binding.editMockup")}>
                <Button
                  className={styles.imageEdit}
                  type="text"
                  aria-label={t("binding.editMockup")}
                  icon={<EditOutlined />}
                  disabled={!canEditMockup || uploading}
                  onClick={editActive}
                />
              </Tooltip>
              {activeImage && (
                <Button
                  className={styles.assignButton}
                  icon={<ApartmentOutlined />}
                  disabled={!canEditMockup}
                  onClick={() => {
                    setAssignId(activeImage.id);
                    setAssignSkuIds(activeImage.skuIds);
                  }}
                >
                  {t("binding.assignSku")}
                </Button>
              )}
              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    className={styles.prev}
                    aria-label={t("binding.previousImage")}
                    onClick={() => moveImage(-1)}
                  >
                    <LeftOutlined />
                  </button>
                  <button
                    type="button"
                    className={styles.next}
                    aria-label={t("binding.nextImage")}
                    onClick={() => moveImage(1)}
                  >
                    <RightOutlined />
                  </button>
                </>
              )}
            </div>
            <div className={styles.thumbnails}>
              <EditorSortableList
                items={gallery.map((item) => item.key)}
                sensors={gallerySensors}
                strategy={rectSortingStrategy}
                onDragEnd={reorderGallery}
              >
                {gallery.map((item) => (
                  <GalleryThumbnail
                    key={item.key}
                    id={item.key}
                    url={item.url}
                    composition={
                      previewReady && "image" in item && item.image
                        ? mockups.find((c) => c.id === item.image?.id)
                        : undefined
                    }
                    skuId={sku?.id ?? 0}
                    name={item.name}
                    isActive={item.key === activeKey}
                    disabled={!canEditMockup || uploading}
                    onSelect={() => selectGallery(item.key)}
                    onOpenEditor={() => {
                      selectGallery(item.key);
                      if ("image" in item && item.image) onEditMockup(item.image.id);
                      else if ("candidate" in item && item.candidate)
                        void editCatalog(item.candidate);
                    }}
                    catalogCandidate={"candidate" in item && Boolean(item.candidate)}
                    onRemove={
                      "image" in item && item.image
                        ? () => onRemoveMockup(item.image!.id)
                        : "candidate" in item && item.candidate
                          ? () => hideCatalog(item.candidate!.url)
                          : undefined
                    }
                  />
                ))}
              </EditorSortableList>
              <button
                type="button"
                className={styles.addThumbnail}
                aria-label={t("binding.addImage")}
                disabled={!canEditMockup || images.length >= 30 || uploading}
                onClick={() => setImagePickerOpen(true)}
              >
                <PlusOutlined />
              </button>
            </div>
            {hiddenCatalog.length > 0 && (
              <Button
                type="link"
                icon={<ReloadOutlined />}
                className={styles.restoreCatalogLink}
                disabled={!canEditMockup || uploading}
                onClick={() => {
                  setRestoreCatalogSelection([]);
                  setRestoreCatalogOpen(true);
                }}
              >
                {t("binding.restoreCatalogImages")}
              </Button>
            )}
            {editDisabledReason && (
              <Alert
                type="info"
                showIcon
                title={editDisabledReason}
                action={
                  retryDesignDetails ? (
                    <Button size="small" onClick={retryDesignDetails}>
                      {t("binding.retryDesignDetails")}
                    </Button>
                  ) : undefined
                }
              />
            )}
            {notice && <Alert type="info" title={notice} />}
          </section>
          <section className={styles.form} aria-label={t("binding.liveForm")}>
            <div className={styles.productHeader}>
              <Typography.Title level={4}>{model.product.name}</Typography.Title>
              <Typography.Text strong>{sku?.price ?? model.product.price ?? "—"}</Typography.Text>
            </div>
            {model.skus.length > 0 && (
              <SkuSelect
                skus={model.skus}
                sku={sku}
                onChange={(id) => {
                  setSkuId(id);
                  setQuantity(1);
                  setMockupId(undefined);
                  setCatalogUrl(undefined);
                }}
              />
            )}
            <Button
              className={styles.mappingLink}
              type="link"
              icon={<LinkOutlined />}
              onClick={() => setMappingOpen(true)}
            >
              {t("binding.connectTemplates")}
            </Button>
            {presentation.display.formMode === "drawer" ? (
              <>
                <Button
                  type="primary"
                  className={styles.startCustomization}
                  disabled={!previewReady}
                  onClick={() => setDrawerOpen(true)}
                >
                  {t("binding.openPersonalization")}
                </Button>
                <NativePurchaseDrawer
                  title={t("binding.liveForm")}
                  open={drawerOpen}
                  onClose={() => setDrawerOpen(false)}
                  previewAspect={mockup ? mockup.width / mockup.height : undefined}
                  preview={
                    drawerOpen && mockup && previewReady ? (
                      <NativeMockup
                        composition={mockup}
                        skuId={sku?.id ?? 0}
                        showCaption={false}
                        labels={{
                          assetInvalid: t("binding.mockupInvalid"),
                          perspectiveUnsupported: t("binding.perspectiveUnsupported"),
                          artworkLoading: t("binding.artworkLoading"),
                          layoutLoading: t("binding.layoutLoading"),
                          imageLoading: t("binding.imageLoading"),
                          caption: t("binding.mockupCaption"),
                        }}
                      />
                    ) : (
                      hostImage && (
                        <img
                          className={styles.drawerImage}
                          src={hostImage}
                          alt={model.product.name}
                        />
                      )
                    )
                  }
                  footer={formActions}
                >
                  <div className={styles.drawerFields}>
                    <Typography.Title level={3}>{t("binding.liveForm")}</Typography.Title>
                    {liveFields}
                  </div>
                </NativePurchaseDrawer>
              </>
            ) : (
              <>
                <Typography.Title level={5} className={styles.formTitle}>
                  {t("binding.liveForm")}
                </Typography.Title>
                {designNames && (
                  <Typography.Text className={styles.designSource}>
                    {t("binding.designSource")} <b>{designNames}</b>
                  </Typography.Text>
                )}
                {liveFields}
                {formActions}
              </>
            )}
          </section>
        </div>
      )}
      {imagePickerOpen && (
        <ImagePicker
          open
          type="campaign"
          count={1}
          onCancel={() => setImagePickerOpen(false)}
          onSelect={(items) => {
            if (items[0]) void addMockupFromLibrary(items[0]);
          }}
        />
      )}
      <Modal
        title={t("binding.restoreCatalogImages")}
        open={restoreCatalogOpen}
        okButtonProps={{ disabled: !restoreCatalogSelection.length || !canEditMockup }}
        onCancel={() => setRestoreCatalogOpen(false)}
        onOk={() => {
          if (canEditMockup)
            onRestoreCatalogImages(restoreCatalogSelection.filter((url) => hiddenUrls.has(url)));
          setRestoreCatalogOpen(false);
        }}
        destroyOnHidden
      >
        <div className={styles.restoreCatalogList}>
          <Checkbox.Group
            value={restoreCatalogSelection}
            options={hiddenCatalog.map((candidate) => ({
              value: candidate.url,
              label: (
                <span className={styles.restoreCatalogItem}>
                  <img src={candidate.url} alt="" loading="lazy" />
                  {candidate.name}
                </span>
              ),
            }))}
            onChange={(urls) => setRestoreCatalogSelection(urls as string[])}
          />
        </div>
      </Modal>
      <Modal
        title={t("binding.assignSku")}
        open={assignId !== undefined}
        onCancel={() => setAssignId(undefined)}
        onOk={() => {
          if (assignId !== undefined) onAssignMockup(assignId, assignSkuIds);
          setAssignId(undefined);
        }}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">{t("binding.mockupSKU")}</Typography.Paragraph>
        <Checkbox.Group
          value={assignSkuIds}
          options={model.skus.map((s) => ({ label: s.name, value: s.id }))}
          onChange={(ids) => setAssignSkuIds(ids as number[])}
        />
      </Modal>
      <Modal
        title={t("binding.connectTemplates")}
        open={mappingOpen}
        onCancel={() => setMappingOpen(false)}
        onOk={() => setMappingOpen(false)}
        destroyOnHidden
      >
        {renderConfiguration(sku?.id)}
      </Modal>
      <Modal
        title={t(designOnlyPreview ? "binding.designPreviewTitle" : "binding.effectPreviewTitle")}
        open={!!dialog}
        onCancel={close}
        footer={null}
        width={790}
        destroyOnHidden
      >
        {error && <Alert type="error" title={error} />}
        <div aria-busy={busy} className={styles.generatedImages}>
          {(busy ? previewSlots : generated).map((slot) => {
            const item = generated.find((image) => image.fileName === slot.fileName);
            const dimensions = item ?? slot;
            const ratio = dimensions.width / dimensions.height;
            return (
              <figure
                key={slot.fileName}
                className={styles.generated}
                style={{
                  width: `min(100%, ${dimensions.width}px, ${55 * ratio}vh)`,
                  aspectRatio: ratio,
                }}
              >
                {item ? (
                  <>
                    <img src={item.url} alt={item.name} />
                    <Tooltip title={t("binding.downloadPreview")}>
                      <a
                        className={styles.generatedDownload}
                        href={item.url}
                        download={item.fileName}
                        aria-label={t("binding.downloadPreview") + " " + item.name}
                      >
                        <DownloadOutlined aria-hidden="true" />
                      </a>
                    </Tooltip>
                  </>
                ) : (
                  <div className="absolute inset-0" role="status" aria-label={t("common.loading")}>
                    <PreviewCanvasSkeleton />
                  </div>
                )}
              </figure>
            );
          })}
        </div>
      </Modal>
    </StepCard>
  );
}
