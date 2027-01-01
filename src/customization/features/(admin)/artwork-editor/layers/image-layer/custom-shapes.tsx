import SegmentedControl from "@/components/ui/segmented-control";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit } from "../use-layer-edit";
import { UploadInput } from "@pod/components";
import { ImageUploadOption } from "@pod/types/artwork";
import { ConfigProvider, Form, Radio } from "antd";
import ImageGroup from "../image-group";
import Switch from "../switch";
import { canonicalLibraryShape, libraryShapeOptions } from "./library-shapes";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export default function CustomShapes({
  imageUpload,
}: {
  imageUpload: Partial<ImageUploadOption> | undefined;
}) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  return (
    <div>
      <Form.Item>
        <Switch
          checked={imageUpload?.customShape?.enabled}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const imageUpload = draft.property.imageUpload!;

              imageUpload!.customShape!.enabled = value;
            });
          }}
          label={editorT("裁剪为自定义形状")}
          tooltip={editorT("将上传的图片裁剪为自定义的形状（如：圆形、心形...）")}
        />
      </Form.Item>

      {imageUpload?.customShape?.enabled && (
        <div className={styles.insetPanel} style={{ padding: "12px", marginBottom: "16px" }}>
          <ConfigProvider theme={{}}>
            <SegmentedControl
              as={Radio.Group}
              optionType="button"
              options={[
                { label: editorT("从资源库选择"), value: 1 },
                { label: editorT("自定义上传"), value: 2 },
              ]}
              value={imageUpload?.customShape.type}
              onChange={({ target: { value } }) => {
                editLayerDraft((draft) => {
                  const imageUpload = draft.property.imageUpload!;

                  imageUpload!.customShape!.type = value === 2 ? 2 : 1;
                });
              }}
            />
          </ConfigProvider>
          {imageUpload?.customShape.type === 1 ? (
            <ResourceLibraryPanel imageUpload={imageUpload} />
          ) : (
            <CustomUploadPanel imageUpload={imageUpload} />
          )}
        </div>
      )}
    </div>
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
      <ImageGroup
        selectable
        options={libraryShapeOptions(imageUpload?.customShape?.libraryShapeUrl)}
        value={canonicalLibraryShape(imageUpload?.customShape?.libraryShapeUrl)}
        size={"60px"}
        spacing={"6px"}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const imageUpload = draft.property.imageUpload!;

            if (value === canonicalLibraryShape(imageUpload!.customShape!.libraryShapeUrl)) {
              imageUpload!.customShape!.libraryShapeUrl = undefined;
            } else {
              imageUpload!.customShape!.libraryShapeUrl = value;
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
        <b>{editorT("形状图片")}</b>
        {" · "}
        <a
          href={
            "https://drive.google.com/file/d/1a7B8uedTd7QI5etAJ6MfwD_RcSZKFER8/view?usp=sharing"
          }
          target={"_blank"}
        >
          {editorT("示例")}
        </a>
      </div>
      <UploadInput
        hint={editorT("使用纯黑色 PNG 图片，建议与原始图层宽高比一致。")}
        value={imageUpload?.customShape?.uploadShapeUrl}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const imageUpload = draft.property.imageUpload!;

            imageUpload!.customShape!.uploadShapeUrl = value;
          });
        }}
      />
    </>
  );
}
