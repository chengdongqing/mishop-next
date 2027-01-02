"use client";
import { Alert, Button, Card, InputNumber, Radio, Select, Space, Slider, Typography } from "antd";
import { useState } from "react";
import {
  exceedsPrintPixelBudget,
  selectSkuPhysicalRegions,
} from "@/modules/customization/product-print-regions";
import { useAdminT } from "@/i18n/admin/client";
import {
  printRegionMatchesArtwork,
  defaultPrintDimensions,
  type NativeProductPresentation,
  type PresentationArtwork,
  type PresentationSku,
} from "@/modules/customization/product-presentation-model";
export default function PresentationEditor({
  value,
  onChange,
  artworks,
  skus,
  disabled,
  section,
  skuId,
}: {
  value: NativeProductPresentation;
  onChange: (next: NativeProductPresentation) => void;
  artworks: PresentationArtwork[];
  skus: PresentationSku[];
  disabled: boolean;
  section: "regions" | "mapping" | "display";
  skuId?: number;
}) {
  const t = useAdminT();
  const [regionScope, setRegionScope] = useState<number | "shared">(() =>
    value.regions.some((r) => r.skuId === undefined)
      ? "shared"
      : (skuId ?? skus[0]?.id ?? "shared"),
  );
  const regionSkuId = regionScope === "shared" ? undefined : regionScope;
  const regionRule = value.skuRules.find((rule) => rule.skuId === regionSkuId);
  const scopeArtworks = regionRule
    ? artworks.filter((a) => regionRule.designs.some((d) => d.artworkId === a.id))
    : artworks;
  const available = scopeArtworks.filter(
    (a) => !value.regions.some((r) => r.artworkId === a.id && r.skuId === regionSkuId),
  );
  const inheritedRegions =
    regionSkuId === undefined
      ? []
      : selectSkuPhysicalRegions(
          value.regions,
          scopeArtworks.map((a) => a.id),
          regionSkuId,
        ).filter((region) => region.skuId === undefined);
  const initialArtwork = available.length === 1 ? available[0] : undefined;
  const [newArtworkId, setNewArtworkId] = useState<number | undefined>(initialArtwork?.id);
  const [widthMm, setWidthMm] = useState<number | null>(() =>
    initialArtwork ? (defaultPrintDimensions(initialArtwork)?.widthMm ?? null) : null,
  );
  const [heightMm, setHeightMm] = useState<number | null>(() =>
    initialArtwork ? (defaultPrintDimensions(initialArtwork)?.heightMm ?? null) : null,
  );
  const [dpi, setDpi] = useState<number | null>(300);
  function chooseArtwork(artwork?: PresentationArtwork) {
    setNewArtworkId(artwork?.id);
    const suggested = artwork && defaultPrintDimensions(artwork, dpi ?? 300);
    setWidthMm(suggested?.widthMm ?? null);
    setHeightMm(suggested?.heightMm ?? null);
  }
  const chosen = available.find((a) => a.id === newArtworkId);
  const added =
    chosen &&
    widthMm !== null &&
    heightMm !== null &&
    dpi !== null &&
    widthMm > 0 &&
    heightMm > 0 &&
    Number.isInteger(dpi) &&
    dpi >= 300 &&
    dpi <= 600
      ? {
          artworkId: chosen.id,
          ...(regionSkuId !== undefined ? { skuId: regionSkuId } : {}),
          widthMm,
          heightMm,
          dpi,
        }
      : null;
  const aspectValid = added && printRegionMatchesArtwork(added, chosen);
  const resolutionValid = added && !exceedsPrintPixelBudget([added]);
  const skuOptions = skus.filter((s) => !value.skuRules.some((r) => r.skuId === s.id));
  function region(index: number, patch: Partial<NativeProductPresentation["regions"][number]>) {
    onChange({
      ...value,
      regions: value.regions.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    });
  }
  function mapping(index: number, patch: Partial<NativeProductPresentation["skuRules"][number]>) {
    onChange({
      ...value,
      skuRules: value.skuRules.map((r, i) => (i === index ? { ...r, ...patch } : r)),
    });
  }
  return (
    <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
      {section === "regions" && (
        <>
          <Alert type="info" title={t("binding.printHint")} />
          <Select<number | "shared">
            aria-label={t("binding.printRegionScope")}
            value={regionScope}
            style={{ width: "100%" }}
            options={[
              { value: "shared", label: t("binding.sharedPrintSize") },
              ...skus.map((sku) => ({ value: sku.id, label: sku.name })),
            ]}
            onChange={(scope) => {
              setRegionScope(scope);
              const nextSku = scope === "shared" ? undefined : scope;
              const nextRule = value.skuRules.find((rule) => rule.skuId === nextSku);
              const nextAvailable = artworks.filter(
                (a) =>
                  (!nextRule || nextRule.designs.some((d) => d.artworkId === a.id)) &&
                  !value.regions.some((r) => r.artworkId === a.id && r.skuId === nextSku),
              );
              chooseArtwork(nextAvailable.length === 1 ? nextAvailable[0] : undefined);
            }}
          />
          <Typography.Text type="secondary">
            {t(
              regionSkuId === undefined
                ? "binding.sharedPrintSizeHint"
                : "binding.variantPrintSizeHint",
            )}
          </Typography.Text>
          {inheritedRegions.map((region) => (
            <Typography.Text key={region.artworkId} type="secondary">
              {t("binding.inheritedPrintSize", {
                name:
                  artworks.find((a) => a.id === region.artworkId)?.name ?? "#" + region.artworkId,
                width: region.widthMm,
                height: region.heightMm,
                dpi: region.dpi,
              })}
            </Typography.Text>
          ))}
          {value.regions.map((r, i) => {
            if (r.skuId !== regionSkuId) return null;
            const a = artworks.find((a) => a.id === r.artworkId);
            return (
              <Space key={(r.skuId ?? "shared") + ":" + r.artworkId} wrap align="end">
                <Typography.Text strong>{a?.name ?? `#${r.artworkId}`}</Typography.Text>
                <label>
                  {t("binding.physicalWidth")}
                  <InputNumber
                    aria-label={t("binding.physicalWidth")}
                    min={0.01}
                    value={r.widthMm}
                    disabled={disabled}
                    onChange={(v) => {
                      if (v !== null && a?.width && a.height)
                        region(i, {
                          widthMm: v,
                          heightMm: Number(((v * a.height) / a.width).toFixed(6)),
                        });
                    }}
                  />
                </label>
                <label>
                  {t("binding.physicalHeight")}
                  <InputNumber
                    aria-label={t("binding.physicalHeight")}
                    min={0.01}
                    value={r.heightMm}
                    disabled={disabled}
                    onChange={(v) => {
                      if (v !== null && a?.height && a.width)
                        region(i, {
                          heightMm: v,
                          widthMm: Number(((v * a.width) / a.height).toFixed(6)),
                        });
                    }}
                  />
                </label>
                <label>
                  {t("binding.dpi")}
                  <InputNumber
                    aria-label={t("binding.dpi")}
                    min={300}
                    max={600}
                    precision={0}
                    value={r.dpi}
                    disabled={disabled}
                    onChange={(v) => {
                      if (v !== null) region(i, { dpi: v });
                    }}
                  />
                </label>
                <Button
                  disabled={disabled}
                  onClick={() =>
                    onChange({ ...value, regions: value.regions.filter((_, x) => x !== i) })
                  }
                >
                  {t("binding.removeRegion")}
                </Button>
              </Space>
            );
          })}
          {available.length > 0 && (
            <Card size="small" title={t("binding.addRegion")}>
              <Space orientation="vertical" style={{ width: "100%" }}>
                <Select
                  aria-label={t("binding.choosePrintDesign")}
                  placeholder={t("binding.choosePrintDesign")}
                  value={newArtworkId}
                  disabled={disabled}
                  style={{ width: "100%" }}
                  options={available.map((a) => ({ value: a.id, label: a.name }))}
                  onChange={(id: number) => chooseArtwork(available.find((a) => a.id === id))}
                />
                {chosen && (
                  <Typography.Text type="secondary">
                    {t("binding.suggestedPrintSize")}
                  </Typography.Text>
                )}
                <Space wrap align="end">
                  <label>
                    {t("binding.physicalWidth")}
                    <InputNumber
                      aria-label={t("binding.physicalWidth")}
                      min={0.01}
                      value={widthMm}
                      disabled={disabled || !chosen}
                      onChange={(v) => {
                        setWidthMm(v);
                        setHeightMm(
                          v !== null && chosen
                            ? Number(((v * chosen.height) / chosen.width).toFixed(6))
                            : null,
                        );
                      }}
                    />
                  </label>
                  <label>
                    {t("binding.physicalHeight")}
                    <InputNumber
                      aria-label={t("binding.physicalHeight")}
                      min={0.01}
                      value={heightMm}
                      disabled={disabled || !chosen}
                      onChange={(v) => {
                        setHeightMm(v);
                        setWidthMm(
                          v !== null && chosen
                            ? Number(((v * chosen.width) / chosen.height).toFixed(6))
                            : null,
                        );
                      }}
                    />
                  </label>
                  <label>
                    {t("binding.dpi")}
                    <InputNumber
                      aria-label={t("binding.dpi")}
                      min={300}
                      max={600}
                      precision={0}
                      value={dpi}
                      disabled={disabled || !chosen}
                      onChange={setDpi}
                    />
                  </label>
                  <Button
                    type="primary"
                    disabled={disabled || !aspectValid || !resolutionValid}
                    onClick={() => {
                      if (!added || !aspectValid || !resolutionValid) return;
                      onChange({ ...value, regions: [...value.regions, added] });
                      setNewArtworkId(undefined);
                      setWidthMm(null);
                      setHeightMm(null);
                    }}
                  >
                    {t("binding.addRegion")}
                  </Button>
                </Space>
                {!!added && !resolutionValid && (
                  <Typography.Text type="warning">
                    {t("binding.printResolutionLimit")}
                  </Typography.Text>
                )}
                {!!added && !aspectValid && (
                  <Typography.Text type="warning">
                    {t("binding.printAspectMismatch")}
                  </Typography.Text>
                )}
              </Space>
            </Card>
          )}
        </>
      )}
      {section === "mapping" && (
        <>
          <Typography.Title level={5}>{t("binding.skuMapping")}</Typography.Title>
          <Alert type="info" title={t("binding.skuHint")} />
          {value.skuRules.map(
            (r, i) =>
              (skuId === undefined || r.skuId === skuId) && (
                <Card
                  key={r.skuId}
                  size="small"
                  title={skus.find((s) => s.id === r.skuId)?.name ?? `#${r.skuId}`}
                  extra={
                    <Button
                      disabled={disabled}
                      onClick={() =>
                        onChange({ ...value, skuRules: value.skuRules.filter((_, x) => x !== i) })
                      }
                    >
                      {t("binding.removeMapping")}
                    </Button>
                  }
                >
                  <Space orientation="vertical" style={{ width: "100%" }}>
                    <Select
                      mode="multiple"
                      aria-label={t("binding.chooseSkuDesign")}
                      disabled={disabled}
                      style={{ width: "100%" }}
                      options={artworks.map((a) => ({ value: a.id, label: a.name }))}
                      value={r.designs.map((d) => d.artworkId)}
                      onChange={(ids: number[]) => {
                        if (ids.length)
                          mapping(i, {
                            designs: ids.map(
                              (artworkId) =>
                                r.designs.find((d) => d.artworkId === artworkId) ?? { artworkId },
                            ),
                          });
                      }}
                    />
                    {r.designs.map((d) => {
                      const a = artworks.find((a) => a.id === d.artworkId);
                      return (
                        <Space key={d.artworkId} wrap>
                          <Typography.Text>{a?.name ?? `#${d.artworkId}`}</Typography.Text>
                          <Select
                            aria-label={`${a?.name ?? d.artworkId}: ${t("binding.anyTemplate")}`}
                            allowClear
                            placeholder={t("binding.anyTemplate")}
                            value={d.templateId}
                            disabled={disabled}
                            options={a?.templates.map((x) => ({ value: x.id, label: x.name }))}
                            style={{ minWidth: 200 }}
                            onChange={(templateId: number | undefined) =>
                              mapping(i, {
                                designs: r.designs.map((x) =>
                                  x.artworkId === d.artworkId
                                    ? {
                                        artworkId: x.artworkId,
                                        ...(templateId === undefined ? {} : { templateId }),
                                      }
                                    : x,
                                ),
                              })
                            }
                          />
                        </Space>
                      );
                    })}
                  </Space>
                </Card>
              ),
          )}
          {(skuId === undefined || skuOptions.some((s) => s.id === skuId)) && (
            <Select
              aria-label={t("binding.addMapping")}
              placeholder={t("binding.chooseSku")}
              value={undefined}
              disabled={disabled || !skuOptions.length || !artworks.length}
              options={skuOptions
                .filter((s) => skuId === undefined || s.id === skuId)
                .map((s) => ({ value: s.id, label: s.name }))}
              onChange={(skuId: number) =>
                onChange({
                  ...value,
                  skuRules: [
                    ...value.skuRules,
                    { skuId, designs: artworks.map((a) => ({ artworkId: a.id })) },
                  ],
                })
              }
            />
          )}
        </>
      )}
      {section === "display" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div>
            <Typography.Paragraph>{t("binding.formDisplay")}:</Typography.Paragraph>
            <Radio.Group
              disabled={disabled}
              value={value.display.formMode}
              onChange={(e) =>
                onChange({ ...value, display: { ...value.display, formMode: e.target.value } })
              }
            >
              <Radio value="inline">{t("binding.inline")}</Radio>
              <Radio value="drawer">{t("binding.drawer")}</Radio>
            </Radio.Group>
          </div>
          {value.display.formMode === "inline" && (
            <div>
              <Typography.Paragraph>{t("binding.previewButton")}:</Typography.Paragraph>
              <Radio.Group
                aria-label={t("binding.previewButton")}
                disabled={disabled || !value.mockups.length}
                value={value.display.previewButton}
                onChange={(e) =>
                  onChange({
                    ...value,
                    display: { ...value.display, previewButton: e.target.value },
                  })
                }
              >
                <Radio value={true}>{t("binding.show")}</Radio>
                <Radio value={false}>{t("binding.hide")}</Radio>
              </Radio.Group>
            </div>
          )}
          <div>
            <Typography.Paragraph>{t("binding.mobilePreview")}:</Typography.Paragraph>
            <Radio.Group
              aria-label={t("binding.mobilePreview")}
              disabled={disabled || !value.mockups.length}
              value={value.display.mobilePreview}
              onChange={(e) =>
                onChange({ ...value, display: { ...value.display, mobilePreview: e.target.value } })
              }
            >
              <Radio value={true}>{t("binding.enable")}</Radio>
              <Radio value={false}>{t("binding.disable")}</Radio>
            </Radio.Group>
          </div>
          <div>
            <Typography.Paragraph>{t("binding.previewQuality")}:</Typography.Paragraph>
            <Space style={{ display: "flex", maxWidth: 480 }}>
              <Slider
                min={0.3}
                max={1}
                step={0.1}
                style={{ width: "min(300px, 45vw)" }}
                aria-label={t("binding.previewQuality")}
                value={value.display.previewQuality}
                disabled={disabled || !value.mockups.length}
                onChange={(previewQuality) =>
                  onChange({ ...value, display: { ...value.display, previewQuality } })
                }
              />
              <Typography.Text type="secondary">{value.display.previewQuality}</Typography.Text>
            </Space>
          </div>
        </div>
      )}
    </Space>
  );
}
