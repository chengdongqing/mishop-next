import { EditorLabel } from "@/i18n/admin/editor-client";
import { useEditorT } from "@/i18n/admin/editor-client";
import { ImagePicker, LazyContainer } from "@pod/components";
import {
  selectLayers,
  useEditorActions,
  useEditorApi,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { LayerType } from "@pod/enums/layer";
import {
  AdditionalOptionLayer,
  CalendarLayer,
  ColorLayer,
  GroupLayer,
  ImageLayer,
  MusicLayer,
  NeonLayer,
  ParagraphLayer,
  TextLayer,
} from "@pod/layers";
import { AdditionalProductLayer } from "@pod/layers/additional-product/AdditionalProductLayer";
import { IArtwork, IArtworkImage, IArtworkLayer } from "@pod/types/artwork";
import { generateId } from "@pod/utils/common";
import { BgColorsOutlined } from "@ant-design/icons";
import { PhotoIcon, PlusIcon, DocumentTextIcon } from "@heroicons/react/24/outline";
import { useMemoizedFn, useToggle } from "ahooks";
import { Button, Dropdown, Space } from "antd";
import { nonResizableLayerTypes } from "../../artwork-canvas/utils";
import {
  AdditionalIcon,
  CalendarIcon,
  GroupIcon,
  LightIcon,
  MusicIcon,
  ParagraphIcon,
} from "@/components/icons/customization/layers";

export default function ActionGroup() {
  const editorT = useEditorT();

  const api = useEditorApi();
  const { editLayers, setSelection } = useEditorActions();

  function insertLayer(layer: IArtworkLayer, draft: IArtworkLayer[]) {
    // IDs are selector keys. Several uploaded images created in one timestamp
    // must not accidentally share a key or overwrite each other.
    while (draft.some((item) => item.id === layer.id || item.layer_id === layer.layer_id)) {
      layer.id = layer.layer_id = generateId();
    }
    draft.unshift(layer);
  }

  function addLayers(create: (artwork: IArtwork, draft: IArtworkLayer[]) => IArtworkLayer[]) {
    const state = api.getState();
    if (!state.artwork || state.currentTemplateId === null) return;
    const templateId = state.currentTemplateId;
    const artwork = state.artwork;
    let selected: number | undefined;
    editLayers((draft) => {
      const added = create(artwork, draft);
      selected = added.filter((layer) => !nonResizableLayerTypes.includes(layer.type)).at(-1)?.id;
    }, templateId);
    if (selected !== undefined) {
      setTimeout(() => {
        const live = api.getState();
        if (live.currentTemplateId !== templateId) return;
        if (selectLayers(live).some((layer) => layer.id === selected)) {
          setSelection({ currentLayerId: selected!, temporaryLayerGroup: [] });
        }
      });
    }
  }

  const [imagePickerOpen, { toggle: toggleImagePicker }] = useToggle();
  const confirmImage = useMemoizedFn((images: IArtworkImage[]) => {
    toggleImagePicker();
    addLayers((artwork, draft) =>
      images.map((image) => {
        const layer = new ImageLayer(artwork, draft).create(image);
        insertLayer(layer, draft);
        return layer;
      }),
    );
  });

  function handleActionClick(type: LayerType) {
    let layer: IArtworkLayer | null = null;
    addLayers((artwork, layers) => {
      switch (type) {
        case "text":
          layer = new TextLayer(artwork, layers).create();
          break;
        case "paragraph":
          layer = new ParagraphLayer(artwork, layers).create();
          break;
        case "color":
          layer = new ColorLayer(artwork, layers).create();
          break;
        case "option":
          layer = new AdditionalOptionLayer(artwork, layers).create();
          break;
        case "product":
          layer = new AdditionalProductLayer(artwork, layers).create();
          break;
        case "group":
          layer = new GroupLayer(artwork, layers).create();
          break;
        case "music":
          layer = new MusicLayer(artwork, layers).create();
          break;
        case "calendar":
          layer = new CalendarLayer(artwork, layers).create();
          break;
        case "neon":
          layer = new NeonLayer(artwork, layers).create();
          break;
      }
      if (!layer) return [];
      insertLayer(layer, layers);
      return [layer];
    });
    return layer;
  }

  return (
    <div className="pt-[20px] px-[10px] pb-[200px] text-center">
      <Space>
        <Button
          type={"primary"}
          icon={<PhotoIcon className="size-4 shrink-0" aria-hidden="true" />}
          onClick={toggleImagePicker}
        >
          {editorT("图片")}
        </Button>
        <Button
          icon={<DocumentTextIcon className="size-4 shrink-0" aria-hidden="true" />}
          onClick={() => handleActionClick(LayerType.TEXT)}
        >
          {editorT("文本")}
        </Button>
        <Dropdown
          menu={{
            items: getActions(handleActionClick),
          }}
        >
          <Button
            aria-label={editorT("新增其它图层")}
            icon={<PlusIcon className="size-4 shrink-0" aria-hidden="true" />}
          />
        </Dropdown>
      </Space>

      <LazyContainer open={imagePickerOpen}>
        <ImagePicker onCancel={toggleImagePicker} onSelect={confirmImage} />
      </LazyContainer>
    </div>
  );
}

function getActions(onClick: (type: LayerType) => IArtworkLayer | null) {
  return [
    {
      key: "group",
      label: (
        <Space>
          <GroupIcon />
          <EditorLabel phrase="组" />
        </Space>
      ),
      onClick() {
        onClick(LayerType.GROUP);
      },
    },
    {
      key: "paragraph",
      label: (
        <Space>
          <ParagraphIcon />
          <EditorLabel phrase="段落" />
        </Space>
      ),
      onClick() {
        onClick(LayerType.PARAGRAPH);
      },
    },
    {
      key: "color",
      label: (
        <Space>
          <BgColorsOutlined />
          <EditorLabel phrase="色板" />
        </Space>
      ),
      onClick() {
        onClick(LayerType.COLOR);
      },
    },
    {
      key: "music",
      label: (
        <Space>
          <MusicIcon />
          <EditorLabel phrase="音乐" />
        </Space>
      ),
      onClick() {
        onClick(LayerType.MUSIC);
      },
    },
    {
      key: "calendar",
      label: (
        <Space>
          <CalendarIcon />
          <EditorLabel phrase="日历" />
        </Space>
      ),
      onClick() {
        onClick(LayerType.CALENDAR);
      },
    },
    {
      key: "neon",
      label: (
        <Space>
          <LightIcon />
          <EditorLabel phrase="霓虹灯" />
        </Space>
      ),
      onClick() {
        onClick(LayerType.NEON);
      },
    },
    {
      key: "option",
      label: (
        <Space>
          <AdditionalIcon />
          <EditorLabel phrase="附加选项" />
        </Space>
      ),
      onClick() {
        onClick(LayerType.OPTION);
      },
    },
    {
      key: "product",
      label: (
        <Space>
          <AdditionalIcon />
          <EditorLabel phrase="附加商品" />
        </Space>
      ),
      onClick() {
        onClick(LayerType.PRODUCT);
      },
    },
  ];
}
