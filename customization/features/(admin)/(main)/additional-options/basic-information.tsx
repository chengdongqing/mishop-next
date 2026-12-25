import AdminSkeleton from "@/components/admin/admin-skeleton";
import { useAdminT } from "@/i18n/admin/client";
const AdditionalDropdownPng = "/pod-assets/additional-options/additional-dropdown.png";
const AdditionalRadioPng = "/pod-assets/additional-options/additional-radio.png";
const AdditionalThumbnailPng = "/pod-assets/additional-options/additional-thumbnail.png";
import { ImageTooltip } from "@pod/components";
import { ResourceDisplayType } from "@pod/enums/resource";
import {
  createAdditionalCategory,
  fetchAdditionalCategory,
  modifyAdditionalCategory,
} from "@pod/services/additionalOption";
import { SimpleResourceCategory } from "@pod/types/resource";
import { SaveOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { App, Button, Form, Input, Radio, Space, Switch, Typography } from "antd";
import { useState } from "react";

export default function BasicInformation({
  id,
  onChange,
}: {
  id: number | null;
  onChange(id: number): void;
}) {
  const t = useAdminT();
  const [form] = Form.useForm();
  const [type, setType] = useState<ResourceDisplayType>(ResourceDisplayType.THUMBNAIL);

  const { loading } = useRequest(
    async () => {
      if (id) {
        // 加载类别数据
        const res = (await fetchAdditionalCategory(id)).data;
        if (res) {
          if (!res.json || Array.isArray(res.json)) {
            res.json = { showThumbnails: "1", placeholder: "", switch: false };
          }

          if (res.json.switch) {
            res.json.switch = res.json.switch === "true" || res.json.switch === "1";
          }
          if (!res.json.showThumbnails) {
            res.json.showThumbnails = "1";
          }
          if (!res.json.placeholder) {
            res.json.placeholder = "";
          }

          form.setFieldsValue(res);
          setType(res.type);
        }
      } else {
        // 重置表单
        form.resetFields();
        setType(ResourceDisplayType.THUMBNAIL);
      }
    },
    {
      refreshDeps: [id],
    },
  );

  const [submitting, setSubmitting] = useState(false);
  const { notification } = App.useApp();

  /**
   * 处理表单提交
   */
  async function handleSubmit(values: Partial<SimpleResourceCategory>) {
    setSubmitting(true);
    const params = Object.assign({ id }, values) as SimpleResourceCategory;

    if (params.json) {
      const switchVal = form.getFieldValue("json").switch.toString();
      if (switchVal) {
        params.json.switch = switchVal;
      }
      if (params.json?.switch !== undefined) {
        const placeholder = form.getFieldValue("json").placeholder;
        if (placeholder) {
          params.json.placeholder = placeholder;
        }
        const showThumbnails = form.getFieldValue("json").showThumbnails;
        if (showThumbnails) {
          params.json.showThumbnails = showThumbnails;
        }
      }
    }

    try {
      const res = await (id ? modifyAdditionalCategory(params) : createAdditionalCategory(values));
      if (res.data) {
        onChange(res.data.id);
        notification.success({
          message: id ? t("nativeLibrary.saved") : t("nativeLibrary.created"),
        });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ flex: 1, minWidth: "300px" }}>
      <Typography.Title level={5}>{t("nativeLibrary.baseInfo")}</Typography.Title>
      {id && loading ? <AdminSkeleton variant="layer" /> : null}
      <div hidden={!!id && loading} inert={!!id && loading} aria-busy={loading}>
        <Form
          form={form}
          size={"large"}
          layout={"vertical"}
          onFinish={handleSubmit}
          initialValues={{
            type: "1",
            json: { switch: true, showThumbnails: "1" },
          }}
        >
          <Form.Item label={t("common.name")} name={"name"} rules={[{ required: true }]}>
            <Input aria-label={t("nativeLibrary.categoryName")} autoComplete={"off"} />
          </Form.Item>
          <Form.Item
            label={t("nativeLibrary.displayStyle")}
            name={"type"}
            extra={type === ResourceDisplayType.THUMBNAIL && t("nativeLibrary.clipartColorNote")}
          >
            <Radio.Group
              value={type}
              onChange={(e) => {
                setType(e.target.value);
              }}
            >
              <Space direction={"vertical"}>
                <Radio value={ResourceDisplayType.THUMBNAIL}>
                  {t("nativeLibrary.thumbnail")}{" "}
                  <ImageTooltip src={AdditionalThumbnailPng} placement={"top"} />
                </Radio>
                <Radio value={ResourceDisplayType.DROPDOWN}>
                  {t("nativeLibrary.dropdown")}{" "}
                  <ImageTooltip src={AdditionalDropdownPng} placement={"top"} />
                </Radio>
                <Radio value={ResourceDisplayType.BUTTON}>
                  {t("nativeLibrary.radio")}{" "}
                  <ImageTooltip src={AdditionalRadioPng} placement={"top"} />
                </Radio>
              </Space>
            </Radio.Group>
          </Form.Item>
          {type === ResourceDisplayType.THUMBNAIL && (
            <Form.Item>
              <Space>
                <Form.Item name={["json", "switch"]} noStyle>
                  <Switch />
                </Form.Item>
                {t("nativeLibrary.hoverShowName")}
              </Space>
            </Form.Item>
          )}
          {type === ResourceDisplayType.DROPDOWN && (
            <Form.Item label={t("nativeLibrary.dropdownHint")} name={["json", "placeholder"]}>
              <Input autoComplete={"off"} />
            </Form.Item>
          )}
          {type === ResourceDisplayType.DROPDOWN && (
            <Form.Item label={t("nativeLibrary.dropdownThumb")} name={["json", "showThumbnails"]}>
              <Radio.Group>
                <Space direction={"vertical"}>
                  <Radio value={"1"}>{t("nativeLibrary.show")}</Radio>
                  <Radio value={"0"}>{t("nativeLibrary.hide")}</Radio>
                </Space>
              </Radio.Group>
            </Form.Item>
          )}
          <Button
            type={"primary"}
            icon={<SaveOutlined />}
            htmlType={"submit"}
            loading={submitting}
            style={{ marginTop: "16px", marginBottom: "48px" }}
          >
            {id ? t("common.save") : t("nativeLibrary.create")}
          </Button>
        </Form>
      </div>
    </div>
  );
}
