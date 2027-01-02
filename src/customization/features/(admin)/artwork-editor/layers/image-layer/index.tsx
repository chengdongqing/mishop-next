import { EditorLabel } from "@/i18n/admin/editor-client";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { useLayerEdit, useLayerValue } from "../use-layer-edit";
import {
  selectCurrentLayer,
  selectLayers,
  useEditor,
} from "@pod/contexts/artwork/ArtworkEditorContext";
const ClipartGroupTipsPng = "/pod-assets/artwork-editor/clipart-group_tips.png";
const ClipartTipsPng = "/pod-assets/artwork-editor/clipart_tips.png";
import { ImageTooltip } from "@pod/components";
import { ImageLayerOption } from "@pod/enums/layer";
import { ImageLayer } from "@pod/layers";
import { TextIcon } from "@/components/icons/customization/layers";
import {
  DeploymentUnitOutlined,
  HeatMapOutlined,
  LinkOutlined,
  PictureOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import { Collapse, Form, Radio, Select, Space } from "antd";
import { useEffect, useMemo } from "react";
import { FixedMaterialControl } from "../text-layer/material-settings";
import ConditionSettings from "../condition-settings";
import Switch from "../switch";
import ClipartGroupSettings from "./clipart-group-settings";
import ClipartSettings from "./clipart-settings";
import ImageTextSettings from "./image-text-settings";
import ImageUploadSettings from "./image-upload-settings";
import { ensureImageUploadSettings } from "./image-upload-defaults";
import MapSettings from "./map-settings";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export function ImageLayerCollapse() {
  const items = useCollapseItems();

  return (
    <Collapse
      ghost
      expandIconPosition={"end"}
      defaultActiveKey={[1, 2, 3, 4, 5, 7, 8]}
      className={styles.collapse}
      items={items}
    />
  );
}

const items = [
  {
    key: 1,
    label: (
      <Space>
        <SettingOutlined />
        <EditorLabel phrase="个性化设置" />
      </Space>
    ),
    children: <PersonalizationSettings />,
  },
  {
    key: 2,
    label: (
      <Space>
        <PictureOutlined />
        <EditorLabel phrase="剪贴画设置" />
      </Space>
    ),
    children: <ClipartSettings />,
  },
  {
    key: 3,
    label: (
      <Space>
        <PictureOutlined />
        <EditorLabel phrase="剪贴画组设置" />
      </Space>
    ),
    children: <ClipartGroupSettings />,
  },
  {
    key: 4,
    label: (
      <Space>
        <PictureOutlined />
        <EditorLabel phrase="图片上传设置" />
      </Space>
    ),
    children: <ImageUploadSettings />,
  },
  {
    key: 7,
    label: (
      <Space>
        <HeatMapOutlined />
        <EditorLabel phrase="地图设置" />
      </Space>
    ),
    children: <MapSettings />,
  },
  {
    key: 8,
    label: (
      <Space>
        <TextIcon />
        <EditorLabel phrase="图片文本设置" />
      </Space>
    ),
    children: <ImageTextSettings />,
  },
  {
    key: 5,
    label: (
      <Space>
        <LinkOutlined />
        <EditorLabel phrase="共享设置" />
      </Space>
    ),
    children: <SharedSettings />,
  },
  {
    key: 6,
    label: (
      <Space>
        <DeploymentUnitOutlined />
        <EditorLabel phrase="条件设置" />
      </Space>
    ),
    children: <ConditionSettings />,
  },
];

function useCollapseItems() {
  const option = useLayerValue((layer) => layer?.property.individuation_image?.option);

  return useMemo(() => {
    const finalItems = Array.from(items);

    switch (option) {
      case ImageLayerOption.NO:
        finalItems.splice(1, 6);
        break;
      case ImageLayerOption.CLIPART:
        finalItems.splice(2, 5);
        break;
      case ImageLayerOption.CLIPART_GROUP:
        finalItems.splice(1, 1);
        finalItems.splice(2, 4);
        break;
      case ImageLayerOption.UPLOAD_PHOTO:
        finalItems.splice(1, 2);
        finalItems.splice(2, 3);
        break;
      case ImageLayerOption.MAP:
        finalItems.splice(1, 3);
        finalItems.splice(2, 2);
        break;
      case ImageLayerOption.IMAGE_TEXT:
        finalItems.splice(1, 4);
        finalItems.splice(2, 1);
        break;
      case ImageLayerOption.SHARE_LAYER:
        finalItems.splice(1, 5);
        finalItems.splice(2, 1);
    }

    return [
      ...finalItems,
      {
        key: 9,
        label: (
          <Space>
            <EditorLabel phrase="图形材质" />
          </Space>
        ),
        children: <FixedMaterialControl />,
      },
    ];
  }, [option]);
}

function PersonalizationSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const { editLayers } = useEditorActions();
  const templateId = useEditor((state) => state.currentTemplateId);

  const layerEvent$ = useEditor((state) => state.layerEvent$);
  const selectedId = useLayerValue((layer) => layer?.id);
  const selectedLayerId = useLayerValue((layer) => layer?.layer_id);
  const imageOptions = useLayerValue((layer) => layer?.property.individuation_image);

  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.individuation_image) {
        property.individuation_image = ImageLayer.getDefaultIndividuationImage();
      }
    });
  }, [imageOptions, editLayerDraft]);

  function handleOptionChange(value: ImageLayerOption) {
    const layerId = selectedId;
    editLayers((draftLayers) => {
      const currentLayer = draftLayers.find((item) => item.id === layerId);
      if (!currentLayer) return;
      const property = currentLayer.property;
      property.individuation_image ??= ImageLayer.getDefaultIndividuationImage();
      property.individuation_image.option = value;
      if (value === ImageLayerOption.UPLOAD_PHOTO) {
        ensureImageUploadSettings(property);
      }
      // 清除前置条件
      if (property.condition?.layer && value === ImageLayerOption.SHARE_LAYER) {
        property.condition = {};
      }
      // 清除选中的数据
      property.clipart = {};
      property.clipartGroup = {};

      // 如果有其它图层的共享设置或条件设置中关联了此图层，则清除
      draftLayers.forEach((layer) => {
        if (layer.property.anotherLayer?.layer === currentLayer.layer_id) {
          layer.property.anotherLayer = {};
        }
        if (layer.property.condition?.layer?.value === currentLayer.layer_id) {
          layer.property.condition = {};
        }
      });

      if (value === ImageLayerOption.SHARE_LAYER) {
        property.individuation_image!.layerToggle = false;
        currentLayer.tools.clipart_reposition = undefined;
        currentLayer.tools.grouped_reposition = undefined;
      }
    }, templateId ?? undefined);
  }

  return (
    <Form layout={"vertical"}>
      <Form.Item label={editorT("个性化选项:")}>
        <Radio.Group
          value={imageOptions?.option}
          onChange={(e) => {
            const { value } = e.target;

            handleOptionChange(value);

            // 发送状态变化事件
            layerEvent$.emit({
              layerId: selectedLayerId!,
              data: {
                personalizeEnabled: value !== ImageLayerOption.NO,
              },
            });
          }}
        >
          <Space orientation={"vertical"} size={4}>
            <Radio value={ImageLayerOption.NO}>{editorT("不显示")}</Radio>
            <Radio value={ImageLayerOption.CLIPART}>
              {editorT("剪贴画")}{" "}
              <ImageTooltip
                dark
                placement={"bottom"}
                src={ClipartTipsPng}
                tips={editorT("显示单个类别中的剪贴画以替换原始图层")}
                iconClassName={styles.helpIcon}
              />
            </Radio>
            <Radio value={ImageLayerOption.CLIPART_GROUP}>
              {editorT("剪贴画组")}{" "}
              <ImageTooltip
                dark
                placement={"bottom"}
                src={ClipartGroupTipsPng}
                tips={editorT("选择父类别以显示其子类别的列表以替换原始图层")}
                iconClassName={styles.helpIcon}
              />
            </Radio>
            <Radio value={ImageLayerOption.UPLOAD_PHOTO}>{editorT("图片上传")}</Radio>
            <Radio value={ImageLayerOption.IMAGE_TEXT}>{editorT("图片文本")}</Radio>
            <Radio value={ImageLayerOption.MAP}>{editorT("地图")}</Radio>
            <Radio value={ImageLayerOption.SHARE_LAYER}>{editorT("图层共享")}</Radio>
          </Space>
        </Radio.Group>
      </Form.Item>
      {imageOptions?.option !== ImageLayerOption.SHARE_LAYER && (
        <Form.Item>
          <Space orientation={"vertical"} size={5}>
            <Switch
              checked={imageOptions?.layerToggle}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const property = draft.property;

                  property.individuation_image!.layerToggle = value;
                });
              }}
              label={editorT("添加一个开关来控制此图层的显示")}
            />
            {imageOptions?.layerToggle && (
              <Switch
                checked={imageOptions.layerDefaultEnable}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const property = draft.property;

                    property.individuation_image!.layerDefaultEnable = value;
                  });
                }}
                label={editorT("默认开启")}
              />
            )}
          </Space>
        </Form.Item>
      )}
      <Form.Item>
        <Switch
          checked={imageOptions?.renderToCanvas ?? true}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const property = draft.property;

              property.individuation_image!.renderToCanvas = value;
            });
          }}
          label={editorT("在画布中显示")}
        />
      </Form.Item>
    </Form>
  );
}

function SharedSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const currentLayerId = useEditor((state) => state.currentLayerId);
  const layers = useEditor(selectLayers);
  const currentLayer = useEditor(selectCurrentLayer);
  const property = currentLayer?.property ?? {};

  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.anotherLayer) {
        property.anotherLayer = {};
      }
    });
  }, [property.anotherLayer]);

  // 可选图层
  const filteredLayers = useMemo(() => {
    return layers.filter((item) => {
      return (
        item.type === "image" &&
        item.id !== currentLayerId &&
        item.property.individuation_image?.option !== ImageLayerOption.NO &&
        item.property.individuation_image?.option !== ImageLayerOption.SHARE_LAYER
      );
    });
  }, [layers, currentLayerId]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <Form.Item label={editorT("选择共享的图层:")} required>
        <Select
          allowClear
          placeholder={editorT("请选择")}
          options={filteredLayers}
          fieldNames={{ label: "title", value: "layer_id" }}
          value={property.anotherLayer?.layer}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const property = draft.property;

              property.anotherLayer!.layer = value;
            });
          }}
        />
      </Form.Item>
    </Form>
  );
}
