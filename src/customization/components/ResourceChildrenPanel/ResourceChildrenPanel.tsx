import AdminSkeleton from "@/components/admin/admin-skeleton";
import { useAdminT } from "@/i18n/admin/client";
import { ResourceType } from "@pod/enums/resource";
import {
  deleteRelationResource,
  fetchRelationResource,
  modifyRelationResource,
  orderRelationResource,
  uploadFile,
} from "@pod/services/common";
import { IResource } from "@pod/types/resource";
import { AcceptedImageFormats } from "@pod/utils/file";
import { CheckOutlined, CloseOutlined, Loading3QuartersOutlined } from "@ant-design/icons";
import { DndContext, DragEndEvent } from "@dnd-kit/core";
import { restrictToVerticalAxis, restrictToWindowEdges } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useRequest } from "ahooks";
import {
  Button,
  ColorPicker,
  Input,
  Popconfirm,
  Popover,
  Space,
  Spin,
  Tooltip,
  Typography,
  Upload,
} from "antd";
import {
  FormEvent,
  ReactNode,
  startTransition,
  useOptimistic,
  useState,
  useTransition,
} from "react";

interface AssetChildrenPanelProps {
  title: string;
  extra?: ReactNode;
  options: IResource[];
  loading: boolean;
  initialLoading?: boolean;
  renderItem: (item: IResource, index: number) => ReactNode;
  onChange: (newOptions: IResource[]) => void;
}

export function ResourceChildrenPanel(props: AssetChildrenPanelProps) {
  return (
    <div
      className="flex min-h-0 min-w-0 max-w-full flex-[1_1_auto] flex-col [&>.ant-typography]:flex-[0_0_auto] [&>.ant-typography]:wrap-anywhere"
      data-resource-assets-panel
    >
      <Header
        title={props.title}
        count={props.loading && !props.options.length ? undefined : props.options.length}
      />
      <div className="mt-[12px] flex min-h-0 min-w-0 flex-[1_1_auto] flex-col overflow-auto rounded-[var(--pod-admin-radius,8px)] bg-[var(--pod-admin-subtle,var(--admin-subtle,#f5f5f5))] p-[12px]">
        {props.extra && (
          <div
            className="min-w-0 max-w-full flex-[0_0_auto]"
            inert={props.initialLoading ?? (props.loading && !props.options.length)}
          >
            {props.extra}
          </div>
        )}
        <div
          className="flex min-h-0 min-w-0 flex-[1_1_auto] flex-col overflow-auto"
          aria-busy={props.loading}
          inert={props.loading}
        >
          {props.loading && !props.options.length ? (
            <div className="min-h-0 min-w-0 flex-[1_1_auto] overflow-auto">
              <AdminSkeleton variant="layer" contentOnly />
            </div>
          ) : (
            <SortableOptionList {...props} />
          )}
        </div>
      </div>
    </div>
  );
}

function useResourceOptions(type: ResourceType, categoryId: number | null) {
  return useRequest(
    async () => {
      if (categoryId) {
        return (await fetchRelationResource(type, categoryId)).data;
      }
    },
    {
      refreshDeps: [categoryId],
    },
  );
}

function Header({ title, count }: { title: string; count?: number }) {
  return (
    <Typography.Title level={5}>
      {title}
      {count !== undefined ? `(${count})` : ""}
    </Typography.Title>
  );
}

function SortableOptionList({
  options: originalOptions,
  renderItem,
  onChange,
}: Pick<AssetChildrenPanelProps, "options" | "renderItem" | "onChange">) {
  const t = useAdminT();
  const [options, setOptions] = useOptimistic(originalOptions || []);

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (over && active.id !== over?.id) {
      startTransition(async () => {
        const fromIndex = options.findIndex((item) => item.id === active.id);
        const toIndex = options.findIndex((item) => item.id === over.id);
        const sortedList = arrayMove(options, fromIndex, toIndex);
        setOptions(sortedList);

        const ids = sortedList.map((item) => item.id).join(",");
        try {
          await orderRelationResource(ids);
          onChange(sortedList);
        } catch (e) {
          console.error(t("nativeLibrary.sortFailed"), e);
        }
      });
    }
  }

  return (
    <ul
      className="min-h-[100px] min-w-0 max-w-full flex-[1_1_auto] overflow-auto [&>div]:relative [&>div]:min-w-0 [&>div]:max-w-full [&>li]:relative [&>li]:min-w-0 [&>li]:max-w-full"
      data-resource-assets-scroll
    >
      <DndContext
        onDragEnd={handleDragEnd}
        modifiers={[restrictToVerticalAxis, restrictToWindowEdges]}
      >
        <SortableContext items={options} strategy={verticalListSortingStrategy}>
          {options.map((item, index) => renderItem(item, index))}
        </SortableContext>
      </DndContext>
    </ul>
  );
}

function OptionItem({
  children,
  option,
  onRemove,
  remove,
}: {
  children: ReactNode;
  option: IResource;
  onRemove: () => void;
  remove?: (id: number) => Promise<unknown>;
}) {
  const t = useAdminT();
  const id = option.id;
  const { listeners, setNodeRef, transform, transition, active } = useSortable({
    id,
  });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    zIndex: id === active?.id ? 1 : 0,
  };

  async function handleRemove() {
    await (remove ? remove(id) : deleteRelationResource(id));
    onRemove();
  }

  const [isOpen, setIsOpen] = useState(false);

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`group ${isOpen ? "bg-white" : ""} relative mb-3 flex min-w-0 max-w-full rounded-lg p-1 align-middle select-none hover:bg-white`}
    >
      {children}
      {/* 承载拖拽排序的元素 */}
      <div {...listeners} className="!absolute inset-0 cursor-move" />
      {/* 删除按钮 */}
      <Popconfirm
        title={t("nativeLibrary.deleteConfirm")}
        onOpenChange={setIsOpen}
        onConfirm={handleRemove}
      >
        <button
          type="button"
          aria-label={t("common.delete")}
          className="invisible !absolute top-0 end-0 cursor-pointer p-2 group-hover:visible group-focus-within:visible"
        >
          <CloseOutlined />
        </button>
      </Popconfirm>
    </li>
  );
}

function OptionName({
  option,
  onChange,
}: {
  option: IResource;
  onChange: (newValues: IResource) => void;
}) {
  const t = useAdminT();
  const name = option.name;
  const [isOpen, setIsOpen] = useState(false);
  const [currentName, setCurrentName] = useState(name);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: FormEvent) {
    e.preventDefault();

    startTransition(async () => {
      const name = currentName.trim();

      try {
        await modifyRelationResource({
          ...option,
          order: undefined,
          name,
        });

        setIsOpen(false);
        onChange({
          ...option,
          name,
        });
      } catch (e) {
        console.error(t("nativeLibrary.renameFailed"), e);
      }
    });
  }

  const editForm = (
    <form onSubmit={handleSubmit}>
      <Space orientation={"vertical"}>
        <Input.TextArea
          required
          value={currentName}
          placeholder={t("common.name")}
          autoSize={{ minRows: 2 }}
          style={{ width: "200px" }}
          onChange={(e) => setCurrentName(e.target.value)}
        />
        <Space>
          <Button
            size={"middle"}
            type={"primary"}
            htmlType={"submit"}
            loading={isPending}
            aria-label={t("common.save")}
            icon={<CheckOutlined />}
          />
          <Button
            size={"middle"}
            disabled={isPending}
            aria-label={t("common.cancel")}
            icon={<CloseOutlined />}
            onClick={() => setIsOpen(false)}
          />
        </Space>
      </Space>
    </form>
  );

  return (
    <div className="flex min-w-0 max-w-full overflow-hidden">
      <Popover open={isOpen} trigger={"click"} onOpenChange={setIsOpen} content={editForm}>
        <div
          className="z-1 min-h-[16px] min-w-0 max-w-full cursor-pointer overflow-hidden whitespace-nowrap border-b-[1px] border-dashed border-[var(--pod-admin-action-text)] leading-[1.2] text-ellipsis text-[var(--pod-admin-action-text)]"
          role="button"
          title={name}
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
          {name || "--"}
        </div>
      </Popover>
    </div>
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
  const [color, setColor] = useOptimistic(option.color);

  function handleChange(color: string) {
    startTransition(async () => {
      setColor(color);
      try {
        await modifyRelationResource({
          ...option,
          order: undefined,
          color,
        });
        onChange({
          ...option,
          color,
        });
      } catch (e) {
        console.error(t("nativeLibrary.changeColorFailed"), e);
      }
    });
  }

  return (
    <Space className="z-1">
      <ColorPicker
        allowClear
        value={color}
        onChangeComplete={(color) => {
          handleChange(color.cleared ? "" : color.toHexString());
        }}
      >
        <div
          className={
            "h-8 w-8 cursor-pointer overflow-hidden rounded-sm bg-[url('/pod-assets/transparent.png')] bg-repeat shadow-[0_3.2px_9.6px_rgba(0,0,0,0.1)]"
          }
        >
          <div
            className="h-full w-full"
            style={{
              backgroundColor: color,
            }}
          />
        </div>
      </ColorPicker>
      <div className="text-[12px] text-ellipsis text-[#6c757d]">{color}</div>
    </Space>
  );
}

function ThumbnailImage({
  option,
  alsoImageUrl,
  onChange,
}: {
  option: IResource;
  alsoImageUrl?: boolean;
  onChange: (newValues: IResource) => void;
}) {
  const t = useAdminT();
  const [isPending, startTransition] = useTransition();
  const [imgUrl, setImgUrl] = useState(option.thumb_image_url);

  function handleUpload(file: File) {
    startTransition(async () => {
      try {
        // 上传图片
        const res = await uploadFile(file, undefined, "thumb");
        const data = res.data!;

        // 保存缩略图地址
        const newOption = (
          await modifyRelationResource({
            ...option,
            order: undefined,
            thumb_image: data.url,
            origin_image: alsoImageUrl ? data.fullurl : option.origin_image,
          })
        ).data;

        if (newOption) {
          setImgUrl(newOption.thumb_image_url);
          onChange({
            ...option,
            ...newOption,
          });
        }
      } catch (e) {
        console.error(t("nativeLibrary.thumbnailFailed"), e);
      }
    });
    return false;
  }

  return (
    <Spin spinning={isPending} indicator={<Loading3QuartersOutlined spin />}>
      <div className={"size-[55px]"}>
        <Upload showUploadList={false} accept={AcceptedImageFormats} beforeUpload={handleUpload}>
          <Tooltip
            title={t("nativeLibrary.thumbnail") + " · " + t("catalog.detailImageHint")}
            trigger={["hover", "focus"]}
            mouseEnterDelay={0.1}
          >
            <div
              data-action-label={t("nativeLibrary.change")}
              aria-description={t("catalog.detailImageHint")}
              className="relative z-1 flex size-[55px] cursor-pointer overflow-hidden rounded-[7px] bg-[url(/pod-assets/transparent.png)] bg-repeat before:invisible before:absolute! before:inset-0 before:z-1 before:flex before:size-full before:items-center before:justify-center before:bg-black/70 before:text-[12px] before:text-white before:content-[attr(data-action-label)] hover:before:visible focus-within:before:visible"
            >
              {imgUrl && (
                <img
                  src={imgUrl}
                  alt={t("nativeLibrary.thumbnail")}
                  className={"h-full w-full object-scale-down"}
                />
              )}
            </div>
          </Tooltip>
        </Upload>
      </div>
    </Spin>
  );
}

OptionItem.Name = OptionName;
OptionItem.Color = OptionColor;
OptionItem.ThumbnailImage = ThumbnailImage;
ResourceChildrenPanel.OptionItem = OptionItem;
ResourceChildrenPanel.useResourceOptions = useResourceOptions;
