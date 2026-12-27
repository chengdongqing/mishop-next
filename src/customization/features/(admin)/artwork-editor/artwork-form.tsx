import { useEditorT } from "@/i18n/admin/editor-client";
import {
  ArtworkCreationRequest,
  createArtwork,
  fetchArtworkCategoryTree,
} from "@pod/services/artwork";
import { IArtwork, IBasicArtwork } from "@pod/types/artwork";
import { useRequest } from "ahooks";
import { Button, Form, Input, InputNumber, Modal, TreeSelect } from "antd";
import { memo, useEffect, useState } from "react";
import { useParams, useSearchParams } from "@pod/routing/navigation";

interface ArtworkFormProps {
  artwork?: IArtwork | null;
  open?: boolean;
  selectedCategoryId?: number; // 选中的分类id
  onCancel: () => void;
  onOk: (artwork: IBasicArtwork) => void;
}

const ArtworkForm = memo(function ArtworkForm({
  open,
  artwork,
  selectedCategoryId: _unusedSelectedCategoryId,
  ...props
}: ArtworkFormProps) {
  const editorT = useEditorT();

  const { artworkId: id } = useParams();
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const [searchParams] = useSearchParams();
  const categoryId = searchParams.get("categoryId")
    ? Number(searchParams.get("categoryId"))
    : undefined;

  const { data: treeData, loading: treeDataLoading } = useRequest(async () => {
    return (await fetchArtworkCategoryTree()).data;
  });

  /**
   * 编辑时给表单赋初始值
   */
  useEffect(() => {
    if (open) {
      if (artwork) {
        form.setFieldsValue(artwork);
      } else if (treeData?.[0]?.id !== undefined || categoryId) {
        form.setFieldsValue({
          category_id: categoryId ?? treeData?.[0]?.id,
        });
      }
    }
  }, [artwork, open, treeData]);

  /**
   * 处理修改
   */
  function handleModify(
    values: Omit<ArtworkCreationRequest, "templates" | "plan_config" | "style" | "preview_image">,
  ) {
    Object.assign(artwork!, values);
    props.onOk(artwork!);
  }

  /**
   * 处理新增
   */
  function handleCreate(
    values: Omit<ArtworkCreationRequest, "templates" | "plan_config" | "style" | "preview_image">,
  ) {
    const payload: ArtworkCreationRequest = {
      ...values,
      style: "PNG-RGB",
      preview_image: previewImage,
      templates: [
        {
          id: 1,
          tid: 1,
          name: "Default template",
          layers: [],
          sort: 1,
        },
      ],
      plan_config: {
        type: 1,
        title: values.name,
        placeholder: "",
      },
    };

    setSubmitting(true);
    createArtwork(payload)
      .then((res) => {
        props.onOk(res.data!);
      })
      .finally(() => {
        setSubmitting(false);
      });
  }

  return (
    <Modal
      open={open}
      onCancel={props.onCancel}
      title={`${id ? editorT("编辑") : editorT("创建")}设计`}
      width={"500px"}
      closable={false}
      maskClosable={false}
      footer={null}
      styles={{
        body: {
          paddingTop: "20px",
        },
      }}
    >
      <Form
        form={form}
        colon={false}
        size={"large"}
        labelAlign={"left"}
        labelCol={{ span: 6 }}
        autoComplete={"off"}
        onFinish={id ? handleModify : handleCreate}
      >
        <Form.Item label={editorT("设计名称")} name={"name"} rules={[{ required: true }]}>
          <Input placeholder={editorT("请输入")} maxLength={100} showCount />
        </Form.Item>
        <Form.Item
          label={editorT("所属类别")}
          name={"category_id"}
          rules={[
            {
              validator: (_, value) =>
                value ? Promise.resolve() : Promise.reject(new Error(editorT("请选择所属类别"))),
            },
          ]}
        >
          <TreeSelect
            aria-label={editorT("所属类别（必选）")}
            showSearch
            placeholder={editorT("请选择")}
            treeDefaultExpandAll
            virtual={false}
            treeData={treeData}
            loading={treeDataLoading}
            fieldNames={{ label: "name", value: "id" }}
          />
        </Form.Item>
        <Form.Item label={editorT("设计尺寸:")} />
        <Form.Item
          label={editorT("宽度（px）")}
          name={"width"}
          initialValue={800}
          rules={[{ required: true }]}
        >
          <InputNumber
            style={{ width: "100%" }}
            placeholder={editorT("请输入")}
            controls={false}
            precision={0}
            max={12000}
            min={100}
          />
        </Form.Item>
        <Form.Item
          label={editorT("高度（px）")}
          name={"high"}
          initialValue={800}
          rules={[{ required: true }]}
        >
          <InputNumber
            style={{ width: "100%" }}
            placeholder={editorT("请输入")}
            controls={false}
            precision={0}
            max={12000}
            min={100}
          />
        </Form.Item>
        <div className={"flex justify-end gap-x-4"}>
          <Button size={"middle"} disabled={submitting} onClick={props.onCancel}>
            {editorT("取消")}
          </Button>
          <Button size={"middle"} type={"primary"} htmlType={"submit"} disabled={submitting}>
            {editorT("确定")}
          </Button>
        </div>
      </Form>
    </Modal>
  );
});

const previewImage = "/pod-demo/blank.svg";

export default ArtworkForm;
