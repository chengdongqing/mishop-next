"use client";
import { Alert, Button, Card, InputNumber, Radio, Select, Space, Switch, Typography } from "antd";
import { useAdminT } from "@/i18n/admin/client";
import type {
  NativeProductPresentation,
  PresentationArtwork,
  PresentationSku,
} from "@/modules/customization/product-presentation-model";
export default function PresentationEditor({
  value,
  onChange,
  artworks,
  skus,
  disabled,
}: {
  value: NativeProductPresentation;
  onChange: (next: NativeProductPresentation) => void;
  artworks: PresentationArtwork[];
  skus: PresentationSku[];
  disabled: boolean;
}) {
  const t = useAdminT();
  const available = artworks.filter((a) => !value.regions.some((r) => r.artworkId === a.id));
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
    <Card title={t("binding.presentation")}>
      <Space direction="vertical" size="middle" style={{ width: "100%" }}>
        <Typography.Title level={5}>{t("binding.region")}</Typography.Title>
        <Alert type="info" message={t("binding.printHint")} />
        {value.regions.map((r, i) => {
          const a = artworks.find((a) => a.id === r.artworkId);
          return (
            <Space key={r.artworkId} wrap align="end">
              <Typography.Text strong>{a?.name ?? `#${r.artworkId}`}</Typography.Text>
              <label>
                {t("binding.physicalWidth")}
                <InputNumber
                  aria-label={t("binding.physicalWidth")}
                  min={0.01}
                  max={1000}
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
                  max={1000}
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
        <Select
          aria-label={t("binding.addRegion")}
          placeholder={t("binding.addRegion")}
          value={undefined}
          disabled={disabled || !available.length}
          options={available.map((a) => ({ value: a.id, label: a.name }))}
          onChange={(id: number) => {
            const a = available.find((a) => a.id === id);
            if (a && a.width > 0 && a.height > 0)
              onChange({
                ...value,
                regions: [
                  ...value.regions,
                  {
                    artworkId: id,
                    widthMm: Number(((a.width * 25.4) / 300).toFixed(6)),
                    heightMm: Number(((a.height * 25.4) / 300).toFixed(6)),
                    dpi: 300,
                  },
                ],
              });
          }}
        />
        <Typography.Title level={5}>{t("binding.skuMapping")}</Typography.Title>
        <Alert type="info" message={t("binding.skuHint")} />
        {value.skuRules.map((r, i) => (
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
            <Space direction="vertical" style={{ width: "100%" }}>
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
        ))}
        <Select
          aria-label={t("binding.addMapping")}
          placeholder={t("binding.chooseSku")}
          value={undefined}
          disabled={disabled || !skuOptions.length || !artworks.length}
          options={skuOptions.map((s) => ({ value: s.id, label: s.name }))}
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
        <Card size="small" title={t("binding.formDisplay")}>
          <Space direction="vertical">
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
            <label>
              <Switch
                aria-label={t("binding.previewButton")}
                checked={value.display.previewButton}
                disabled={disabled || !value.mockups.length}
                onChange={(previewButton) =>
                  onChange({ ...value, display: { ...value.display, previewButton } })
                }
              />{" "}
              {t("binding.previewButton")}
            </label>
            <label>
              <Switch
                aria-label={t("binding.mobilePreview")}
                checked={value.display.mobilePreview}
                disabled={disabled || !value.mockups.length}
                onChange={(mobilePreview) =>
                  onChange({ ...value, display: { ...value.display, mobilePreview } })
                }
              />{" "}
              {t("binding.mobilePreview")}
            </label>
            <label>
              {t("binding.previewQuality")}{" "}
              <InputNumber
                aria-label={t("binding.previewQuality")}
                min={0.3}
                max={1}
                step={0.1}
                value={value.display.previewQuality}
                disabled={disabled || !value.mockups.length}
                onChange={(previewQuality) => {
                  if (previewQuality !== null)
                    onChange({ ...value, display: { ...value.display, previewQuality } });
                }}
              />
            </label>
          </Space>
        </Card>
      </Space>
    </Card>
  );
}
