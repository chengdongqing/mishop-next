"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Alert,
  Button,
  Card,
  Empty,
  InputNumber,
  Modal,
  Select,
  Space,
  Spin,
  Typography,
} from "antd";
import { useAdminT } from "@/i18n/admin/client";
import { useLocale } from "next-intl";
import { getArtwork } from "@pod/services/rpc-actions";
import type { ArtworkDetail } from "@pod/contracts/api/v1";
import { legacyCampaign } from "@pod/services/canonical-adapters";
import NativeMockup from "@pod/features/native-product-preview/NativeMockup";
import {
  NativeArtworkRasterContext,
  type NativeArtworkRaster,
} from "@pod/features/native-product-preview/NativeArtworkRasterBridge";
import {
  AdminDraftSimulationContext,
  type AdminDraftSimulation,
  type CaptureAdminDraft,
} from "@pod/features/native-product-preview/AdminDraftSimulationBridge";
import { renderNativeMockupImage } from "@/modules/customization/native-mockup-raster";
import { canvasToBlob } from "@pod/utils/file";
import {
  buildAdminDraftCampaign,
  draftCompositionChoices,
  draftCompositionMockups,
} from "@/modules/customization/admin-draft-composition";
import type { ProductCustomizationDraft } from "@/modules/customization/product-binding-model";
import type { NativeProductPresentation } from "@/modules/customization/product-presentation-model";
import styles from "./composition-preview.module.css";
const PodFront = dynamic(() => import("@pod/features/(front)"), { ssr: false });
type Generated = { url: string; name: string; fileName: string };
type Loaded = { key: string; designs: ArtworkDetail[]; error: boolean };
export default function CompositionPreview({
  model,
  ids,
  presentation,
  onEditMockup,
  canEditMockup,
}: {
  model: ProductCustomizationDraft;
  ids: number[];
  presentation: NativeProductPresentation;
  onEditMockup: () => void;
  canEditMockup: boolean;
}) {
  const t = useAdminT(),
    locale = useLocale();
  const [skuId, setSkuId] = useState(model.skus[0]?.id);
  const sku = model.skus.find((s) => s.id === skuId) ?? model.skus[0];
  const choices = draftCompositionChoices(ids, presentation, sku?.id);
  const choiceKey = JSON.stringify(choices);
  const [refresh, setRefresh] = useState(0);
  const loadKey = choiceKey + "#" + refresh;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    const requested = JSON.parse(choiceKey) as ReturnType<typeof draftCompositionChoices>;
    if (!requested.length) return;
    void (async () => {
      const designs: ArtworkDetail[] = [];
      for (const choice of requested) {
        if (abort.signal.aborted) return;
        const payload = await getArtwork({ params: { id: choice.artworkId } });
        if (!payload.ok || payload.data.id !== choice.artworkId) throw Error("Unavailable artwork");
        designs.push(payload.data);
      }
      if (!abort.signal.aborted) setLoaded({ key: loadKey, designs, error: false });
    })().catch(() => {
      if (!abort.signal.aborted) setLoaded({ key: loadKey, designs: [], error: true });
    });
    return () => abort.abort();
  }, [choiceKey, loadKey]);
  const native = useMemo(() => {
    if (loaded?.key !== loadKey || loaded.error) return null;
    try {
      return legacyCampaign(
        buildAdminDraftCampaign(model.product, sku, loaded.designs, JSON.parse(choiceKey)),
      );
    } catch {
      return null;
    }
  }, [loaded, loadKey, choiceKey, model.product, sku]);
  const mockups = draftCompositionMockups(
    presentation,
    sku?.id,
    choices.map((c) => c.artworkId),
  );
  const [mockupId, setMockupId] = useState<number>();
  const mockup = mockups.find((c) => c.id === mockupId) ?? mockups[0];
  const raster = useRef<NativeArtworkRaster | null>(null);
  const capture = useRef<CaptureAdminDraft | null>(null);
  const urls = useRef<string[]>([]),
    generation = useRef(0);
  const [dialog, setDialog] = useState<"images" | "cart" | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [generated, setGenerated] = useState<Generated[]>([]),
    [simulation, setSimulation] = useState<AdminDraftSimulation | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [cartSummary, setCartSummary] = useState({ name: "", sku: "", price: "0", quantity: 1 });
  const [notice, setNotice] = useState("");
  function clear() {
    generation.current++;
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current = [];
  }
  function close() {
    clear();
    setDialog(null);
    setBusy(false);
    setGenerated([]);
    setSimulation(null);
  }
  useEffect(
    () => () => {
      generation.current++;
      for (const url of urls.current) URL.revokeObjectURL(url);
    },
    [],
  );
  async function generate(mode: "images" | "cart", designOnly = false) {
    setNotice("");
    const render = raster.current,
      snapshot = capture.current;
    if (!render || !snapshot) {
      setNotice(t("binding.previewLoading"));
      return;
    }
    clear();
    const seq = generation.current;
    setGenerated([]);
    setSimulation(null);
    setError("");
    setBusy(true);
    setDialog(mode);
    setCartSummary({
      name: model.product.name,
      sku: sku?.name ?? "",
      price: sku?.price ?? model.product.price ?? "0",
      quantity,
    });
    try {
      if (mode === "cart") {
        try {
          const result = await snapshot();
          if (seq !== generation.current) return;
          setSimulation(result);
        } catch {
          if (seq === generation.current) {
            setError(t("binding.simFormIncomplete"));
            setBusy(false);
          }
          return;
        }
      }
      const append = (blob: Blob, name: string, fileName: string) => {
        if (seq !== generation.current) return;
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        setGenerated((previous) => [...previous, { url, name, fileName }]);
      };
      if (mockup && !designOnly)
        append(
          await renderNativeMockupImage(mockup, render, presentation.display.previewQuality),
          mockup.name,
          "mockup-" + mockup.id + ".webp",
        );
      else
        for (const choice of choices) {
          if (seq !== generation.current) return;
          const canvas = await render(choice.artworkId);
          append(
            await canvasToBlob(canvas, "image/png"),
            loaded?.designs.find((d) => d.id === choice.artworkId)?.name ?? "#" + choice.artworkId,
            "design-" + choice.artworkId + ".png",
          );
        }
    } catch {
      if (seq === generation.current) setError(t("binding.previewFailed"));
    } finally {
      if (seq === generation.current) setBusy(false);
    }
  }
  const previewReady = !!native;
  const hostImage = sku?.imageUrl || model.product.imageUrl;
  return (
    <Card
      title={t("binding.composition")}
      extra={
        <Space wrap>
          <Button onClick={() => setRefresh((r) => r + 1)} disabled={!choices.length}>
            {t("binding.loadPreview")}
          </Button>
          <Button type="primary" disabled={!canEditMockup} onClick={onEditMockup}>
            {t("binding.editMockup")}
          </Button>
        </Space>
      }
    >
      <Typography.Paragraph type="secondary">{t("binding.compositionInfo")}</Typography.Paragraph>
      {model.skus.length > 0 && (
        <Space wrap className={styles.variant}>
          <label htmlFor="composition-sku">{t("binding.previewSku")}</label>
          <Select
            id="composition-sku"
            aria-label={t("binding.previewSku")}
            value={sku?.id}
            style={{ minWidth: 200 }}
            options={model.skus.map((s) => ({ value: s.id, label: s.name }))}
            onChange={setSkuId}
          />
        </Space>
      )}
      {!choices.length ? (
        <Empty description={t("binding.previewNoDesigns")} />
      ) : (
        <div className={styles.workspace}>
          <section className={styles.mockup} aria-label={t("binding.liveMockup")}>
            <Typography.Title level={5}>{t("binding.liveMockup")}</Typography.Title>
            {mockup && previewReady ? (
              <NativeMockup key={mockup.id} composition={mockup} skuId={sku?.id ?? 0} />
            ) : (
              <>
                {hostImage && (
                  <img className={styles.productImage} src={hostImage} alt={model.product.name} />
                )}
                {!mockup && <Alert type="info" message={t("binding.noMockupPreview")} />}
              </>
            )}
            {mockups.length > 1 && (
              <div className={styles.thumbnails}>
                {mockups.map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    aria-pressed={m.id === mockup?.id}
                    aria-label={m.name}
                    onClick={() => setMockupId(m.id)}
                  >
                    <img src={m.imageUrl} alt="" />
                  </button>
                ))}
              </div>
            )}
            <Space wrap>
              {mockup && (
                <Button disabled={!previewReady || busy} onClick={() => void generate("images")}>
                  {t("binding.generateEffect")}
                </Button>
              )}
              <Button
                disabled={!previewReady || busy}
                onClick={() => void generate("images", true)}
              >
                {t("binding.generateDesign")}
              </Button>
            </Space>
          </section>
          <section className={styles.form} aria-label={t("binding.liveForm")}>
            <Typography.Title level={5}>{t("binding.liveForm")}</Typography.Title>
            {native ? (
              <NativeArtworkRasterContext.Provider value={raster}>
                <AdminDraftSimulationContext.Provider value={capture}>
                  <PodFront
                    key={loadKey}
                    initialCampaign={native}
                    previewOnly
                    previewDirection={locale === "ar" ? "rtl" : "ltr"}
                  />
                </AdminDraftSimulationContext.Provider>
              </NativeArtworkRasterContext.Provider>
            ) : loaded?.key === loadKey ? (
              <Alert type="error" message={t("binding.previewFailed")} />
            ) : (
              <Spin tip={t("binding.previewLoading")}>
                <div style={{ minHeight: 160 }} />
              </Spin>
            )}
            {notice && <Alert type="info" message={notice} />}
            <Space wrap className={styles.actions}>
              <label htmlFor="simulation-quantity">{t("binding.simQuantity")}</label>
              <InputNumber
                id="simulation-quantity"
                min={1}
                max={99}
                precision={0}
                value={quantity}
                onChange={(v) => setQuantity(v ?? 1)}
              />
              <Button
                type="primary"
                disabled={!previewReady || busy}
                onClick={() => void generate("cart")}
              >
                {t("binding.simCart")}
              </Button>
            </Space>
          </section>
        </div>
      )}
      <Modal
        title={t(dialog === "cart" ? "binding.simCartTitle" : "binding.generatedPreview")}
        open={!!dialog}
        onCancel={close}
        footer={null}
        width={790}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          message={t(dialog === "cart" ? "binding.simCartInfo" : "binding.previewRasterInfo")}
        />
        {busy && <Spin spinning style={{ marginBlock: 16 }} />}
        {error && <Alert type="error" message={error} />}
        {dialog === "cart" && simulation && (
          <div className={styles.cartSummary}>
            <Typography.Title level={5}>{cartSummary.name}</Typography.Title>
            <Typography.Text>
              {cartSummary.sku} · ×{cartSummary.quantity}
            </Typography.Text>
            <Typography.Text>
              {t("binding.simBasePrice")}: {cartSummary.price}
            </Typography.Text>
            <Typography.Text strong>
              {t("binding.simSubtotal")}:{" "}
              {(Number(cartSummary.price) * cartSummary.quantity).toFixed(2)}
            </Typography.Text>
            {simulation.designs.map((d) => (
              <div key={d.id}>
                <Typography.Text strong>
                  {d.name} · {d.template}
                </Typography.Text>
                {d.answers.length ? (
                  <dl>
                    {d.answers.map((a, i) => (
                      <div key={i}>
                        <dt>{a.label}</dt>
                        <dd>{a.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <Typography.Paragraph type="secondary">
                    {t("binding.simNoAnswers")}
                  </Typography.Paragraph>
                )}
              </div>
            ))}
          </div>
        )}
        {generated.map((item) => (
          <figure key={item.url} className={styles.generated}>
            <img src={item.url} alt={item.name} />
            <figcaption>
              {item.name} ·{" "}
              <a href={item.url} download={item.fileName}>
                {t("binding.downloadPreview")}
              </a>
            </figcaption>
          </figure>
        ))}
      </Modal>
    </Card>
  );
}
