import { useEditorT } from "@/i18n/admin/editor-client";
import { UploadInput } from "@pod/components";
import { useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import type { IArtworkTemplate } from "@pod/types/artwork";
import { Form, Input, InputNumber, Modal } from "antd";
import { memo, useEffect, useState } from "react";

const TemplateForm = memo(function TemplateForm({
  open,
  currentTemplateId,
  currentTemplate,
  ...props
}: {
  open?: boolean;
  currentTemplateId: number | null;
  currentTemplate: Pick<
    IArtworkTemplate,
    "id" | "name" | "custom_price" | "thumb_image" | "thumb_image_url"
  > | null;
  onCancel: () => void;
  onChange: () => void;
}) {
  const editorT = useEditorT();

  const [form] = Form.useForm();
  const { editDocument } = useEditorActions();
  const [thumbnail, setThumbnail] = useState<string | undefined>();

  useEffect(() => {
    if (open && currentTemplate) {
      form.setFieldsValue(currentTemplate);
      setThumbnail(currentTemplate?.thumb_image_url);
    }
  }, [open, currentTemplate]);

  /**
   * 处理提交
   */
  function handleSubmit(
    values: Pick<IArtworkTemplate, "name" | "custom_price" | "thumb_image" | "thumb_image_url">,
  ) {
    editDocument((draft) => {
      const template = draft.templates.find((item) => item.id === currentTemplateId);
      if (template) Object.assign(template, values);
    });

    props.onChange();
  }

  return (
    <Modal
      open={open}
      onCancel={props.onCancel}
      onOk={form.submit}
      title={editorT("编辑模板")}
      width={"400px"}
      mask={{ closable: false }}
    >
      <Form
        form={form}
        colon={false}
        size={"large"}
        labelCol={{ span: 6 }}
        labelAlign={"left"}
        autoComplete={"off"}
        onFinish={handleSubmit}
        style={{ marginTop: "20px" }}
      >
        <Form.Item
          label={editorT("名称")}
          name={"name"}
          required={false}
          rules={[{ required: true }]}
        >
          <Input aria-label={editorT("名称")} placeholder={editorT("请输入")} />
        </Form.Item>
        <Form.Item label={editorT("价格")} name={"custom_price"}>
          <InputNumber
            min={0}
            max={Number.MAX_SAFE_INTEGER}
            precision={2}
            placeholder={editorT("请输入")}
            style={{ width: "100%" }}
          />
        </Form.Item>
        <Form.Item name={"thumb_image"} noStyle />
        <Form.Item label={editorT("缩略图")} name={"thumb_image_url"}>
          <UploadInput
            value={thumbnail}
            onChange={(url, shortUrl) => {
              setThumbnail(url);
              form.setFieldValue("thumb_image", shortUrl);
            }}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
});

export default TemplateForm;
