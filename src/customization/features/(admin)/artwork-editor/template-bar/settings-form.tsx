import { useEditorT } from "@/i18n/admin/editor-client";
import { useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import type { IArtwork } from "@pod/types/artwork";
import { Divider, Form, Input, Modal, Radio, Space } from "antd";
import { memo, useEffect } from "react";

const SettingsForm = memo(function SettingsForm({
  open,
  planConfig,
  ...props
}: {
  open?: boolean;
  planConfig?: IArtwork["plan_config"];
  onCancel: () => void;
  onChange: () => void;
}) {
  const editorT = useEditorT();

  const [form] = Form.useForm();
  const { editDocument } = useEditorActions();

  useEffect(() => {
    if (open && planConfig) {
      form.setFieldsValue(planConfig);
    }
  }, [open, planConfig]);

  function handleSubmit(values: IArtwork["plan_config"]) {
    editDocument((draft) => {
      draft.plan_config = { ...draft.plan_config, ...values };
    });
    props.onChange();
  }

  return (
    <Modal
      open={open}
      onCancel={props.onCancel}
      onOk={form.submit}
      title={editorT("设置模板")}
      width={"400px"}
      mask={{ closable: false }}
    >
      <Divider />
      <Form form={form} layout={"vertical"} autoComplete={"off"} onFinish={handleSubmit}>
        <Form.Item
          label={editorT("将模板选项显示为:")}
          name={"type"}
          rules={[{ required: true, message: editorT("请选择模版选项类型") }]}
          extra={editorT("注：如果模板包含缩略图，则会显示为图片单选框，此处的设置不会生效")}
        >
          <Radio.Group style={{ marginBottom: "10px" }}>
            <Space orientation={"vertical"} size={0}>
              <Radio value={1}>{editorT("下拉列表")}</Radio>
              <Radio value={0}>{editorT("单选按钮")}</Radio>
            </Space>
          </Radio.Group>
        </Form.Item>
        <Form.Item label={editorT("模板选项标题:")} name={"title"} rules={[{ required: true }]}>
          <Input
            aria-label={editorT("模板选项标题")}
            placeholder={editorT("请输入")}
            size={"large"}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
});

export default SettingsForm;
