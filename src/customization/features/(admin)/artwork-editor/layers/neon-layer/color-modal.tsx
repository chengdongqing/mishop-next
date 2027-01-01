import { spectrumOptionName } from "@pod/layers/neon/spectrum";
import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit } from "../use-layer-edit";
import { NeonLayer } from "@pod/layers";
import { BaseImageProps } from "@pod/features/(admin)/artwork-editor/layers/image-group";
import { IArtworkLayerProperty } from "@pod/types/artwork";
import { generateId } from "@pod/utils/common";
import { CheckOutlined, CloseOutlined, ImportOutlined, PlusOutlined } from "@ant-design/icons";
import { DndContext, DragEndEvent } from "@dnd-kit/core";
import { restrictToVerticalAxis, restrictToWindowEdges } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  App,
  Button,
  Checkbox,
  ColorPicker,
  ConfigProvider,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Popover,
  Space,
} from "antd";
import { FormEvent, ReactNode, startTransition, useMemo, useOptimistic, useState } from "react";

export default function ColorModal({
  neon,
  open,
  onClose,
}: {
  neon: IArtworkLayerProperty["neon"];
  open?: boolean;
  onClose: () => void;
}) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const colors = neon.colors!;

  return (
    <ConfigProvider theme={{ token: { colorPrimary: "#be4900" } }}>
      <Modal
        title={editorT("设置效果")}
        width={500}
        open={open}
        onCancel={onClose}
        mask={{ closable: false }}
        footer={null}
        styles={{
          body: { marginTop: 20 },
        }}
      >
        <CreateForm
          colors={colors}
          onAdd={(color) => {
            editLayerDraft((draft) => {
              const neon = draft.property.neon!;
              const colors = neon.colors!;
              const index = colors.findIndex((c) => c.id === color.id);
              if (index === -1) {
                colors.push(color);
              } else {
                colors.splice(index, 1);

                // 删除可能存在的价格
                if (neon.colorPriceMap) {
                  delete neon.colorPriceMap[color.id];
                }
              }
            });
          }}
        />
        <ColorList neon={neon} />
      </Modal>
    </ConfigProvider>
  );
}

function CreateForm({
  colors,
  onAdd,
}: {
  colors: BaseImageProps<number>[];
  onAdd: (color: BaseImageProps<number>) => void;
}) {
  const editorT = useEditorT();

  const [name, setName] = useState("");
  const [color, setColor] = useState("");

  const { notification } = App.useApp();

  function handleCreate(e: FormEvent) {
    e.preventDefault();

    if (!name) {
      notification.warning({
        title: editorT("请输入名称"),
      });
      return;
    }
    if (!color) {
      notification.warning({
        title: editorT("请选择色值"),
      });
      return;
    }

    onAdd({
      id: generateId(),
      color,
      name,
    });

    resetForm();
  }

  function resetForm() {
    setName("");
    setColor("");
  }

  return (
    <form className={"mb-8 flex gap-3 align-middle"} onSubmit={handleCreate}>
      <Input
        value={name}
        size={"middle"}
        placeholder={editorT("请输入名称")}
        onChange={(e) => setName(e.target.value)}
        suffix={
          <ColorPicker
            onChangeComplete={(color) => {
              const value = color.toHexString();
              setColor(value);
            }}
          >
            <div
              className={
                "h-8 w-8 cursor-pointer rounded-md border-1 border-[#d6d6d6] bg-[url('/pod-assets/transparent.png')] bg-repeat"
              }
            >
              <div
                className={"h-full w-full"}
                style={{
                  backgroundColor: color,
                }}
              />
            </div>
          </ColorPicker>
        }
      />
      <Button ghost size={"middle"} type={"primary"} htmlType="submit" icon={<PlusOutlined />}>
        {editorT("添加")}
      </Button>
      <Popover trigger={"click"} content={<BuiltinColorSelect colors={colors} onChange={onAdd} />}>
        <Button size={"middle"} type={"primary"} icon={<ImportOutlined />}>
          {editorT("选择预设")}
        </Button>
      </Popover>
    </form>
  );
}

function BuiltinColorSelect({
  colors,
  onChange,
}: {
  colors: BaseImageProps<number>[];
  onChange: (color: BaseImageProps<number>) => void;
}) {
  const editorT = useEditorT();

  const { notification } = App.useApp();

  const selectedIds = useMemo(() => {
    return colors.map((item) => item.id);
  }, [colors]);

  return (
    <div className={"max-h-[300px] overflow-y-auto"}>
      <Space orientation={"vertical"}>
        {NeonLayer.Colors.map((color) => (
          <ColorSelectItem
            key={color.id}
            color={color}
            selectedIds={selectedIds}
            onToggle={(checked) => {
              if (colors.length <= 1 && !checked) {
                notification.warning({
                  title: editorT("请至少保留1种效果"),
                });
                return;
              }

              onChange(color);
            }}
          />
        ))}
      </Space>
    </div>
  );
}

function ColorSelectItem({
  color,
  selectedIds,
  onToggle,
}: {
  color: BaseImageProps<number>;
  selectedIds: number[];
  onToggle: (checked: boolean) => void;
}) {
  const [checked, setChecked] = useOptimistic(selectedIds.includes(color.id));

  return (
    <Checkbox
      value={color.id}
      checked={checked}
      onChange={(e) => {
        startTransition(() => {
          setChecked(!checked);
          onToggle(e.target.checked);
        });
      }}
      style={{ display: "flex", alignItems: "center" }}
    >
      <div className={"ml-4 flex items-center gap-2 !text-black select-none"}>
        {color.color ? (
          <span
            className={"block h-7 w-7 rounded-sm shadow-[0_3.2px_9.6px_rgba(0,0,0,0.1)]"}
            style={{ background: color.color }}
          />
        ) : (
          <img src={color.thumb_image_url} alt={""} className={"h-7 w-7 rounded-sm"} />
        )}
        {spectrumOptionName(color)}
      </div>
    </Checkbox>
  );
}

function ColorList({ neon }: { neon: IArtworkLayerProperty["neon"] }) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const colors = neon.colors!;
  const { notification } = App.useApp();

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (over && active.id !== over?.id) {
      const fromIndex = colors.findIndex((item) => item.id === active.id);
      const toIndex = colors.findIndex((item) => item.id === over.id);
      editLayerDraft((draft) => {
        draft.property.neon!.colors = arrayMove(draft.property.neon!.colors!, fromIndex, toIndex);
      });
    }
  }

  return (
    <ul className={"max-h-[60vh] overflow-y-auto"}>
      <DndContext
        onDragEnd={handleDragEnd}
        modifiers={[restrictToVerticalAxis, restrictToWindowEdges]}
      >
        <SortableContext items={colors} strategy={verticalListSortingStrategy}>
          {colors.length ? (
            colors.map((color, index) => (
              <OptionItem
                key={color.id}
                option={color}
                onRemove={() => {
                  if (colors.length > 1) {
                    editLayerDraft((draft) => {
                      const neon = draft.property.neon!;
                      const colors = neon.colors!;
                      colors.splice(index, 1);

                      // 删除可能存在的价格
                      if (neon.colorPriceMap) {
                        delete neon.colorPriceMap[color.id];
                      }
                    });
                  } else {
                    notification.warning({
                      title: editorT("请至少保留1种效果"),
                    });
                  }
                }}
              >
                <div className="flex w-full pr-10 pl-2">
                  <Space orientation={"vertical"} className={"overflow-hidden"}>
                    <OptionName option={color} />
                    <OptionColor option={color} />
                  </Space>
                </div>
              </OptionItem>
            ))
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
          )}
        </SortableContext>
      </DndContext>
    </ul>
  );
}

function OptionItem({
  children,
  option,
  onRemove,
}: {
  children: ReactNode;
  option: BaseImageProps<number>;
  onRemove: () => void;
}) {
  const editorT = useEditorT();

  const id = option.id;
  const { listeners, setNodeRef, transform, transition, active } = useSortable({
    id,
  });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    zIndex: id === active?.id ? 1 : 0,
  };

  const [isOpen, setIsOpen] = useState(false);

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`group ${isOpen ? "bg-[#f1f1f1]" : ""} mb-3 flex rounded-lg p-1 align-middle select-none hover:bg-[#f1f1f1]`}
    >
      {children}
      {/* 承载拖拽排序的元素 */}
      <div {...listeners} className="!absolute top-0 left-0 h-full w-full cursor-move" />
      {/* 删除按钮 */}
      <Popconfirm title={editorT("确定删除吗?")} onOpenChange={setIsOpen} onConfirm={onRemove}>
        <button
          type="button"
          aria-label={editorT("删除效果")}
          className="!absolute top-0 right-0 cursor-pointer p-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        >
          <CloseOutlined />
        </button>
      </Popconfirm>
    </li>
  );
}

function OptionName({ option }: { option: BaseImageProps<number> }) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const name = option.name;
  const displayName = spectrumOptionName(option);
  const [isOpen, setIsOpen] = useState(false);
  const [currentName, setCurrentName] = useState(name);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();

    editLayerDraft((draft) => {
      const item = draft.property.neon?.colors?.find((c) => c.id === option.id);
      if (item) item.name = currentName;
    });
    setIsOpen(false);
  }

  const editForm = (
    <form onSubmit={handleSubmit}>
      <Space orientation={"vertical"}>
        <Input.TextArea
          required
          value={currentName}
          placeholder={editorT("名称")}
          autoSize={{ minRows: 2 }}
          style={{ width: "200px" }}
          onChange={(e) => setCurrentName(e.target.value)}
        />
        <Space>
          <Button size={"middle"} type={"primary"} htmlType={"submit"} icon={<CheckOutlined />} />
          <Button size={"middle"} icon={<CloseOutlined />} onClick={() => setIsOpen(false)} />
        </Space>
      </Space>
    </form>
  );

  return (
    <div className="flex overflow-hidden">
      <Popover open={isOpen} trigger={"click"} onOpenChange={setIsOpen} content={editForm}>
        <div
          className="z-1 min-h-[16px] min-w-[16px] cursor-pointer border-b-[1px] border-dashed border-[#428bca] leading-[1.2] text-ellipsis text-[#428bca]"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.click();
            }
          }}
          onClick={() => {
            setCurrentName(name);
            setIsOpen(true);
          }}
        >
          {displayName || "--"}
        </div>
      </Popover>
    </div>
  );
}

function OptionColor({ option }: { option: BaseImageProps<number> }) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const { color } = option;

  return (
    <Space className="z-1">
      {color && color.startsWith("#") ? (
        <ColorPicker
          value={color}
          onChangeComplete={(color) => {
            editLayerDraft((draft) => {
              const item = draft.property.neon?.colors?.find((c) => c.id === option.id);
              if (item) item.color = color.toHexString();
            });
          }}
        >
          <div
            className={
              "h-8 w-8 cursor-pointer overflow-hidden rounded-sm bg-[url('/pod-assets/transparent.png')] bg-repeat shadow-[0_3.2px_9.6px_rgba(0,0,0,0.1)]"
            }
          >
            <div className="h-full w-full" style={{ background: color }} />
          </div>
        </ColorPicker>
      ) : (
        <div
          className={"h-8 w-8 overflow-hidden rounded-sm shadow-[0_3.2px_9.6px_rgba(0,0,0,0.1)]"}
        >
          {color ? (
            <div className="h-full w-full" style={{ background: color }} />
          ) : (
            <img src={option.thumb_image_url} className={"h-full w-full"} alt={""} />
          )}
        </div>
      )}
      <div className="text-[12px] text-ellipsis text-[#6c757d]">
        {color && color.startsWith("#") ? color : editorT("#动态效果#")}
      </div>
    </Space>
  );
}
