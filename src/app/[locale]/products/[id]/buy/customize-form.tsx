"use client";
import { localizeShopError } from "@/i18n/shop/errors";
import { useShopT } from "@/i18n/shop/client";

import { useId, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Button, { ButtonLink } from "@/components/ui/button";
import type {
  PodProjection,
  PodPreviewLayer,
  PodField,
} from "@/modules/pod/simple-customization-preview";
import { useCart } from "@/contexts/cart-context";
import { useUserInfo } from "@/contexts/user-info-context";
import { addCustomizedToCart } from "@/services/cart";

function offset(origin: string, length: number) {
  return origin === "center"
    ? -length / 2
    : origin === "right" || origin === "bottom"
      ? -length
      : 0;
}
function PreviewLayer({
  layer,
  selections,
  fields,
}: {
  layer: PodPreviewLayer;
  selections: Record<string, string>;
  fields: PodField[];
}) {
  const t = useShopT();
  const { left, top, width, height, angle, opacity, originX, originY } = layer;
  const x = offset(originX, width),
    y = offset(originY, height);
  const value = layer.fieldKey ? selections[layer.fieldKey] : undefined;
  const option = layer.fieldKey
    ? fields.find((f) => f.key === layer.fieldKey)?.options?.find((o) => o.value === value)
    : undefined;
  const image = option?.imageUrl ?? layer.imageUrl;
  const xText = layer.align === "left" ? x : layer.align === "right" ? x + width : x + width / 2;
  return (
    <g transform={`translate(${left} ${top}) rotate(${angle})`} opacity={opacity}>
      {layer.kind === "text" ? (
        <text
          x={xText}
          y={y + height / 2}
          textAnchor={layer.align === "left" ? "start" : layer.align === "right" ? "end" : "middle"}
          dominantBaseline="central"
          fontFamily={layer.fontFamily}
          fontSize={layer.fontSize}
          fill={layer.fill ?? "#222"}
        >
          {value || layer.text}
        </text>
      ) : layer.kind === "color" ? (
        <rect x={x} y={y} width={width} height={height} fill={layer.fill ?? "transparent"} />
      ) : image ? (
        <image href={image} x={x} y={y} width={width} height={height} preserveAspectRatio="none" />
      ) : (
        <g>
          <rect x={x} y={y} width={width} height={height} fill="#eee" stroke="#bbb" />
          <text
            x={x + width / 2}
            y={y + height / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={Math.max(1, Math.min(width, height) / 9)}
            fill="#555"
          >
            {t("shop.imagePlaceholder")}
          </text>
        </g>
      )}
    </g>
  );
}
export default function CustomizeForm({
  projection,
  productId,
  skuId,
  stock,
  checkout,
  inlinePreviewTarget,
}: {
  projection: PodProjection;
  productId: number;
  skuId: number;
  stock: number;
  checkout: boolean;
  inlinePreviewTarget?: HTMLElement | null;
}) {
  const t = useShopT();
  const [selections, setSelections] = useState<Record<string, string>>(() =>
    Object.fromEntries(projection.fields.map((f) => [f.key, f.defaultValue ?? ""])),
  );
  const [error, setError] = useState("");
  const fieldPrefix = useId();
  const canCheckout = checkout && projection.purchasable;
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const user = useUserInfo();
  const { reloadCart } = useCart();
  const update = (key: string, value: string) => {
    setError("");
    setSelections((previous) => ({ ...previous, [key]: value }));
  };
  const visual = (
    <div className="space-y-4">
      {projection.designs.map((design) => (
        <figure
          key={`${design.artworkId}:${design.templateId}`}
          className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] p-5"
        >
          <svg
            aria-label={t("shop.customDiagram", { name: design.name })}
            role="img"
            className="mx-auto max-h-[520px] w-full bg-white"
            viewBox={`0 0 ${design.width} ${design.height}`}
          >
            {design.layers.map((layer) => (
              <PreviewLayer
                key={layer.id}
                layer={layer}
                selections={selections}
                fields={projection.fields}
              />
            ))}
          </svg>
          <figcaption className="mt-3 text-center text-sm text-[var(--color-text-secondary)]">
            {design.name} · {t("shop.customDiagramNote")}
          </figcaption>
        </figure>
      ))}
      <p className="text-sm text-[var(--color-text-secondary)]">
        {projection.limitations.join("；")}
      </p>
    </div>
  );
  const inline = inlinePreviewTarget !== undefined;
  return (
    <div className={inline ? "min-w-0" : "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-10"}>
      {inline ? inlinePreviewTarget && createPortal(visual, inlinePreviewTarget) : visual}
      <form
        className={
          inline
            ? "space-y-5"
            : "space-y-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6"
        }
        onSubmit={(event) => {
          event.preventDefault();
          if (!canCheckout || !user?.id || stock <= 0 || pending) return;
          setError("");
          startTransition(async () => {
            try {
              const result = await addCustomizedToCart({
                productId,
                skuId,
                revision: projection.designRevision,
                selections,
                quantity: 1,
              });
              if (!result.ok) {
                setError(localizeShopError(t, result.error));
                return;
              }
              // The host cart provider persists across pages. Refresh it without retrying an already committed add.
              await reloadCart().catch(() => undefined);
              router.push("/cart");
            } catch {
              setError(t("shop.customError"));
            }
          });
        }}
      >
        <h2 className="text-xl font-semibold">{projection.title}</h2>
        {projection.fields.map((field, index) => {
          const id = `${fieldPrefix}-${index}`;
          const hint =
            field.kind === "text"
              ? t("shop.maxCharacters", { n: field.maxLength ?? 2000 }) +
                (field.allowEmoji === false ? " · " + t("shop.noEmoji") : "")
              : undefined;
          const emojiPattern = field.allowEmoji === false ? "[^\\p{Extended_Pictographic}]*" : ".*";
          const pattern = field.required ? `(?=.*\\S)${emojiPattern}` : emojiPattern;
          return (
            <div key={field.key} className="space-y-2">
              <label htmlFor={id} className="block font-medium">
                {field.label}
                {field.required && (
                  <span aria-hidden="true" className="text-red-800">
                    {" "}
                    *
                  </span>
                )}
              </label>
              {field.kind === "choice" ? (
                <select
                  id={id}
                  required={field.required}
                  className="w-full rounded border border-[var(--control-border)] bg-[var(--color-bg)] p-3"
                  value={selections[field.key] ?? ""}
                  onChange={(e) => update(field.key, e.target.value)}
                >
                  <option value="" disabled={field.required}>
                    {t("shop.choose")}
                  </option>
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              ) : (
                <>
                  <input
                    id={id}
                    aria-describedby={`${id}-hint`}
                    className="w-full rounded border border-[var(--control-border)] bg-[var(--color-bg)] p-3"
                    type="text"
                    required={field.required}
                    maxLength={field.maxLength ?? 2000}
                    pattern={pattern}
                    title={hint}
                    value={selections[field.key] ?? ""}
                    onChange={(e) => update(field.key, e.target.value)}
                  />
                  <p id={`${id}-hint`} className="text-xs text-[var(--color-text-secondary)]">
                    {hint}
                  </p>
                </>
              )}
            </div>
          );
        })}
        {error && (
          <p role="alert" className="text-red-800">
            {error}
          </p>
        )}
        {!canCheckout ? (
          <p role="status" className="rounded bg-orange-50 p-4 text-[var(--action-text)]">
            {projection.purchasable ? t("shop.previewMode") : t("shop.previewDesign")}
            {t("shop.noCartOrder")}
          </p>
        ) : stock <= 0 ? (
          <Button disabled size="large" className="w-full">
            {t("shop.skuOut")}
          </Button>
        ) : !user?.id ? (
          <ButtonLink
            href={`/auth/signin?callback=${encodeURIComponent(`/products/${productId}/buy?sku=${skuId}`)}`}
            size="large"
            className="w-full"
          >
            {t("shop.signinCustomize")}
          </ButtonLink>
        ) : (
          <Button type="submit" loading={pending} size="large" className="w-full">
            {t("shop.customAddCart")}
          </Button>
        )}
      </form>
    </div>
  );
}
