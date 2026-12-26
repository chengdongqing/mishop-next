import { useEditorT } from "@/i18n/admin/editor-client";
import { useResourceEdit } from "../use-layer-edit";
import { useLayerEdit, useLayerValue, useLayerPropertyFields } from "../use-layer-edit";
import { useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
const MapEditorOverlayTipsPng = "/pod-assets/artwork-editor/maps-editor-overlay_tips.jpg";
import { ImageTooltip, LazyContainer, UploadInput } from "@pod/components";
import { ResourceCategory, ResourceType } from "@pod/enums/resource";
import { ImageLayer } from "@pod/layers";
import ImageGroup from "@pod/features/(admin)/artwork-editor/layers/image-group";
import AddButton from "@pod/features/(admin)/artwork-editor/layers/resource-edits/add-button";
import EditButton from "@pod/features/(admin)/artwork-editor/layers/resource-edits/edit-button";
import MapStylesModal from "@pod/features/(admin)/artwork-editor/layers/resource-edits/map-styles-form";
import Switch from "@pod/features/(admin)/artwork-editor/layers/switch";
import MiniButton from "@pod/features/(admin)/artwork-editor/mini-button";
import { fetchRelationResource } from "@pod/services/common";
import { fetchMapStyles } from "@pod/services/mapStyles";

import { createMapboxSnapshot, toLngLat, toStyleCode } from "@pod/utils/mapbox";
import { useDebounceEffect, useRequest } from "ahooks";
import { Form, Input, InputNumber, Select } from "antd";
import classNames from "classnames";
import { useEffect, useMemo, useState } from "react";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export default function MapSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const map = useLayerPropertyFields("map", [
    "aspectRatio",
    "latLng",
    "markerHeight",
    "markerIcon",
    "markerWidth",
    "placeholder",
    "remark",
    "required",
    "showMarker",
    "showOverlayOnEditor",
    "snapshot",
    "styleURL",
    "zoom",
  ]);

  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;
      const map = draft.property.map!;
      const tools = draft.tools;

      if (!map) {
        property.map = ImageLayer.getDefaultMap(tools.width, tools.height);
      }
    });
  }, [map]);

  useDebounceEffect(() => {
    editLayerDraft((draft) => {
      const map = draft.property.map!;

      if (map?.latLng && map.zoom !== undefined && map.styleURL) {
        const lngLat = toLngLat(map.latLng);
        const styleCode = toStyleCode(map.styleURL)!;

        map.snapshot = createMapboxSnapshot({
          styleCode,
          longitude: lngLat.lng,
          latitude: lngLat.lat,
          zoom: map.zoom,
          aspectRatio: map.aspectRatio!,
        });
      }
    });
  }, [map?.latLng, map?.zoom, map?.styleURL]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <p className={"mb-5 text-[rgb(118,118,118)]"}>
        {editorT("阅读")}{" "}
        <a
          target="_blank"
          href={"https://doc.shoppaas.co/web/#/5/236"}
          className={"text-[rgb(255,193,7)]! underline!"}
        >
          {editorT("如何使用地图功能")}
        </a>
      </p>
      <MapTitle />
      <Form.Item label={editorT("提示文字:")}>
        <Input
          placeholder={editorT("请输入")}
          value={map?.placeholder}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const map = draft.property.map!;

              map!.placeholder = e.target.value;
            });
          }}
        />
      </Form.Item>
      <Form.Item label={editorT("默认位置（纬度,经度）:")}>
        <Input
          placeholder={editorT("请输入")}
          value={map?.latLng}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const map = draft.property.map!;

              map!.latLng = e.target.value;
            });
          }}
        />
      </Form.Item>
      <Form.Item label={editorT("默认缩放级别:")}>
        <InputNumber
          style={{ width: "150px" }}
          min={0}
          max={22}
          value={map?.zoom}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const map = draft.property.map!;

              map!.zoom = value ?? 14;
            });
          }}
        />
      </Form.Item>
      <Form.Item label={editorT("默认地图样式地址:")}>
        <Input
          placeholder={"mapbox://"}
          value={map?.styleURL}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const map = draft.property.map!;

              map!.styleURL = e.target.value;
            });
          }}
        />
      </Form.Item>
      {!!map && <MapStylesControl />}
      <Form.Item>
        <Switch
          label={
            <>
              {editorT("在位置选择器上显示遮罩")}
              <ImageTooltip
                dark
                src={MapEditorOverlayTipsPng}
                tips={editorT(
                  "当用户选择位置时，显示遮罩图片（当前图层的原始图片，完全黑色的区域为完全可见的区域），以突出显示可见范围内的地图。",
                )}
                iconClassName={"cursor-pointer ml-2 text-[12px]"}
              />
            </>
          }
          checked={map?.showOverlayOnEditor}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const map = draft.property.map!;

              map!.showOverlayOnEditor = value;
            });
          }}
        />
      </Form.Item>
      <Form.Item>
        <Switch
          label={editorT("显示标记图标")}
          checked={map?.showMarker}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const map = draft.property.map!;

              map!.showMarker = value;
            });
          }}
        />
        {!!map?.showMarker && (
          <div className={classNames(styles.insetPanel, styles.spacedPanel)}>
            <Form.Item label={editorT("标记图标:")}>
              <UploadInput
                value={map?.markerIcon}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const map = draft.property.map!;

                    map!.markerIcon = value;
                  });
                }}
              />
            </Form.Item>
            <Form.Item label={editorT("图标宽度:")} required>
              <InputNumber
                style={{ width: "150px" }}
                min={1}
                value={map?.markerWidth}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const map = draft.property.map!;

                    map!.markerWidth = value ?? 30;
                  });
                }}
              />
            </Form.Item>
            <Form.Item label={editorT("图标高度:")} required>
              <InputNumber
                style={{ width: "150px" }}
                min={1}
                value={map?.markerHeight}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const map = draft.property.map!;

                    map!.markerHeight = value ?? 30;
                  });
                }}
              />
            </Form.Item>
          </div>
        )}
      </Form.Item>
      <Form.Item label={editorT("说明文字:")}>
        <Input.TextArea
          autoSize={{ minRows: 3 }}
          value={map?.remark}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const map = draft.property.map!;

              map!.remark = e.target.value;
            });
          }}
        />
      </Form.Item>
      <Form.Item>
        <Switch
          label={editorT("此选项是否必填")}
          checked={map?.required}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const map = draft.property.map!;

              map!.required = value;
            });
          }}
        />
      </Form.Item>
    </Form>
  );
}

function MapStylesControl() {
  const editorT = useEditorT();

  const map = useLayerPropertyFields("map", [
    "styleCategoryId",
    "styleCategoryDefaultValue",
    "styleTitle",
    "allowChangeStyle",
    "styleURL",
  ])!;
  const editResources = useResourceEdit();

  const editLayerDraft = useLayerEdit();

  const updateEvent$ = useEditor((state) => state.updateEvent$);

  // 地图样式类别数据
  const { data: mapStyles, refresh: refreshCategories } = useRequest(
    async () => {
      const response = await fetchMapStyles();
      // 按ID降序排列，使新创建的类别显示在最顶部
      return response.data?.rows?.sort((a, b) => b.id - a.id);
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(children) {
        editResources((resourceCategories) => {
          const set = new Set<number>();
          resourceCategories.forEach((item) => {
            if (item.category_type === ResourceCategory.MAP_STYLES) {
              set.add(item.id);
            }
          });

          // 更新已存在的
          children?.filter((item) => {
            if (set.has(item.id)) {
              const c = resourceCategories.find(
                (c) => c.id === item.id && c.category_type === ResourceCategory.MAP_STYLES,
              );
              if (c) Object.assign(c, item);
            }
          });

          // 添加新增的
          const categories = children?.filter((item) => {
            return !set.has(item.id);
          });
          if (categories?.length) resourceCategories.push(...categories);

          // 触发预览表单更新
          setTimeout(() => {
            updateEvent$.emit();
          }, 300);
        });
      },
    },
  );

  // 样式子项数据
  const { data: fonts, refresh: refreshOptions } = useRequest(
    async () => {
      if (map.styleCategoryId) {
        return (await fetchRelationResource(ResourceType.MAP, map.styleCategoryId)).data?.rows;
      }
      return [];
    },
    {
      // 保存到资源库，方便预览表单使用
      onSuccess(options) {
        editResources((resourceCategories) => {
          const category = resourceCategories.find((item) => {
            return (
              item.id === map.styleCategoryId && item.category_type === ResourceCategory.MAP_STYLES
            );
          });
          if (category) {
            category.list = options || [];
          }
        });
      },
      refreshDeps: [map.styleCategoryId],
    },
  );

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  /**
   * 当前选中类别的名称
   */
  const currentName = useMemo(() => {
    return mapStyles?.find((item) => item.id === map.styleCategoryId)?.name;
  }, [mapStyles, map.styleCategoryId]);

  return (
    <Form.Item>
      <Switch
        checked={map.allowChangeStyle}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const map = draft.property.map!;

            map.allowChangeStyle = value;
          });
        }}
        label={editorT("允许用户修改地图样式")}
      />
      {!!map.allowChangeStyle && (
        <div className={classNames(styles.insetPanel, styles.spacedPanel)}>
          <Form.Item label={editorT("选项标题:")}>
            <Input
              value={map.styleTitle}
              placeholder={"Select map style"}
              onChange={(e) => {
                editLayerDraft((draft) => {
                  const map = draft.property.map!;

                  map.styleTitle = e.target.value;
                });
              }}
            />
          </Form.Item>
          <Form.Item
            label={
              <AddButton
                label={editorT("地图样式类别")}
                onClick={() => {
                  setIsAdd(true);
                  setFormModalOpen(true);
                }}
              />
            }
            required
          >
            <Select
              allowClear
              showSearch
              optionFilterProp={"name"}
              value={map.styleCategoryId}
              options={mapStyles}
              fieldNames={{ label: "name", value: "id" }}
              onChange={(value) => {
                editLayerDraft((draft) => {
                  const map = draft.property.map!;

                  map.styleCategoryId = value;
                  map.styleCategoryDefaultValue = null;
                });
              }}
            />
            {!!map.styleCategoryId && (
              <div className={"mt-2"}>
                <span className={"break-words"}>{currentName || editorT("未命名类别")}</span>
                <EditButton
                  onClick={() => {
                    setIsAdd(false);
                    setFormModalOpen(true);
                  }}
                />
              </div>
            )}
          </Form.Item>
          {!!fonts?.length && (
            <>
              <ImageGroup
                selectable
                options={fonts}
                value={map.styleCategoryDefaultValue}
                onChange={(value) => {
                  editLayerDraft((draft) => {
                    const map = draft.property.map!;

                    map.styleCategoryDefaultValue = value;
                  });
                }}
              />
              {!!map.styleCategoryDefaultValue && (
                <div className={"mt-5 text-center"}>
                  <MiniButton
                    onClick={() => {
                      editLayerDraft((draft) => {
                        const map = draft.property.map!;

                        map.styleCategoryDefaultValue = null;
                      });
                    }}
                  >
                    {editorT("清除默认值")}
                  </MiniButton>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 表单弹窗 */}
      <LazyContainer open={formModalOpen}>
        <MapStylesModal
          id={isAdd ? null : (map.styleCategoryId ?? null)}
          onCancel={() => {
            editLayerDraft((draft) => {
              const map = draft.property.map!;

              setFormModalOpen(false);
              map.styleCategoryDefaultValue = null;

              refreshCategories();
              refreshOptions();
            });
          }}
          onChange={(id) => {
            editLayerDraft((draft) => {
              const map = draft.property.map!;

              map.styleCategoryId = id;
              map.styleCategoryDefaultValue = null;

              if (isAdd) {
                // 新增模式，创建类别后进入编辑模式，可添加具体的选项
                setIsAdd(false);
              } else {
                // 编辑模式，保存后直接关闭弹窗
                setFormModalOpen(false);
              }

              // 刷新数据
              refreshCategories();
              refreshOptions();
            });
          }}
        />
      </LazyContainer>
    </Form.Item>
  );
}

function MapTitle() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.map?.title);
  return (
    <Form.Item label={editorT("选项标题:")}>
      <Input
        placeholder={editorT("请输入")}
        value={value}
        onChange={(e) => {
          editLayerDraft((draft) => {
            const map = draft.property.map!;

            map!.title = e.target.value;
          });
        }}
      />
    </Form.Item>
  );
}
