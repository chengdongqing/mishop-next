"use client";

import AdminSkeleton from "@/components/admin/admin-skeleton";
import { useAdminT } from "@/i18n/admin/client";
import { ImageTooltip } from "../ImageTooltip/ImageTooltip";
import { ResourceCategoryForm } from "./CategoryForm";
import { ResourceDisplayType } from "@pod/enums/resource";
import type { SimpleResourceCategory } from "@pod/types/resource";
import { categoryCreate, categoryGet, categoryUpdate } from "@pod/services/resource-adapter";
import { SaveOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { App, Button, Form, Input, Radio, Space, Switch, Typography } from "antd";
import { useState } from "react";

type HoverMode = "boolean" | "style";
const presentation = {
  "color-categories": { preview: "color", hoverMode: "boolean" },
  "font-categories": { preview: "font", hoverMode: "boolean" },
  "material-categories": { preview: "font", hoverMode: "boolean" },
  "multicolor-categories": { preview: "color", hoverMode: "boolean" },
  "additional-options": { preview: "additional", hoverMode: "boolean" },
  "additional-products": { preview: "additional", hoverMode: "style" },
  "map-styles": { preview: "additional", hoverMode: "style" },
} satisfies Record<string, { preview: "color" | "font" | "additional"; hoverMode: HoverMode }>;

type CategoryDetailsProps = {
  kind: keyof typeof presentation;
  id: number | null;
  onChange(id: number): void;
};

function settings(value: unknown, mode: HoverMode): SimpleResourceCategory["json"] {
  const raw = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const hover = "switch" in raw ? raw.switch : undefined;
  const on = hover === true || hover === "true" || hover === "1" || hover === 1;
  const show = "showThumbnails" in raw ? raw.showThumbnails : undefined;
  const placeholder = "placeholder" in raw ? raw.placeholder : undefined;
  return {
    switch: mode === "style" ? (hover === "2" || hover === 2 ? "2" : on ? "1" : "0") : on,
    showThumbnails: show === "0" || show === 0 || show === false || show === "false" ? "0" : "1",
    placeholder: typeof placeholder === "string" ? placeholder : "",
  };
}

const previews = {
  color: "/pod-assets/colors/color",
  font: "/pod-assets/fonts/font",
  additional: "/pod-assets/additional-options/additional",
};

export function ResourceCategoryDetails({ kind, id, onChange }: CategoryDetailsProps) {
  const { preview, hoverMode } = presentation[kind];
  const thumbnailNote = kind === "additional-options";
  const t = useAdminT();
  const [form] = Form.useForm<Partial<SimpleResourceCategory>>();
  const type = Form.useWatch("type", form) ?? ResourceDisplayType.THUMBNAIL;
  const [submitting, setSubmitting] = useState(false);
  const { notification } = App.useApp();
  const { loading } = useRequest(
    async () => (id ? (await categoryGet<SimpleResourceCategory>(kind, id)).data : null),
    {
      refreshDeps: [kind, id],
      onSuccess(data) {
        form.resetFields();
        if (data) form.setFieldsValue({ ...data, json: settings(data.json, hoverMode) });
      },
    },
  );

  async function handleSubmit(values: Partial<SimpleResourceCategory>) {
    setSubmitting(true);
    try {
      const normalized = settings(form.getFieldValue("json"), hoverMode);
      const payload = { ...values, json: { ...normalized, switch: String(normalized.switch) } };
      const { data } = await (id
        ? categoryUpdate<SimpleResourceCategory>(kind, { ...payload, id })
        : categoryCreate<SimpleResourceCategory>(kind, payload));
      if (data) {
        onChange(data.id);
        notification.success({
          title: id ? t("nativeLibrary.saved") : t("nativeLibrary.created"),
        });
      }
    } catch {
      // The RPC adapter reports action failures through the notification bridge.
    } finally {
      setSubmitting(false);
    }
  }

  const image = previews[preview];
  return (
    <div className="min-w-0">
      <Typography.Title level={5}>{t("nativeLibrary.baseInfo")}</Typography.Title>
      {id && loading ? <AdminSkeleton variant="layer" /> : null}
      <div hidden={!!id && loading} inert={!!id && loading} aria-busy={loading}>
        <ResourceCategoryForm
          form={form}
          size="large"
          layout="vertical"
          onFinish={handleSubmit}
          initialValues={{
            type: ResourceDisplayType.THUMBNAIL,
            json: {
              switch: hoverMode === "style" ? "1" : true,
              showThumbnails: "1",
              placeholder: "",
            },
          }}
        >
          <Form.Item label={t("common.name")} name="name" rules={[{ required: true }]}>
            <Input aria-label={t("nativeLibrary.categoryName")} autoComplete="off" />
          </Form.Item>
          <Form.Item
            label={t("nativeLibrary.displayStyle")}
            name="type"
            extra={
              thumbnailNote && type === ResourceDisplayType.THUMBNAIL
                ? t("nativeLibrary.clipartColorNote")
                : undefined
            }
          >
            <Radio.Group>
              <Space orientation="vertical">
                <Radio value={ResourceDisplayType.THUMBNAIL}>
                  {t("nativeLibrary.thumbnail")}{" "}
                  <ImageTooltip src={image + "-thumbnail.png"} placement="top" />
                </Radio>
                <Radio value={ResourceDisplayType.DROPDOWN}>
                  {t("nativeLibrary.dropdown")}{" "}
                  <ImageTooltip src={image + "-dropdown.png"} placement="top" />
                </Radio>
                <Radio value={ResourceDisplayType.BUTTON}>
                  {t("nativeLibrary.radio")}{" "}
                  <ImageTooltip src={image + "-radio.png"} placement="top" />
                </Radio>
              </Space>
            </Radio.Group>
          </Form.Item>
          {type === ResourceDisplayType.THUMBNAIL &&
            (hoverMode === "style" ? (
              <Form.Item label={t("nativeLibrary.hoverStyle")} name={["json", "switch"]}>
                <Radio.Group>
                  <Space orientation="vertical">
                    <Radio value="1">{t("nativeLibrary.showName")}</Radio>
                    <Radio value="2">{t("nativeLibrary.showOriginal")}</Radio>
                    <Radio value="0">{t("nativeLibrary.hide")}</Radio>
                  </Space>
                </Radio.Group>
              </Form.Item>
            ) : (
              <Form.Item>
                <Space>
                  <Form.Item name={["json", "switch"]} valuePropName="checked" noStyle>
                    <Switch />
                  </Form.Item>
                  {t("nativeLibrary.hoverShowName")}
                </Space>
              </Form.Item>
            ))}
          {type === ResourceDisplayType.DROPDOWN && (
            <>
              <Form.Item label={t("nativeLibrary.dropdownHint")} name={["json", "placeholder"]}>
                <Input autoComplete="off" />
              </Form.Item>
              <Form.Item label={t("nativeLibrary.dropdownThumb")} name={["json", "showThumbnails"]}>
                <Radio.Group>
                  <Space orientation="vertical">
                    <Radio value="1">{t("nativeLibrary.show")}</Radio>
                    <Radio value="0">{t("nativeLibrary.hide")}</Radio>
                  </Space>
                </Radio.Group>
              </Form.Item>
            </>
          )}
          <Button type="primary" icon={<SaveOutlined />} htmlType="submit" loading={submitting}>
            {id ? t("common.save") : t("nativeLibrary.create")}
          </Button>
        </ResourceCategoryForm>
      </div>
    </div>
  );
}
