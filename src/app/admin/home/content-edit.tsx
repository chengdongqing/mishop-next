"use client";
import { FormTextarea, FormInput } from "@/components/ui/form-fields";
import AdminSelect from "@/components/admin/admin-select";
import { useAdminT } from "@/i18n/admin/client";
import { useState, useTransition } from "react";
import Button from "@/components/ui/button";
import Checkbox from "@/components/ui/checkbox";
import AdminModal from "@/components/admin/admin-modal";
import { Button as AntdButton } from "antd";
import { updateContent } from "./actions";
import MediaUpload from "@/components/admin/media-upload";
import ProductThumbnail from "../products/thumbnail";
import type { Result } from "@/lib/result";

type Option = { value: string; label: string };
export type Field = {
  name: string;
  label: string;
  value?: string | number | boolean | string[];
  type?: "text" | "textarea" | "number" | "select" | "check" | "items";
  options?: Option[];
  required?: boolean;
  limit?: number;
  media?: "image" | "video";
};
export default function ContentEdit({
  kind,
  id,
  fields,
  label,
  parentId,
  save = updateContent,
}: {
  kind: string;
  id?: number;
  fields: Field[];
  label?: string;
  parentId?: number;
  save?: (input: unknown) => Promise<Result<void>>;
}) {
  const t = useAdminT();
  const actionLabel = label ?? t("common.edit");
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, Field["value"]>>({});
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const inputClass =
    "mt-1 w-full rounded-lg border border-neutral-300 bg-white p-2.5 text-sm outline-none focus:border-[#ff6700]";
  function openEditor() {
    setValues(
      Object.fromEntries(
        fields.map((field) => [field.name, field.value ?? (field.type === "items" ? [] : "")]),
      ),
    );
    setError("");
    setOpen(true);
  }
  function change(name: string, value: Field["value"]) {
    setValues((previous) => ({ ...previous, [name]: value }));
  }
  function submit() {
    const data: Record<string, unknown> = { kind, id, parentId };
    for (const field of fields) {
      const value = values[field.name];
      if (field.required && (value === undefined || value === "")) {
        setError(t("ops.field.required", { field: field.label }));
        return;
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
      <Button
        outlined
        size="small"
        type="button"
        className="w-auto rounded-md px-3"
        onClick={openEditor}
      >
        {actionLabel}
      </Button>
      <AdminModal
        open={open}
        title={actionLabel}
        width={620}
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
              aria-label={t("common.save")}
              type="primary"
              loading={pending}
              onClick={submit}
            >
              {t("common.save")}
            </AntdButton>
          </div>
        }
      >
        <div className="max-h-[58vh] space-y-4 overflow-y-auto px-1 py-1">
          {fields.map((field) => {
            const value = values[field.name];
            const items = Array.isArray(value) ? value : [];
            return (
              <div key={field.name} className="text-sm">
                {field.type === "check" ? (
                  <Checkbox
                    checked={Boolean(value)}
                    onChange={(checked) => change(field.name, checked)}
                    disabled={pending}
                  >
                    {field.label}
                  </Checkbox>
                ) : (
                  <label className="block text-neutral-700">
                    {field.label}
                    {field.type === "select" ? (
                      <AdminSelect
                        className="mt-1 w-full"
                        label={field.label}
                        value={String(value ?? "")}
                        onChange={(next) => change(field.name, next)}
                        disabled={pending}
                        options={field.options ?? []}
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
                      <AdminSelect
                        className="mt-1 w-full"
                        label={field.label}
                        value=""
                        onChange={(next) => {
                          if (next && !items.includes(next) && items.length < (field.limit ?? 24))
                            change(field.name, [...items, next]);
                        }}
                        disabled={pending || items.length >= (field.limit ?? 24)}
                        placeholder={t("ops.field.related", {
                          n: items.length,
                          max: field.limit ?? 24,
                        })}
                        showSearch
                        optionFilterProp="label"
                        options={field.options?.filter((o) => !items.includes(o.value)) ?? []}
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
                  </label>
                )}
                {field.media && (
                  <div className="mt-2 flex items-center gap-3">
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
                {field.type === "items" && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {items.map((item) => (
                      <button
                        type="button"
                        key={item}
                        disabled={pending}
                        onClick={() =>
                          change(
                            field.name,
                            items.filter((x) => x !== item),
                          )
                        }
                        className="rounded bg-orange-50 px-2 py-1 text-xs text-orange-800 hover:bg-orange-100"
                      >
                        {field.options?.find((option) => option.value === item)?.label ?? item} ×
                      </button>
                    ))}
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
