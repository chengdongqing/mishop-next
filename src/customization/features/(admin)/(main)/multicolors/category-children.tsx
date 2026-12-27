import { useAdminT } from "@/i18n/admin/client";
import { ResourceChildrenPanel } from "@pod/components";
import { ResourceType } from "@pod/enums/resource";
import { createResourceRelation, modifyRelationResource } from "@pod/services/common";
import { IResource } from "@pod/types/resource";
import { MinusOutlined, PlusCircleFilled, PlusOutlined } from "@ant-design/icons";
import { DndContext, DragEndEvent } from "@dnd-kit/core";
import { restrictToVerticalAxis, restrictToWindowEdges } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button, ColorPicker, Input, Popover, Space } from "antd";
import classNames from "classnames";
import {
  CSSProperties,
  FormEvent,
  startTransition,
  useMemo,
  useOptimistic,
  useState,
  useTransition,
} from "react";

const { OptionItem, useResourceOptions } = ResourceChildrenPanel;

export default function CategoryChildren({ categoryId }: { categoryId: number | null }) {
  const t = useAdminT();
  const { data, loading, refresh, mutate } = useResourceOptions(
    ResourceType.MULTICOLOR,
    categoryId,
  );
  const options = data?.rows || [];

  function handleChange(index: number, newValues: IResource) {
    options[index] = newValues;
    mutate({
      rows: Array.from(options),
      total: data?.total || 0,
    });
  }

  if (!categoryId) {
    return null;
  }

  return (
    <ResourceChildrenPanel
      title={t("nativeLibrary.multicolor")}
      extra={<CreateForm categoryId={categoryId} onChange={refresh} />}
      options={options}
      loading={loading}
      initialLoading={loading && data === undefined}
      renderItem={(item, index) => (
        <ColorOptionItem
          key={item.id}
          option={item}
          onRemove={refresh}
          onChange={(newValues) => {
            handleChange(index, newValues);
          }}
        />
      )}
      onChange={(newOptions) => {
        mutate({
          rows: newOptions,
          total: data?.total || 0,
        });
      }}
    />
  );
}

function CreateForm({ categoryId, onChange }: { categoryId: number; onChange: () => void }) {
  const t = useAdminT();
  const [name, setName] = useState("");
  const [colors, setColors] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (isPending) return;

    startTransition(async () => {
      try {
        await createResourceRelation({
          relation_id: categoryId!,
          type: ResourceType.MULTICOLOR,
          name,
          color: colors.join(","),
        });

        resetForm();
        onChange();
      } catch (e) {
        console.error(t("nativeLibrary.createFailed"), e);
      }
    });
  }

  function resetForm() {
    setName("");
    setColors([]);
  }

  return (
    <form className={"mb-4 flex flex-wrap items-center gap-2"} onSubmit={handleCreate}>
      <div className="min-w-0 flex-[1_1_130px]">
        <Input
          required
          value={name}
          size={"middle"}
          placeholder={t("nativeLibrary.enterName")}
          onChange={(e) => setName(e.target.value)}
          suffix={<ColorListPopover colors={colors} bordered onChange={setColors} />}
        />
      </div>
      <Button
        ghost
        size={"middle"}
        type={"primary"}
        htmlType="submit"
        icon={<PlusOutlined />}
        loading={isPending}
      >
        {t("nativeLibrary.add")}
      </Button>
    </form>
  );
}

function ColorListPopover({
  colors,
  bordered,
  onChange,
}: {
  colors: string[];
  bordered?: boolean;
  onChange: (colors: string[]) => void;
}) {
  const t = useAdminT();
  const addButton = (
    <Button
      ghost
      size={"small"}
      type={"primary"}
      icon={<PlusCircleFilled />}
      disabled={colors.length >= 7}
      htmlType="button"
      className={"my-4 w-full py-6!"}
      onClick={() => {
        onChange(colors.concat(["#ffffff"]));
      }}
    >
      {t("nativeLibrary.addColor")}
    </Button>
  );

  const colorItems = useMemo(() => {
    return colors.map((color, i) => ({
      id: i,
      color,
    }));
  }, [colors]);

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (over && active.id !== over?.id) {
      const fromIndex = colors.findIndex((_, index) => index === active.id);
      const toIndex = colors.findIndex((_, index) => index === over.id);
      const newColors = arrayMove(colors, fromIndex, toIndex);
      onChange(newColors);
    }
  }

  const colorList = (
    <div className={"w-[min(300px,calc(100vw-48px))]"}>
      <div className={"mb-4 text-2xl font-bold"}>{t("nativeLibrary.colors")}</div>
      <div className={"mb-4"}>
        <DndContext
          modifiers={[restrictToVerticalAxis, restrictToWindowEdges]}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={colorItems} strategy={verticalListSortingStrategy}>
            {colors.map((color, i) => (
              <ColorListItem
                key={i}
                id={i}
                color={color}
                onColorChange={(color) => {
                  onChange(colors.map((previous, index) => (index === i ? color : previous)));
                }}
                onRemove={() => {
                  onChange(colors.filter((_, index) => index !== i));
                }}
              />
            ))}
          </SortableContext>
        </DndContext>
      </div>

      {addButton}
    </div>
  );

  return (
    <Popover trigger="click" placement="bottom" content={colorList}>
      <button
        type="button"
        aria-label={t("nativeLibrary.colors")}
        className={classNames(
          "flex h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md bg-[url('/pod-assets/transparent.png')] bg-repeat",
          !bordered && "shadow-[0_3.2px_9.6px_rgba(0,0,0,0.1)]",
          bordered && "border-1 border-[#d6d6d6]",
        )}
      >
        {colors.map((color, i) => (
          <span
            key={i}
            className={"flex-1"}
            style={{
              backgroundColor: color,
            }}
          />
        ))}
      </button>
    </Popover>
  );
}

function ColorListItem({
  id,
  color,
  onColorChange,
  onRemove,
}: {
  id: number;
  color: string;
  onColorChange: (color: string) => void;
  onRemove: () => void;
}) {
  const t = useAdminT();
  const { listeners, setNodeRef, transform, transition, active } = useSortable({
    id,
    animateLayoutChanges: () => false,
  });
  const style: CSSProperties = {
    transition,
    transform: CSS.Translate.toString(transform),
    zIndex: id === active?.id ? 1 : 0,
  };

  return (
    <div
      className="relative my-2 flex items-center"
      data-color-list-row
      ref={setNodeRef}
      style={style}
    >
      <div
        className="!absolute inset-y-0 start-0 z-1 w-3/5 cursor-move"
        data-color-drag-handle
        {...listeners}
      />
      <span>{t("nativeLibrary.numberedColor", { n: id + 1 })}</span>
      <span className={"flex-1 text-center"}>{color}</span>
      <ColorPicker
        value={color}
        onChangeComplete={(color) => {
          onColorChange(color.cleared ? "" : color.toHexString());
        }}
      >
        <span
          className={
            "mr-10 inline-block h-[18px] w-[18px] cursor-pointer rounded-md border-1 border-[#d6d6d6]"
          }
          style={{
            backgroundColor: color,
          }}
        />
      </ColorPicker>
      <Button size={"small"} icon={<MinusOutlined />} onClick={onRemove} />
    </div>
  );
}

function ColorOptionItem({
  option,
  onRemove,
  onChange,
}: {
  option: IResource;
  onRemove: () => void;
  onChange: (newValues: IResource) => void;
}) {
  return (
    <OptionItem option={option} onRemove={onRemove}>
      <div className="flex w-full pr-10 pl-2">
        <Space direction={"vertical"} className={"overflow-hidden"}>
          <OptionItem.Name option={option} onChange={onChange} />
          <OptionColor option={option} onChange={onChange} />
        </Space>
      </div>
    </OptionItem>
  );
}

function OptionColor({
  option,
  onChange,
}: {
  option: IResource;
  onChange: (newValues: IResource) => void;
}) {
  const t = useAdminT();
  const [colors, setColors] = useOptimistic(option.color ? option.color.split(",") : []);
  const colorsStr = colors.join(",");

  function handleChange(colors: string[]) {
    startTransition(async () => {
      setColors(colors);

      const colorsStr = colors.join(",");
      try {
        await modifyRelationResource({
          ...option,
          order: undefined,
          color: colorsStr,
        });
        onChange({
          ...option,
          color: colorsStr,
        });
      } catch (e) {
        console.error(t("nativeLibrary.changeColorFailed"), e);
      }
    });
  }

  return (
    <div className="z-1 flex gap-x-3.5">
      <ColorListPopover colors={colors} onChange={handleChange} />
      <div className="text-[12px] text-ellipsis text-[#6c757d]" title={colorsStr}>
        {colorsStr}
      </div>
    </div>
  );
}
