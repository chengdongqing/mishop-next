import { EditorLabel } from "@/i18n/admin/editor-client";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit, useLayerValue, useLayerPropertyFields } from "../use-layer-edit";
import { selectLayers, useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { ImageLayerOption } from "@pod/enums/layer";
import { MusicLayer } from "@pod/layers";
import { IArtworkLayer } from "@pod/types/artwork";
import { DeploymentUnitOutlined, QuestionCircleOutlined, SettingOutlined } from "@ant-design/icons";
import { Collapse, Form, Input, Select, Space, Tooltip } from "antd";
import { useEffect, useMemo } from "react";
import ConditionSettings from "../condition-settings";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";
import Switch from "../switch";

export function MusicLayerCollapse() {
  return (
    <Collapse
      ghost
      items={items}
      defaultActiveKey={[1]}
      expandIconPosition={"end"}
      className={styles.collapse}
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
        <DeploymentUnitOutlined />
        <EditorLabel phrase="条件设置" />
      </Space>
    ),
    children: <ConditionSettings />,
  },
];

function PersonalizationSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const im = useLayerPropertyFields("individuation_music", [
    "coverEnabled",
    "placeholder",
    "playerEnabled",
    "remark",
    "requiredOn",
  ]);

  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;

      if (!property.individuation_music) {
        property.individuation_music = MusicLayer.getDefaultIndividuationMusic();
      }
    });
  }, [im, editLayerDraft]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <MusicTitle />
      <Form.Item label={editorT("提示文字:")}>
        <Input
          value={im?.placeholder}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const im = draft.property.individuation_music!;

              im!.placeholder = e.target.value;
            });
          }}
        />
      </Form.Item>
      <Form.Item>
        <Space orientation={"vertical"}>
          <Switch
            checked={im?.playerEnabled}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const im = draft.property.individuation_music!;

                im!.playerEnabled = value;
              });
            }}
            label={editorT("启用播放器")}
          />
          <Switch
            checked={im?.coverEnabled}
            onChange={(value) => {
              editLayerDraft((draft) => {
                const im = draft.property.individuation_music!;

                im!.coverEnabled = value;
              });
            }}
            label={editorT("显示专辑封面")}
          />
        </Space>
      </Form.Item>
      <Form.Item
        label={
          <Space>
            {editorT("设置对应图层")}
            <Tooltip
              title={editorT(
                "选择好对应的图层后，对应的歌曲信息将会显示在图层对应位置。不设置，则不显示歌曲信息。",
              )}
            >
              <QuestionCircleOutlined className={styles.helpIcon} />
            </Tooltip>
          </Space>
        }
      >
        <div className={styles.insetPanel}>
          {im?.coverEnabled && <CoverLayerSelect />}
          <TextLayerSelects />
        </div>
      </Form.Item>
      <Form.Item label={editorT("说明文字:")}>
        <Input.TextArea
          autoSize={{ minRows: 3 }}
          value={im?.remark}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const im = draft.property.individuation_music!;

              im!.remark = e.target.value;
            });
          }}
        />
      </Form.Item>
      <Form.Item>
        <Switch
          checked={im?.requiredOn}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const im = draft.property.individuation_music!;

              im!.requiredOn = value;
            });
          }}
          label={editorT("此选项是否必填")}
          tooltip={editorT("开启后，用户将必须选择此项")}
        />
      </Form.Item>
    </Form>
  );
}

type TextFiledType = "titleLayerId" | "artistLayerId" | "durationLayerId";

function TextLayerSelects() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const im = useLayerPropertyFields("individuation_music", [
    "titleLayerId",
    "artistLayerId",
    "durationLayerId",
  ])!;
  const layers = useEditor(selectLayers);

  const availableLayers = useMemo(() => {
    return layers.filter((layer) => {
      return (
        layer.type === "text" &&
        // 未开启共享
        layer.property.base_text?.option !== 2 &&
        // 未开启个性化
        layer.property.individuation_text?.option !== 1
      );
    });
  }, [layers, layers.length]);

  useEffect(() => {
    editLayerDraft((draft) => {
      const im = draft.property.individuation_music!;

      if (!availableLayers.some((item) => item.layer_id === im.titleLayerId)) {
        im.titleLayerId = undefined;
      }
      if (!availableLayers.some((item) => item.layer_id === im.artistLayerId)) {
        im.artistLayerId = undefined;
      }
      if (!availableLayers.some((item) => item.layer_id === im.durationLayerId)) {
        im.durationLayerId = undefined;
      }
    });
  }, [availableLayers]);

  /**
   * 选择图层后自动清除其他属性对此图层的关联
   */
  function afterSelect(filedName: TextFiledType, layerId: number) {
    const keys: TextFiledType[] = ["titleLayerId", "artistLayerId", "durationLayerId"];
    keys.forEach((key) => {
      editLayerDraft((draft) => {
        const im = draft.property.individuation_music!;

        if (key !== filedName && im[key] === layerId) {
          im[key] = undefined;
        }
      });
    });
  }

  return (
    <>
      <Form.Item
        label={
          <Space>
            {editorT("关联歌名图层:")}
            <Tooltip title={editorT("仅显示未开启个性化的文本图层")}>
              <QuestionCircleOutlined className={styles.helpIcon} />
            </Tooltip>
          </Space>
        }
      >
        <LayerSelect
          options={availableLayers}
          value={im.titleLayerId}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const im = draft.property.individuation_music!;

              im.titleLayerId = value;
              afterSelect("titleLayerId", value);
            });
          }}
        />
      </Form.Item>
      <Form.Item
        label={
          <Space>
            {editorT("关联歌手图层:")}
            <Tooltip title={editorT("仅显示未开启个性化的文本图层")}>
              <QuestionCircleOutlined className={styles.helpIcon} />
            </Tooltip>
          </Space>
        }
      >
        <LayerSelect
          options={availableLayers}
          value={im.artistLayerId}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const im = draft.property.individuation_music!;

              im.artistLayerId = value;
              afterSelect("artistLayerId", value);
            });
          }}
        />
      </Form.Item>
      <Form.Item
        label={
          <Space>
            {editorT("关联时长图层:")}
            <Tooltip title={editorT("仅显示未开启个性化的文本图层")}>
              <QuestionCircleOutlined className={styles.helpIcon} />
            </Tooltip>
          </Space>
        }
      >
        <LayerSelect
          options={availableLayers}
          value={im.durationLayerId}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const im = draft.property.individuation_music!;

              im.durationLayerId = value;
              afterSelect("durationLayerId", value);
            });
          }}
        />
      </Form.Item>
    </>
  );
}

function CoverLayerSelect() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const im = useLayerPropertyFields("individuation_music", ["coverLayerId"])!;
  const layers = useEditor(selectLayers);

  const availableLayers = useMemo(() => {
    return layers.filter((layer) => {
      return (
        layer.type === "image" &&
        // 静态图片
        (layer.property.individuation_image?.option === ImageLayerOption.NO ||
          // 或开启图片上传
          layer.property.individuation_image?.option === ImageLayerOption.UPLOAD_PHOTO)
      );
    });
  }, [layers, layers.length]);

  useEffect(() => {
    editLayerDraft((draft) => {
      const im = draft.property.individuation_music!;

      if (!availableLayers.some((item) => item.layer_id === im.coverLayerId)) {
        im.coverLayerId = undefined;
      }
    });
  }, [availableLayers]);

  return (
    <Form.Item
      label={
        <Space>
          {editorT("关联封面图层:")}
          <Tooltip title={editorT("仅显示未开启个性化或个性化为图片上传的图片图层")}>
            <QuestionCircleOutlined className={styles.helpIcon} />
          </Tooltip>
        </Space>
      }
    >
      <LayerSelect
        options={availableLayers}
        value={im.coverLayerId}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const im = draft.property.individuation_music!;

            im.coverLayerId = value;
          });
        }}
      />
    </Form.Item>
  );
}

interface LayerSelectProps {
  options: IArtworkLayer[];
  value?: number;
  onChange: (value: number) => void;
}

export function LayerSelect(props: LayerSelectProps) {
  const editorT = useEditorT();

  return (
    <Select
      allowClear
      showSearch={{ optionFilterProp: "title" }}
      value={props.value}
      onChange={props.onChange}
      placeholder={editorT("选择一个图层")}
      options={props.options}
      fieldNames={{ label: "title", value: "layer_id" }}
    />
  );
}

function MusicTitle() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.individuation_music?.title);
  return (
    <Form.Item label={editorT("选项标题:")}>
      <Input
        value={value}
        onChange={(e) => {
          editLayerDraft((draft) => {
            const im = draft.property.individuation_music!;

            im!.title = e.target.value;
          });
        }}
      />
    </Form.Item>
  );
}
