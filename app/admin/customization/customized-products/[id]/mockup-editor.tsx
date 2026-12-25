"use client";
import { useLayoutEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Input,
  InputNumber,
  Select,
  Space,
  Typography,
  Upload,
} from "antd";
import { useAdminT } from "@/i18n/admin/client";
import { uploadFile } from "@pod/services/common";
import {
  nativeMockupPlacement,
  type NativeMockupComposition,
  type NativeMockupGeometry,
} from "@/modules/customization/native-mockup";
import {
  identityMockupPerspective,
  mockupPerspectiveCss,
} from "@/modules/customization/native-mockup-perspective";
import type {
  PresentationArtwork,
  PresentationSku,
} from "@/modules/customization/product-presentation-model";
const nextId = (items: readonly { id: number }[]) => Math.max(0, ...items.map((x) => x.id)) + 1;
export default function MockupEditor({
  value,
  onChange,
  artworks,
  skus,
  disabled,
}: {
  value: NativeMockupComposition[];
  onChange: (value: NativeMockupComposition[]) => void;
  artworks: PresentationArtwork[];
  skus: PresentationSku[];
  disabled: boolean;
}) {
  const t = useAdminT();
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const dragging = useRef<null | {
    mockupId: number;
    layerId: number;
    startX: number;
    startY: number;
    left: number;
    top: number;
    inverse: DOMMatrix;
  }>(null);
  const current = useRef(value);
  useLayoutEffect(() => {
    current.current = value;
  }, [value]);
  function change(id: number, patch: Partial<NativeMockupComposition>) {
    const next = current.current.map((c) => (c.id === id ? { ...c, ...patch } : c));
    current.current = next;
    onChange(next);
  }
  function layer(id: number, layerId: number, patch: Partial<NativeMockupGeometry>) {
    const c = current.current.find((x) => x.id === id);
    if (c) change(id, { layers: c.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)) });
  }
  async function upload(file: File, targetMockupId?: number) {
    if (pending || disabled) return;
    setPending(true);
    setError("");
    try {
      if (
        !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
        file.size > 8 * 1024 * 1024
      )
        throw Error("PNG/JPEG/WebP ≤8MB");
      const image = await createImageBitmap(file);
      const width = image.width,
        height = image.height;
      image.close();
      if (width > 12000 || height > 12000 || width * height > 40_000_000)
        throw Error("Image dimensions exceed limit");
      const { data } = await uploadFile(file);
      if (!data?.url) throw Error("Image upload failed");
      if (targetMockupId !== undefined) {
        const c = current.current.find((x) => x.id === targetMockupId);
        if (!c) return;
        const layerWidth = Math.min(c.width / 2, width),
          layerHeight = (layerWidth * height) / width;
        change(c.id, {
          layers: [
            ...c.layers,
            {
              type: "image",
              id: nextId(c.layers),
              imageUrl: data.url,
              imageWidth: width,
              imageHeight: height,
              left: 0,
              top: 0,
              width: layerWidth,
              height: layerHeight,
              angle: 0,
              opacity: 1,
              originX: "left",
              originY: "top",
            },
          ],
        });
        return;
      }
      onChange([
        ...current.current,
        {
          id: nextId(current.current),
          name: file.name.slice(0, 120),
          imageUrl: data.url,
          width,
          height,
          skuIds: [],
          layers: [],
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setPending(false);
    }
  }
  function addLayer(c: NativeMockupComposition, artworkId: number) {
    const a = artworks.find((a) => a.id === artworkId);
    if (!a) return;
    const width = c.width / 2,
      height = Math.min(c.height / 2, (width * a.height) / a.width);
    change(c.id, {
      layers: [
        ...c.layers,
        {
          id: nextId(c.layers),
          artworkId,
          left: c.width / 4,
          top: c.height / 4,
          width,
          height,
          angle: 0,
          opacity: 1,
          originX: "left",
          originY: "top",
        },
      ],
    });
  }
  return (
    <Card title={t("binding.mockups")}>
      <Space direction="vertical" style={{ width: "100%" }} size="middle">
        <Alert type="info" message={t("binding.mockupHint")} />
        {error && <Alert type="error" message={error} />}
        <Upload
          disabled={disabled || pending || value.length >= 30}
          accept="image/png,image/jpeg,image/webp"
          showUploadList={false}
          beforeUpload={(file) => {
            void upload(file);
            return false;
          }}
        >
          <Button loading={pending} disabled={disabled}>
            {t("binding.mockupUpload")}
          </Button>
        </Upload>
        {value.map((c) => (
          <Card
            size="small"
            key={c.id}
            title={c.name}
            extra={
              <Button
                disabled={disabled}
                onClick={() => onChange(current.current.filter((x) => x.id !== c.id))}
              >
                {t("binding.removeMockup")}
              </Button>
            }
          >
            <Space direction="vertical" style={{ width: "100%" }}>
              <label>
                {t("binding.mockupName")}
                <Input
                  aria-label={t("binding.mockupName")}
                  value={c.name}
                  disabled={disabled}
                  maxLength={120}
                  onChange={(e) => change(c.id, { name: e.target.value })}
                />
              </label>
              <Typography.Text>
                {t("binding.mockupImageSize")}: {c.width} × {c.height}
              </Typography.Text>
              <Select
                mode="multiple"
                aria-label={t("binding.mockupSKU")}
                placeholder={t("binding.mockupSKU")}
                disabled={disabled}
                value={c.skuIds}
                options={skus.map((s) => ({ value: s.id, label: s.name }))}
                onChange={(ids) => change(c.id, { skuIds: ids })}
              />
              <svg
                viewBox={`0 0 ${c.width} ${c.height}`}
                width="100%"
                style={{
                  maxWidth: 520,
                  maxHeight: 520,
                  border: "1px solid var(--admin-border,#ddd)",
                  touchAction: "none",
                }}
                role="img"
                aria-label={c.name}
                onPointerMove={(e) => {
                  const d = dragging.current;
                  if (d && d.mockupId === c.id) {
                    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(d.inverse);
                    layer(c.id, d.layerId, {
                      left: d.left + point.x - d.startX,
                      top: d.top + point.y - d.startY,
                    });
                  }
                }}
                onPointerUp={() => {
                  dragging.current = null;
                }}
                onPointerCancel={() => {
                  dragging.current = null;
                }}
              >
                <defs>
                  {c.layers
                    .filter((l) => l.mask)
                    .map((l) => (
                      <clipPath key={l.id} id={`admin-mockup-${c.id}-${l.id}`}>
                        <rect
                          x={l.mask!.left}
                          y={l.mask!.top}
                          width={l.mask!.width}
                          height={l.mask!.height}
                        />
                      </clipPath>
                    ))}
                </defs>
                <image href={c.imageUrl} width={c.width} height={c.height} />
                {c.layers.map((l) => {
                  const a =
                    l.type === "image" ? undefined : artworks.find((a) => a.id === l.artworkId);
                  const imageUrl = l.type === "image" ? l.imageUrl : a?.previewUrl;
                  let perspectiveTransform: string | undefined;
                  try {
                    if (l.perspective)
                      perspectiveTransform = mockupPerspectiveCss(l.width, l.height, l.perspective);
                  } catch {}
                  return (
                    <g
                      key={l.id}
                      transform={nativeMockupPlacement(l).transform}
                      opacity={l.opacity}
                      clipPath={
                        l.mask && !l.perspective ? `url(#admin-mockup-${c.id}-${l.id})` : undefined
                      }
                      style={{ cursor: disabled ? "default" : "move" }}
                      onPointerDown={(e) => {
                        if (disabled) return;
                        const svg = e.currentTarget.ownerSVGElement;
                        if (!svg) return;
                        const matrix = svg.getScreenCTM();
                        if (!matrix) return;
                        const inverse = matrix.inverse();
                        const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(inverse);
                        svg.setPointerCapture(e.pointerId);
                        dragging.current = {
                          mockupId: c.id,
                          layerId: l.id,
                          startX: point.x,
                          startY: point.y,
                          left: l.left,
                          top: l.top,
                          inverse,
                        };
                      }}
                    >
                      <rect
                        width={l.width}
                        height={l.height}
                        fill={l.perspective ? "transparent" : "#ff7a0033"}
                        stroke="#9b4100"
                        strokeWidth={Math.max(c.width, c.height) / 350}
                      />
                      {l.perspective ? (
                        perspectiveTransform ? (
                          <foreignObject
                            width={l.width}
                            height={l.height}
                            style={{ overflow: "visible" }}
                          >
                            <div
                              style={{
                                width: l.width,
                                height: l.height,
                                transformOrigin: "0 0",
                                transform: perspectiveTransform,
                                pointerEvents: "none",
                              }}
                            >
                              <svg
                                viewBox={`0 0 ${l.width} ${l.height}`}
                                width={l.width}
                                height={l.height}
                              >
                                <g
                                  clipPath={
                                    l.mask ? `url(#admin-mockup-${c.id}-${l.id})` : undefined
                                  }
                                >
                                  {imageUrl ? (
                                    <image href={imageUrl} width={l.width} height={l.height} />
                                  ) : (
                                    <rect width={l.width} height={l.height} fill="#ff7a0033" />
                                  )}
                                </g>
                              </svg>
                            </div>
                          </foreignObject>
                        ) : (
                          <text x={0} y={20} fill="#aa0000">
                            Invalid perspective
                          </text>
                        )
                      ) : (
                        imageUrl && <image href={imageUrl} width={l.width} height={l.height} />
                      )}
                      <title>
                        {l.type === "image" ? t("binding.overlayLayer") : (a?.name ?? l.artworkId)}
                      </title>
                    </g>
                  );
                })}
              </svg>
              <Select
                aria-label={t("binding.mockupAddLayer")}
                placeholder={t("binding.mockupAddLayer")}
                value={undefined}
                disabled={disabled || c.layers.length >= 100}
                options={artworks.map((a) => ({ value: a.id, label: a.name }))}
                onChange={(id: number) => addLayer(c, id)}
              />
              <Upload
                disabled={disabled || pending || c.layers.length >= 100}
                accept="image/png,image/jpeg,image/webp"
                showUploadList={false}
                beforeUpload={(file) => {
                  void upload(file, c.id);
                  return false;
                }}
              >
                <Button loading={pending} disabled={disabled}>
                  {t("binding.overlayUpload")}
                </Button>
              </Upload>
              {c.layers.map((l) => (
                <Card
                  key={l.id}
                  size="small"
                  title={
                    l.type === "image"
                      ? t("binding.overlayLayer")
                      : `${t("binding.mockupLayer")}: ${artworks.find((a) => a.id === l.artworkId)?.name ?? l.artworkId}`
                  }
                  extra={
                    <Space>
                      <Button
                        disabled={disabled || c.layers[0].id === l.id}
                        onClick={() => {
                          const i = c.layers.findIndex((x) => x.id === l.id),
                            layers = [...c.layers];
                          [layers[i], layers[i - 1]] = [layers[i - 1], layers[i]];
                          change(c.id, { layers });
                        }}
                      >
                        ↑
                      </Button>
                      <Button
                        disabled={disabled || c.layers.at(-1)?.id === l.id}
                        onClick={() => {
                          const i = c.layers.findIndex((x) => x.id === l.id),
                            layers = [...c.layers];
                          [layers[i], layers[i + 1]] = [layers[i + 1], layers[i]];
                          change(c.id, { layers });
                        }}
                      >
                        ↓
                      </Button>
                      <Button
                        disabled={disabled}
                        onClick={() =>
                          change(c.id, { layers: c.layers.filter((x) => x.id !== l.id) })
                        }
                      >
                        {t("binding.removeLayer")}
                      </Button>
                    </Space>
                  }
                >
                  <Space wrap>
                    <Select
                      aria-label={t("binding.horizontalOrigin")}
                      value={l.originX}
                      disabled={disabled}
                      options={[
                        { value: "left", label: t("binding.left") },
                        { value: "center", label: t("binding.center") },
                        { value: "right", label: t("binding.right") },
                      ]}
                      onChange={(originX) => layer(c.id, l.id, { originX })}
                    />
                    <Select
                      aria-label={t("binding.verticalOrigin")}
                      value={l.originY}
                      disabled={disabled}
                      options={[
                        { value: "top", label: t("binding.top") },
                        { value: "center", label: t("binding.center") },
                        { value: "bottom", label: t("binding.bottom") },
                      ]}
                      onChange={(originY) => layer(c.id, l.id, { originY })}
                    />
                    <Checkbox
                      checked={!!l.mask}
                      disabled={disabled}
                      onChange={(e) =>
                        layer(c.id, l.id, {
                          mask: e.target.checked
                            ? { left: 0, top: 0, width: l.width, height: l.height }
                            : undefined,
                        })
                      }
                    >
                      {t("binding.mask")}
                    </Checkbox>
                    {l.mask &&
                      (["left", "top", "width", "height"] as const).map((key) => (
                        <label key={`mask-${key}`}>
                          {t("binding.mask")} {t(`binding.${key}`)}{" "}
                          <InputNumber
                            aria-label={`${t("binding.mask")} ${t(`binding.${key}`)}`}
                            value={l.mask![key]}
                            disabled={disabled}
                            min={key === "width" || key === "height" ? 0.01 : undefined}
                            onChange={(v) => {
                              if (v !== null) layer(c.id, l.id, { mask: { ...l.mask!, [key]: v } });
                            }}
                          />
                        </label>
                      ))}
                    <Checkbox
                      checked={!!l.perspective}
                      disabled={disabled}
                      onChange={(e) =>
                        layer(c.id, l.id, {
                          perspective: e.target.checked
                            ? identityMockupPerspective(l.width, l.height)
                            : undefined,
                        })
                      }
                    >
                      {t("binding.perspective")}
                    </Checkbox>
                    {l.perspective &&
                      (["tl", "tr", "bl", "br"] as const).map((corner) => (
                        <Space key={corner}>
                          <Typography.Text>
                            {t(
                              `binding.corner${corner.toUpperCase()}` as
                                | "binding.cornerTL"
                                | "binding.cornerTR"
                                | "binding.cornerBL"
                                | "binding.cornerBR",
                            )}
                          </Typography.Text>
                          {(["x", "y"] as const).map((axis) => (
                            <InputNumber
                              key={axis}
                              aria-label={`${corner} ${t(axis === "x" ? "binding.coordinateX" : "binding.coordinateY")}`}
                              disabled={disabled}
                              value={l.perspective![corner][axis]}
                              onChange={(v) => {
                                if (v !== null)
                                  layer(c.id, l.id, {
                                    perspective: {
                                      ...l.perspective!,
                                      [corner]: { ...l.perspective![corner], [axis]: v },
                                    },
                                  });
                              }}
                            />
                          ))}
                        </Space>
                      ))}
                    {(["left", "top", "width", "height", "angle", "opacity"] as const).map(
                      (key) => (
                        <label key={key}>
                          {t(`binding.${key}`)}{" "}
                          <InputNumber
                            aria-label={t(`binding.${key}`)}
                            disabled={disabled}
                            value={l[key]}
                            min={
                              key === "opacity"
                                ? 0
                                : key === "width" || key === "height"
                                  ? 0.01
                                  : key === "angle"
                                    ? -360
                                    : undefined
                            }
                            max={key === "opacity" ? 1 : key === "angle" ? 360 : undefined}
                            step={key === "opacity" ? 0.05 : 1}
                            onChange={(v) => {
                              if (v !== null) layer(c.id, l.id, { [key]: v });
                            }}
                          />
                        </label>
                      ),
                    )}
                  </Space>
                </Card>
              ))}
            </Space>
          </Card>
        ))}
      </Space>
    </Card>
  );
}
