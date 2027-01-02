import { useArtworkEngine } from "@/contexts/artwork-engine";
import { useEditorT } from "@/i18n/admin/editor-client";
import { DropdownButton } from "@pod/components";
import { EditorHeader } from "@pod/components/EditorWorkspace/EditorHeader";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import {
  useEditor,
  useEditorActions,
  useEditorApi,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useShallow } from "zustand/react/shallow";
import { ColorOption, ImageLayerOption, LayerType } from "@pod/enums/layer";
import { LayerFormBuilder } from "@pod/hooks/artwork/useFormItems";
import { useKeyboardSave } from "@pod/hooks/useKeyboardShortcuts";
import { ArtworkCreationRequest, modifyArtwork } from "@pod/services/artwork";
import { IArtwork, type IBasicArtwork } from "@pod/types/artwork";
import createArtworkImage from "@pod/utils/artwork/createArtworkImage";
import { blobToBase64 } from "@pod/utils/file";
import { SaveOutlined } from "@ant-design/icons";
import { PencilSquareIcon } from "@heroicons/react/24/outline";
import { useToggle } from "ahooks";
import { App, Button, Space } from "antd";
import { NotificationInstance } from "antd/lib/notification/interface";
import clsx from "clsx";
import { cloneDeep } from "lodash";
import { memo, useRef, useState } from "react";
import { useLocation, useNavigate } from "@pod/routing/navigation";
import ArtworkForm from "../artwork-form";
import { EngineControl } from "../engine-control";

export default function Header({ onSaved }: { onSaved?: (artwork: IBasicArtwork) => void }) {
  return (
    <EditorHeader className="grid! grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-x-2">
      <div className="min-w-0 justify-self-start">
        <HeaderLeft />
      </div>
      <div className="justify-self-center">
        <EngineControl />
      </div>
      <div className="min-w-0 justify-self-end">
        <HeaderRight onSaved={onSaved} />
      </div>
    </EditorHeader>
  );
}

const HeaderLeft = memo(() => {
  const editorT = useEditorT();

  const api = useEditorApi();
  const { editDocument } = useEditorActions();
  const artwork = useEditor(
    useShallow(
      (state) =>
        state.artwork && {
          name: state.artwork.name,
          width: state.artwork.width,
          high: state.artwork.high,
        },
    ),
  );
  const [modalOpen, { toggle: toggleModal }] = useToggle();
  // ArtworkForm edits its input object; keep that draft isolated from Zustand.
  const [formArtwork, setFormArtwork] = useState<IArtwork | null>(null);
  function openForm() {
    const live = api.getState().artwork;
    if (!live) return;
    setFormArtwork(cloneDeep(live));
    toggleModal();
  }

  return (
    <>
      <Space className="min-w-0 max-w-full [&>.ant-space-item:first-child]:min-w-0 [&>.ant-space-item:first-child]:overflow-hidden">
        <div className={clsx(chrome.heading, "truncate")} title={artwork?.name}>
          {artwork?.name}
        </div>
        <div>{artwork ? `(${artwork.width}x${artwork.high})` : "(800x800)"}</div>
        <Button
          type={"link"}
          style={{ padding: 0 }}
          onClick={openForm}
          aria-label={editorT("编辑设计")}
        >
          <PencilSquareIcon className="size-4 shrink-0" aria-hidden="true" />
        </Button>
      </Space>

      <ArtworkForm
        open={modalOpen}
        artwork={formArtwork}
        onCancel={toggleModal}
        onOk={(values) => {
          editDocument((draft) => {
            draft.name = values.name;
            draft.width = values.width;
            draft.high = values.high;
          });
          toggleModal();
        }}
      />
    </>
  );
});
HeaderLeft.displayName = "HeaderLeft";

const HeaderRight = ({ onSaved }: { onSaved?: (artwork: IBasicArtwork) => void }) => {
  const editorT = useEditorT();
  const engine = useArtworkEngine();

  const api = useEditorApi();
  const { markSaved } = useEditorActions();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  function closeEditor() {
    const campaignPath = pathname.startsWith("/campaigns/")
      ? pathname.split("/artworks/")[0]
      : null;
    navigate(campaignPath || "/artworks", { replace: true });
  }

  function handleCancel() {
    const { artwork, artworkJson } = api.getState();
    if (!hasArtworkChanged(artwork, artworkJson)) {
      closeEditor();
      return;
    }
    modal.confirm({
      title: editorT("您有未保存的修改，确定退出吗？"),
      okText: editorT("确定"),
      cancelText: editorT("取消"),
      onOk: () => closeEditor(),
    });
  }

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const { notification, modal } = App.useApp();

  async function handleSubmit(saveOnly = false) {
    // Read the latest immutable document at click/keyboard time, then keep
    // that exact version for asynchronous export and save.
    const artwork = api.getState().artwork;
    if (submittingRef.current || !artwork || !validateArtwork(artwork, notification, editorT)) {
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    const savedJson = JSON.stringify(artwork);
    try {
      // 构建待提交的数据
      const data: ArtworkCreationRequest = cloneDeep(artwork);

      // 内容变化后生成预览图
      const layers = cloneDeep(artwork.templates[0].layers);
      const builder = new LayerFormBuilder(
        layers,
        window.phpData?.currency_symbol || artwork.templates[0]?.currency_symbol || "$",
        artwork.clipart_categories,
        false,
        undefined,
        undefined,
        undefined,
      );
      const formGroups = await builder.build();

      const blob = await createArtworkImage({
        artwork,
        layers,
        formGroups,
        createThumbnail: true,
        quality: 0.8,
        engine,
      });
      data.preview_image = await blobToBase64(blob.original);
      // 缩略图
      data.thumb_image = await blobToBase64(blob.thumbnail!);

      // 删除此字段
      if ("clipart_categories" in data) {
        delete data.clipart_categories;
      }

      const res = await modifyArtwork(data);
      if (res.data) {
        // 成功提示
        notification.success({
          title: editorT("设计已保存"),
        });

        markSaved(savedJson);
        onSaved?.(res.data);
        // Do not discard edits made while resources and the preview image
        // were being exported and uploaded.
        const changedDuringSave = JSON.stringify(api.getState().artwork) !== savedJson;
        if (!saveOnly && !changedDuringSave) closeEditor();
        else if (!saveOnly && changedDuringSave)
          notification.warning({
            title: editorT("保存期间有新的修改，请确认后再次保存"),
          });
      }
    } catch (e) {
      notification.error({
        title: editorT("保存失败"),
        description: e?.toString(),
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  /**
   * 支持按键保存
   */
  useKeyboardSave(() => handleSubmit(true));

  const saveOnlyButton = (
    <Button
      loading={submitting}
      icon={<SaveOutlined />}
      className="hover:bg-[var(--color-primary)]! hover:text-white!"
      onClick={() => handleSubmit(true)}
    >
      {editorT("仅保存")}
    </Button>
  );

  return (
    <Space>
      <Button type={"text"} onClick={handleCancel}>
        {editorT("取消")}
      </Button>
      <DropdownButton
        text={editorT("保存&关闭")}
        loading={submitting}
        dropdownContent={saveOnlyButton}
        onClick={() => handleSubmit()}
      />
    </Space>
  );
};

/**
 * 校验数据
 */
function validateArtwork(
  artwork: IArtwork,
  notification: NotificationInstance,
  editorT: ReturnType<typeof useEditorT>,
): boolean {
  for (const template of artwork.templates) {
    for (const layer of template.layers) {
      const { property } = layer;

      const message = (
        <div>
          {editorT("模板 -")} {template.name}:<br />
          {layer.title}:
        </div>
      );

      switch (layer.type) {
        case LayerType.IMAGE:
          switch (property.individuation_image?.option) {
            case ImageLayerOption.CLIPART:
              if (!property.clipart?.category?.valueCategoryId) {
                notification.warning({
                  message,
                  description: editorT("- 请选择一个剪贴画类别"),
                });
                return false;
              }
              break;
            case ImageLayerOption.CLIPART_GROUP:
              if (!property.clipartGroup?.group?.valueCategoryId) {
                notification.warning({
                  message,
                  description: editorT("- 请选择一个剪贴画组类别"),
                });
                return false;
              }
              break;
            case ImageLayerOption.MAP:
              if (property.map?.allowChangeStyle && !property.map.styleCategoryId) {
                notification.warning({
                  message,
                  description: editorT("- 请选择一个地图样式类别"),
                });
                return false;
              }
              break;
            case ImageLayerOption.IMAGE_TEXT:
              if (!property.imageText?.clipartCategoryId) {
                notification.warning({
                  message,
                  description: editorT("- 请选择一个剪贴画类别"),
                });
                return false;
              }
              break;
            case ImageLayerOption.SHARE_LAYER:
              if (!property.anotherLayer?.layer) {
                notification.warning({
                  message,
                  description: editorT("- 请选择一个共享的图层"),
                });
                return false;
              }
          }
          break;
        case LayerType.TEXT:
        case LayerType.PARAGRAPH:
          const p =
            layer.type === LayerType.TEXT
              ? property.individuation_text
              : property.individuation_paragraph;
          if (
            p?.inputColorChangeOn &&
            !property.individuation_text?.inputMaterialChangeOn &&
            p.colorOption === ColorOption.COLOR_CATEGORY
          ) {
            if (!p.colorSelectCategory?.value) {
              notification.warning({
                message,
                description: editorT("- 请选择一个颜色类别"),
              });
              return false;
            }
          }
          if (
            p?.inputColorChangeOn &&
            !property.individuation_text?.inputMaterialChangeOn &&
            p.colorOption === ColorOption.MULTICOLOR_CATEGORY
          ) {
            if (!property.individuation_text?.multicolorSelectCategory?.value) {
              notification.warning({
                message,
                description: editorT("- 请选择一个彩色类别"),
              });
              return false;
            }
          }
          const craft = property.individuation_text;
          if (
            layer.type === LayerType.TEXT &&
            craft?.option === 1 &&
            craft?.inputMaterialChangeOn &&
            !craft.materialSelectCategory?.value
          ) {
            notification.warning({ message, description: editorT("请选择材质类别") });
            return false;
          }
          if (p?.inputFontChangeOn) {
            if (!p.fontSelectCategory?.value) {
              notification.warning({
                message,
                description: editorT("- 请选择一个字体类别"),
              });
              return false;
            }
          }

          if (property.base_text?.option === 2 && !property.anotherLayer?.layer) {
            notification.warning({
              message,
              description: editorT("- 请选择一个共享的图层"),
            });
            return false;
          }
          break;
        case LayerType.COLOR:
          if (property.base_color?.option === 1 && property.base_color.colorOption === 1) {
            if (!property.base_color.colorSelectCategory?.value) {
              notification.warning({
                message,
                description: editorT("- 请选择一个颜色类别"),
              });
              return false;
            }
          }
          break;
        case LayerType.OPTION:
          if (!property.base_option?.category?.value) {
            notification.warning({
              message,
              description: editorT("- 请选择一个附加选项类别"),
            });
            return false;
          }
          break;
        case LayerType.PRODUCT:
          if (!property.base_product?.category?.value) {
            notification.warning({
              message,
              description: editorT("- 请选择一个附加商品类别"),
            });
            return false;
          }
          break;
        case LayerType.CALENDAR:
          if (property.calendar?.inputColorChangeOn && property.calendar.colorOption === 1) {
            if (!property.calendar.colorSelectCategory?.value) {
              notification.warning({
                message,
                description: editorT("- 请选择一个颜色类别"),
              });
              return false;
            }
          }
          if (property.calendar?.inputFontChangeOn) {
            if (!property.calendar.fontSelectCategory?.value) {
              notification.warning({
                message,
                description: editorT("- 请选择一个字体类别"),
              });
              return false;
            }
          }
          // 检查当选择共享模式时是否选择了共享图层
          if (property.calendar?.option === 2 && !property.anotherLayer?.layer) {
            notification.warning({
              message,
              description: editorT("- 请选择一个共享的日历图层"),
            });
            return false;
          }
          break;

        case LayerType.NEON:
          if (property.neon?.inputFontChangeOn) {
            if (!property.neon.fontCategory) {
              notification.warning({
                message,
                description: editorT("- 请选择一个字体类别"),
              });
              return false;
            }
          }
      }

      if (
        property.condition?.layer?.value &&
        !property.condition.layer.valueTargetIds?.length &&
        property.condition?.type !== 2
      ) {
        // 图层共享的不管
        // 1.图片
        if (
          layer.type === LayerType.IMAGE &&
          property.individuation_image?.option === ImageLayerOption.SHARE_LAYER
        ) {
          continue;
        }
        // 2.文本
        else if (layer.type === LayerType.TEXT && property.base_text?.option === 2) {
          continue;
        }

        notification.warning({
          message,
          description: editorT("- 请至少选择一个条件设置的选项"),
        });
        return false;
      }
    }
  }

  return true;
}

/**
 * 判断是否被编辑过
 */
function hasArtworkChanged(artwork: IArtwork | null, artworkJson: string | null) {
  return artwork && artworkJson && JSON.stringify(artwork) !== artworkJson;
}
