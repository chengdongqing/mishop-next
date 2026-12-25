import { useEditorT } from "@/i18n/admin/editor-client";
import { wouldCreateConditionCycle } from "@pod/utils/artwork/condition-engine";
import { useConditionChoices } from "./use-condition-choices";
import { useLayerEdit, useLayerValue } from "../use-layer-edit";
import { useShallow } from "zustand/react/shallow";
import {
  selectCurrentLayer,
  selectLayers,
  useEditor,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";

import { LoadingOutlined } from "@ant-design/icons";

import { Form, Select, Spin } from "antd";

import ImageGroup from "../image-group";
import Switch from "../switch";

export default function BasicPrecondition() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const condition = useLayerValue((layer) => layer?.property.condition)!;

  // Only actual option sources are eligible, never the selected layer or
  // another layer whose dependency graph points back to this layer.
  const filteredLayers = useEditor(
    useShallow((state) => {
      const current = selectCurrentLayer(state);
      const layers = selectLayers(state);
      return layers.filter(
        (item) =>
          item.id !== current?.id &&
          !wouldCreateConditionCycle(layers, current?.layer_id ?? 0, item.layer_id) &&
          ((item.type === LayerType.IMAGE &&
            [ImageLayerOption.CLIPART, ImageLayerOption.CLIPART_GROUP].includes(
              item.property.individuation_image?.option ?? ImageLayerOption.NO,
            )) ||
            (item.type === LayerType.OPTION && !!item.property.base_option?.category?.value) ||
            (item.type === LayerType.PRODUCT && !!item.property.base_product?.category?.value)),
      );
    }),
  );

  // 关联的目标图层
  const targetLayer = useEditor((state) =>
    condition?.layer?.value
      ? selectLayers(state).find((item) => item.layer_id === condition.layer?.value)
      : null,
  );

  const { resources, categories, loading, choices } = useConditionChoices(targetLayer);
  const unavailable =
    !!condition.layer?.value &&
    !filteredLayers.some((layer) => layer.layer_id === condition.layer?.value);
  const invalidValues =
    choices &&
    condition.layer?.valueTargetIds?.some((id) => !choices.some((option) => option.id === id));

  return (
    <Form.Item label={editorT("在满足以下条件时显示此图层:")}>
      <Form.Item label={editorT("当选择了另一个图层:")}>
        <Select
          allowClear
          showSearch
          optionFilterProp={"title"}
          placeholder={editorT("请选择")}
          options={filteredLayers}
          fieldNames={{ label: "title", value: "layer_id" }}
          value={condition?.layer?.value}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const condition = draft.property.condition!;

              condition.layer!.value = value;
              condition.layer!.valueType = filteredLayers.find(
                (layer) => layer.layer_id === value,
              )?.type;
              condition.layer!.valueTargetIds = [];
              condition.loadOn = false;
            });
          }}
        />
      </Form.Item>
      {unavailable && (
        <p role="alert" style={{ color: "#ffbb96" }}>
          {editorT("引用图层不存在、不可用或形成循环依赖，请重新选择。")}
        </p>
      )}
      {!!condition.layer?.value && !unavailable && (
        <Spin
          indicator={
            <LoadingOutlined style={{ fontSize: 24, color: "var(--color-primary)" }} spin />
          }
          spinning={loading}
        >
          <Form.Item label={editorT("并选择了以下任一选项:")} required>
            {targetLayer?.type === "option" ||
            (targetLayer?.type === "image" &&
              targetLayer?.property?.individuation_image?.option ===
                ImageLayerOption.CLIPART_GROUP) ? (
              <Select
                allowClear
                mode={"multiple"}
                placeholder={editorT("请选择")}
                options={(targetLayer?.type === LayerType.OPTION ? resources : categories)?.map(
                  ({ id, name }) => ({ id, name }),
                )}
                fieldNames={{ label: "name", value: "id" }}
                value={condition.layer!.valueTargetIds}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const condition = draft.property.condition!;

                    condition.layer!.valueTargetIds = value;
                  });
                }}
              />
            ) : (
              <ImageGroup
                selectable
                options={resources}
                value={condition.layer?.valueTargetIds}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const condition = draft.property.condition!;

                    condition.layer!.valueTargetIds = value;
                  });
                }}
              />
            )}
            {invalidValues && (
              <p role="alert" style={{ color: "#ffbb96" }}>
                {editorT("部分选项已失效，请重新选择。")}
              </p>
            )}
          </Form.Item>
        </Spin>
      )}

      {!!condition.layer?.value && (
        <Switch
          style={{ marginTop: "10px" }}
          checked={condition?.loadOn}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const condition = draft.property.condition!;

              condition.loadOn = value;
            });
          }}
          label={editorT("首次加载时显示此图层")}
          tooltip={editorT(
            "如果启用，当用户尚未选择以上图层的任何选项时，此图层的个性化选项将不会显示，但仍会显示在画布上。",
          )}
        />
      )}
    </Form.Item>
  );
}
