"use client";
import LocalizedTextInput from "@/components/admin/localized-text-input";
import {
  getLocalizedFieldTranslations,
  setLocalizedFieldTranslations,
  type LocalizedContentTranslations,
} from "@/i18n/localized-content";
import { FormTextarea, FormInput } from "@/components/ui/form-fields";
import AdminSelect from "@/components/admin/admin-select";
import BannerDestination from "./banner-destination";
import ProductItemsPicker from "./product-items-picker";
import { useAdminT } from "@/i18n/admin/client";
import { useState, useTransition, type ReactNode } from "react";
import { AdminCollectionAction } from "@/components/admin/collection-controls";
import { AdminRowAction } from "@/components/admin/row-actions";
import { PencilSquareIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import Checkbox from "@/components/ui/checkbox";
import AdminModal from "@/components/admin/admin-modal";
import { Button as AntdButton, Radio } from "antd";
import { updateContent } from "./actions";
import MediaUpload from "@/components/admin/media-upload";
import ProductThumbnail from "../products/thumbnail";
import type { Result } from "@/lib/result";

type Option = { value: string; label: string; parentId?: number; pictureUrl?: string | null };
export type Field = {
  name: string;
  label: string;
  value?: string | number | boolean | string[];
  translations?: LocalizedContentTranslations | null;
  type?: "text" | "textarea" | "number" | "select" | "check" | "items" | "destination" | "radio";
  options?: Option[];
  required?: boolean;
  limit?: number;
  visual?: boolean;
  media?: "image" | "video";
  hidden?: boolean;
  visibleWhen?: { field: string; value: string };
};
function localizedLimit(kind: string, field: string): number | undefined {
  if (field === "name")
    return kind === "category"
      ? 32
      : ["label", "nav", "hero", "brick", "tab"].includes(kind)
        ? 100
        : undefined;
  if (field === "title") return kind === "video" ? 255 : kind === "quickLink" ? 60 : undefined;
  return field === "description" && kind === "video" ? 2000 : undefined;
}
export default function ContentEdit({
  kind,
  id,
  fields,
  label,
  parentId,
  trigger,
  confirmText,
  save = updateContent,
}: {
  kind: string;
  id?: number;
  fields: Field[];
  label?: string;
  parentId?: number;
  trigger?: (open: () => void) => ReactNode;
  confirmText?: string;
  save?: (input: unknown) => Promise<Result<void>>;
}) {
  const t = useAdminT();
  const actionLabel = label ?? t("common.edit");
  const horizontal = kind === "banner" || kind === "quickLink" || kind === "nav";
  const rowClass = horizontal
    ? "grid min-w-0 gap-1 sm:grid-cols-[108px_minmax(0,1fr)] sm:items-start sm:gap-3"
    : "block";
  const labelClass = horizontal ? "block text-neutral-700 sm:pt-2" : "text-neutral-700";
  const inset = horizontal ? " sm:ms-[120px]" : "";
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, Field["value"]>>({});
  const [error, setError] = useState("");
  const [translations, setTranslations] = useState<LocalizedContentTranslations>({});
  const [expectedTranslations, setExpectedTranslations] = useState<LocalizedContentTranslations>(
    {},
  );
  const [expectedLocalizedBase, setExpectedLocalizedBase] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const inputClass =
    "mt-1 w-full rounded-lg border border-neutral-300 bg-white p-2.5 text-sm outline-none focus:border-[#ff6700]";
  function openEditor() {
    setValues(
      Object.fromEntries(
        fields.map((field) => [field.name, field.value ?? (field.type === "items" ? [] : "")]),
      ),
    );
    let originals: LocalizedContentTranslations = {};
    for (const field of fields)
      if (localizedLimit(kind, field.name) !== undefined)
        originals = setLocalizedFieldTranslations(
          originals,
          field.name,
          getLocalizedFieldTranslations(field.translations, field.name),
        );
    setExpectedLocalizedBase(
      Object.fromEntries(
        fields
          .filter((f) => localizedLimit(kind, f.name) !== undefined)
          .map((f) => [f.name, String(f.value ?? "")]),
      ),
    );
    setTranslations(originals);
    setExpectedTranslations(originals);
    setError("");
    setOpen(true);
  }
  function change(name: string, value: Field["value"]) {
    setValues((previous) => ({ ...previous, [name]: value }));
  }
  function isVisible(field: Field) {
    return (
      !field.hidden &&
      (!field.visibleWhen || values[field.visibleWhen.field] === field.visibleWhen.value)
    );
  }
  function submit() {
    const data: Record<string, unknown> = { kind, id, parentId };
    if (fields.some((field) => localizedLimit(kind, field.name) !== undefined)) {
      data.translations = translations;
      if (id !== undefined) {
        data.expectedTranslations = expectedTranslations;
        data.expectedLocalizedBase = expectedLocalizedBase;
      }
    }
    for (const field of fields) {
      const value = values[field.name];
      if (
        isVisible(field) &&
        field.required &&
        (value === undefined || value === "" || (Array.isArray(value) && value.length === 0))
      ) {
        setError(t("ops.field.required", { field: field.label }));
        return;
      }
      if (kind === "nav" && field.name === "href" && values.navMode === "products") {
        data.href = "";
        continue;
      }
      if (kind === "nav" && field.name === "items" && values.navMode === "link") {
        data.items = [];
        continue;
      }
      data[field.name] =
        field.type === "number"
          ? Number(value)
          : field.type === "check"
            ? Boolean(value)
            : field.name === "parentId" || field.name === "categoryId"
              ? Number(value)
              : field.name === "associatedId"
                ? value
                  ? Number(value)
                  : null
                : field.type === "items"
                  ? (value as string[]).map((item) =>
                      kind === "hero"
                        ? { type: item.split(":")[0], id: Number(item.split(":")[1]) }
                        : Number(item),
                    )
                  : value;
    }
    setError("");
    startTransition(async () => {
      try {
        const result = await save(data);
        if (result.ok) setOpen(false);
        else setError(result.error);
      } catch {
        setError(t("ops.save.unconfirmed"));
      }
    });
  }
  return (
    <>
      {trigger ? (
        trigger(openEditor)
      ) : id === undefined && parentId === undefined ? (
        <AdminCollectionAction kind="create" onClick={openEditor} />
      ) : kind === "video" ||
        kind === "banner" ||
        kind === "category" ||
        kind === "label" ||
        kind === "nav" ||
        kind === "hero" ||
        kind === "brick" ||
        kind === "quickLink" ||
        kind === "tab" ? (
        <AdminRowAction
          label={actionLabel}
          icon={<PencilSquareIcon className="size-[18px]" aria-hidden />}
          onClick={openEditor}
        />
      ) : (
        <Button
          outlined
          size="small"
          type="button"
          className="w-auto rounded-md px-3"
          onClick={openEditor}
        >
          {actionLabel}
        </Button>
      )}
      <AdminModal
        open={open}
        title={actionLabel}
        width={horizontal ? 560 : 620}
        confirmLoading={pending}
        closable={!pending}
        maskClosable={!pending}
        onCancel={() => setOpen(false)}
        footer={
          <div className="flex justify-end gap-3">
            <AntdButton
              aria-label={t("common.cancel")}
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              {t("common.cancel")}
            </AntdButton>
            <AntdButton
              aria-label={confirmText ?? t("common.save")}
              type="primary"
              loading={pending}
              onClick={submit}
            >
              {confirmText ?? t("common.save")}
            </AntdButton>
          </div>
        }
      >
        <div className="max-h-[58vh] space-y-4 overflow-y-auto px-1 py-1">
          {fields.filter(isVisible).map((field) => {
            const value = values[field.name];
            const items = Array.isArray(value) ? value : [];
            // A compound destination contains multiple focusable controls. An
            // implicit label would redirect clicks to the first control.
            const limit = localizedLimit(kind, field.name);
            const FieldRow =
              field.type === "destination" || field.type === "items" || limit !== undefined
                ? "div"
                : "label";
            return (
              <div key={field.name} className="text-sm">
                {field.type === "check" ? (
                  <div className={inset}>
                    <Checkbox
                      checked={Boolean(value)}
                      onChange={(checked) => change(field.name, checked)}
                      disabled={pending}
                    >
                      {field.label}
                    </Checkbox>
                  </div>
                ) : field.type === "radio" ? (
                  <div className={rowClass}>
                    <span className={labelClass}>{field.label}</span>
                    <div className={horizontal ? "min-w-0 pt-2" : "mt-2"}>
                      <Radio.Group
                        className="flex flex-wrap gap-4"
                        aria-label={field.label}
                        value={String(value ?? "")}
                        options={field.options ?? []}
                        disabled={pending}
                        onChange={(event) => change(field.name, event.target.value)}
                      />
                    </div>
                  </div>
                ) : (
                  <FieldRow className={rowClass}>
                    <span className={labelClass}>{field.label}</span>
                    <div className="min-w-0">
                      {limit !== undefined ? (
                        <LocalizedTextInput
                          className="mt-1"
                          label={field.label}
                          value={String(value ?? "")}
                          translations={getLocalizedFieldTranslations(translations, field.name)}
                          onChange={(base, next) => {
                            change(field.name, base);
                            setTranslations((previous) =>
                              setLocalizedFieldTranslations(previous, field.name, next),
                            );
                          }}
                          required={field.required}
                          maxLength={limit}
                          multiline={field.type === "textarea"}
                          disabled={pending}
                        />
                      ) : field.type === "select" ? (
                        <AdminSelect
                          className="mt-1 w-full"
                          label={field.label}
                          value={String(value ?? "")}
                          onChange={(next) => change(field.name, next)}
                          disabled={pending}
                          options={field.options ?? []}
                        />
                      ) : field.type === "destination" ? (
                        <BannerDestination
                          value={String(value ?? "")}
                          options={field.options ?? []}
                          onChange={(next) => change(field.name, next)}
                          disabled={pending}
                          inputClass={inputClass.replace("mt-1 ", "")}
                        />
                      ) : field.type === "textarea" ? (
                        <FormTextarea
                          value={String(value ?? "")}
                          rows={3}
                          onChange={(e) => change(field.name, e.target.value)}
                          className={inputClass}
                          disabled={pending}
                        />
                      ) : field.type === "items" ? (
                        <ProductItemsPicker
                          options={field.options ?? []}
                          items={items}
                          typed={kind === "hero"}
                          visual={field.visual}
                          limit={field.limit ?? 24}
                          disabled={pending}
                          label={field.label}
                          onChange={(next) => change(field.name, next)}
                        />
                      ) : (
                        <FormInput
                          type={field.type === "number" ? "number" : "text"}
                          value={String(value ?? "")}
                          onChange={(e) => change(field.name, e.target.value)}
                          className={inputClass}
                          disabled={pending}
                        />
                      )}
                    </div>
                  </FieldRow>
                )}
                {field.media && (
                  <div className={"mt-2 flex flex-wrap items-center gap-3" + inset}>
                    {field.media === "image" && typeof value === "string" && value && (
                      <ProductThumbnail key={value} src={value} />
                    )}
                    {field.media === "video" &&
                      typeof value === "string" &&
                      value &&
                      /^(https:\/\/|\/[^/])/.test(value) && (
                        <video
                          key={value}
                          controls
                          preload="metadata"
                          src={value}
                          className="max-h-32 max-w-52 rounded bg-neutral-900"
                        />
                      )}
                    <MediaUpload
                      kind={field.media}
                      scope={kind === "category" || kind === "label" ? "product" : "content"}
                      disabled={pending}
                      onUploaded={(url) => change(field.name, url)}
                    />
                  </div>
                )}
              </div>
            );
          })}
          {error && (
            <p role="alert" className="text-red-600 text-sm">
              {error}
            </p>
          )}
        </div>
      </AdminModal>
    </>
  );
}
