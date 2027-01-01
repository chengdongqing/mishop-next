import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit, useLayerValue, useLayerPropertyFields } from "../use-layer-edit";

const PhotoCropperTooltipJpg = "/pod-assets/artwork-editor/photo-cropper-tooltip.jpg";
const PhotoRepositionTooltipJpg = "/pod-assets/artwork-editor/photo-reposition-tooltip.jpg";
import { ImageTooltip } from "@pod/components";
import Switch from "@pod/features/(admin)/artwork-editor/layers/switch";
import { ImageUploadOption } from "@pod/types/artwork";
import { QuestionCircleOutlined } from "@ant-design/icons";
import { Form, Input, InputNumber, Radio, Space, Tooltip } from "antd";
import { useEffect } from "react";
import CustomShapes from "./custom-shapes";
import UploadStyleSettings from "./upload-style-settings";
import { ensureImageUploadSettings } from "./image-upload-defaults";
import ImageEffects from "./image-effects";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export default function ImageUploadSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const imageUpload = useLayerPropertyFields("imageUpload", [
    "type",
    "minimumSize",
    "customShape",
    "imageEffectSet",
    "uploadStyle",
    "requiredOn",
  ]);

  useEffect(() => {
    editLayerDraft((draft) => {
      ensureImageUploadSettings(draft.property);
    });
  }, [editLayerDraft, imageUpload]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <ImageUploadTitle />

      <UploadType imageUpload={imageUpload} />

      {imageUpload?.type !== 1 && <CustomShapes imageUpload={imageUpload} />}

      <MinimumSize imageUpload={imageUpload} />

      <UploadStyleSettings imageUpload={imageUpload} />

      <ImageEffects />

      <ImageUploadRemark />
      <Form.Item>
        <Switch
          checked={imageUpload?.requiredOn}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const imageUpload = draft.property.imageUpload!;

              imageUpload!.requiredOn = value;
            });
          }}
          label={editorT("此选项是否必填")}
          tooltip={editorT("开启后，用户将必须选择此项")}
        />
      </Form.Item>
    </Form>
  );
}

function UploadType({ imageUpload }: { imageUpload: Partial<ImageUploadOption> | undefined }) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  return (
    <>
      <Form.Item label={editorT("上传处理:")}>
        <Radio.Group
          value={imageUpload?.type}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const imageUpload = draft.property.imageUpload!;

              imageUpload!.type = e.target.value;
            });
          }}
          onFocus={(e) => {
            e.target.blur();
          }}
        >
          <Space orientation={"vertical"}>
            <Radio value={1}>
              {editorT("直接上传，不裁剪")}{" "}
              <Tooltip
                title={editorT(
                  "客户的图片直接上传，不支持裁剪，系统会根据原图，对上传的图片进行拉伸填充",
                )}
              >
                <QuestionCircleOutlined className={styles.helpIcon} />
              </Tooltip>
            </Radio>
            <Radio value={2}>
              {editorT("图片裁剪")}{" "}
              <ImageTooltip
                dark
                placement={"bottom"}
                src={PhotoCropperTooltipJpg}
                tips={editorT("显示一个裁剪图片的弹窗")}
                iconClassName={styles.helpIcon}
              />
            </Radio>
            <Radio value={3}>
              {editorT("图片重新定位")}{" "}
              <ImageTooltip
                dark
                placement={"bottom"}
                src={PhotoRepositionTooltipJpg}
                tips={editorT("显示一个调整图片位置的弹窗，包括模型的实时预览。")}
                iconClassName={styles.helpIcon}
              />
            </Radio>
          </Space>
        </Radio.Group>
      </Form.Item>
      {imageUpload?.type === 1 && (
        <div className={styles.uploadTips}>
          {editorT("客户上传的图片如果比例不同可能会导致失真。")}
          <br />
          {editorT("建议选择图片裁剪或图片重新定位。")}
        </div>
      )}
    </>
  );
}

function MinimumSize({ imageUpload }: { imageUpload: Partial<ImageUploadOption> | undefined }) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  return (
    <div>
      <Form.Item>
        <Space>
          <Switch
            checked={imageUpload?.minimumSize?.enabled}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const imageUpload = draft.property.imageUpload!;

                imageUpload!.minimumSize!.enabled = value;
              });
            }}
            label={editorT("限制图片的最小尺寸")}
          />
          <Tooltip title={editorT("设置客户图片的最小宽度与高度")}>
            <QuestionCircleOutlined className={styles.helpIcon} />
          </Tooltip>
        </Space>
      </Form.Item>
      {imageUpload?.minimumSize?.enabled && (
        <div className={styles.insetPanel}>
          <Form.Item label={editorT("最小宽(px):")}>
            <InputNumber
              min={1}
              max={999999}
              maxLength={6}
              style={{ width: "200px" }}
              value={imageUpload?.minimumSize?.minWidth}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const imageUpload = draft.property.imageUpload!;

                  imageUpload!.minimumSize!.minWidth = value || undefined;
                });
              }}
            />
          </Form.Item>
          <Form.Item label={editorT("最小高(px):")}>
            <InputNumber
              min={1}
              max={999999}
              maxLength={6}
              style={{ width: "200px" }}
              value={imageUpload?.minimumSize?.minHeight}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const imageUpload = draft.property.imageUpload!;

                  imageUpload!.minimumSize!.minHeight = value || undefined;
                });
              }}
            />
          </Form.Item>
        </div>
      )}
    </div>
  );
}

function ImageUploadTitle() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.imageUpload?.title);
  return (
    <Form.Item label={editorT("选项标题:")}>
      <Input
        aria-label={editorT("选项标题")}
        placeholder={editorT("请输入")}
        value={value}
        onChange={(e) => {
          editLayerDraft((draft) => {
            const imageUpload = draft.property.imageUpload!;

            imageUpload!.title = e.target.value;
          });
        }}
      />
    </Form.Item>
  );
}

function ImageUploadRemark() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.imageUpload?.uploadRemark);
  return (
    <Form.Item
      label={
        <Space>
          {editorT("说明文字:")}
          <Tooltip
            title={editorT(
              "客户可能无法在 Facebook 浏览器上上传照片，应添加说明文字来引导他们通过Chrome浏览器或Safari浏览器 打开链接。",
            )}
          >
            <QuestionCircleOutlined className={styles.helpIcon} />
          </Tooltip>
        </Space>
      }
    >
      <Input.TextArea
        placeholder={editorT("如：如果您不能上传图片，请尝试用Chrome或Safari浏览器打开链接")}
        autoSize={{ minRows: 3 }}
        value={value}
        onChange={(e) => {
          editLayerDraft((draft) => {
            const imageUpload = draft.property.imageUpload!;

            imageUpload!.uploadRemark = e.target.value;
          });
        }}
      />
    </Form.Item>
  );
}
