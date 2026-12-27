import SegmentedControl from "@/components/ui/segmented-control";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit } from "../use-layer-edit";
import { ConfigProvider, Form, Space, Tooltip, Radio } from "antd";
import Switch from "@pod/features/(admin)/artwork-editor/layers/switch";
import { UploadInput } from "@pod/components";
import libraryUpload from "./library-upload";
import UploadImageGroup from "../upload-image-group";
import { QuestionCircleOutlined } from "@ant-design/icons";
import { ImageUploadOption } from "@pod/types/artwork";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

interface UploadStyleSettingsProps {
  imageUpload: Partial<ImageUploadOption> | undefined;
}
export default function UploadStyleSettings(props: UploadStyleSettingsProps) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const { imageUpload } = props;

  return (
    <Form.Item>
      <Form.Item>
        <Space>
          <Switch
            checked={imageUpload?.uploadStyle?.enabled}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const imageUpload = draft.property.imageUpload!;

                imageUpload!.uploadStyle!.enabled = value;
              });
            }}
            label={editorT("设置上传样式")}
          />
          <Tooltip title={editorT("设置上传样式")}>
            <QuestionCircleOutlined className={styles.helpIcon} />
          </Tooltip>
        </Space>
      </Form.Item>
      {imageUpload?.uploadStyle?.enabled && (
        <div className={styles.insetPanel} style={{ padding: "12px", marginBottom: "16px" }}>
          <ConfigProvider theme={{}}>
            <SegmentedControl
              as={Radio.Group}
              optionType="button"
              options={[
                { label: editorT("从资源库选择"), value: 1 },
                { label: editorT("自定义上传"), value: 2 },
              ]}
              value={imageUpload?.uploadStyle.type}
              onChange={({ target: { value } }) => {
                editLayerDraft((draft) => {
                  const imageUpload = draft.property.imageUpload!;

                  imageUpload!.uploadStyle!.type = value === 2 ? 2 : 1;
                });
              }}
            />
          </ConfigProvider>
          {imageUpload?.uploadStyle.type === 1 ? (
            <ResourceLibraryPanel imageUpload={imageUpload} />
          ) : (
            <CustomUploadPanel imageUpload={imageUpload} />
          )}
        </div>
      )}
    </Form.Item>
  );
}

function ResourceLibraryPanel({
  imageUpload,
}: {
  imageUpload: Partial<ImageUploadOption> | undefined;
}) {
  const editLayerDraft = useLayerEdit();

  return (
    <div style={{ marginTop: "20px" }}>
      <UploadImageGroup
        selectable
        options={libraryUpload}
        value={imageUpload?.uploadStyle?.libraryImageUrl}
        size={"60px"}
        spacing={"6px"}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const imageUpload = draft.property.imageUpload!;

            if (value === imageUpload!.uploadStyle!.libraryImageUrl) {
              imageUpload!.uploadStyle!.libraryImageUrl = undefined;
            } else {
              imageUpload!.uploadStyle!.libraryImageUrl = value;
            }
          });
        }}
      />
    </div>
  );
}

function CustomUploadPanel({
  imageUpload,
}: {
  imageUpload: Partial<ImageUploadOption> | undefined;
}) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  return (
    <>
      <div style={{ marginTop: "20px", marginBottom: "12px", lineHeight: 1.4 }}>
        {editorT("可上传150*150尺寸的图片，作为上传样式：")}
      </div>
      <UploadInput
        value={imageUpload?.uploadStyle?.uploadImageUrl}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const imageUpload = draft.property.imageUpload!;

            imageUpload!.uploadStyle!.uploadImageUrl = value;
          });
        }}
      />
    </>
  );
}
