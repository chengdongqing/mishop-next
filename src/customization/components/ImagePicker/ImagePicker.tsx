import { useAdminT } from "@/i18n/admin/client";
import Pagination, { type PaginationProps } from "@/components/ui/pagination";
import { AdminSubmitSearch } from "@/components/admin/search-icon";
import { notification } from "@pod/utils/notification";
import { ParamsType, useTable } from "@pod/hooks/useTable";
import {
  ArtworkImageRequest,
  createArtworkImage,
  deleteArtworkImage,
  fetchArtworkImagePageable,
  modifyArtworkImage,
} from "@pod/services/artwork";
import { uploadFile } from "@pod/services/common";
import { IArtworkImage } from "@pod/types/artwork";
import { AcceptedImageFormats } from "@pod/utils/file";
import { Page } from "@pod/utils/request";
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CalendarOutlined,
  CheckOutlined,
  CloseOutlined,
  CloudUploadOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import {
  App,
  Button,
  Checkbox,
  Empty,
  Form,
  Input,
  Modal,
  Popover,
  Row,
  Select,
  Space,
  Spin,
  Tooltip,
  Typography,
  Upload,
} from "antd";
import { RcFile } from "antd/lib/upload";
import dayjs from "dayjs";
import { memo, useState, useTransition } from "react";
import { Grid } from "../Grid/Grid";

type UploadType = "artwork" | "campaign";

interface ImagePickerProps {
  open?: boolean;
  count?: number;
  zIndex?: number;
  type?: UploadType;
  onCancel: () => void;
  onSelect: (images: IArtworkImage[]) => void;
}

export const ImagePicker = memo<ImagePickerProps>(function ImagePicker({
  open,
  zIndex,
  count = 9,
  type = "artwork",
  onCancel,
  onSelect,
}) {
  const { tableData, loading, fetchData, params, setParams, pagination } = useTable(
    fetchArtworkImagePageable,
    {
      defaultParams: {
        orderBy: "createtime",
        orderType: "desc",
        type,
      },
      pageSize: 12,
    },
  );

  const [images, setImages] = useState<IArtworkImage[]>([]);
  const { notification } = App.useApp();

  function resetSelection() {
    setImages([]);
  }

  function handleCancel() {
    onCancel();
    resetSelection();
  }

  function handleConfirm() {
    if (!isSelectDisabled) {
      onSelect(images);
      resetSelection();
    }
  }

  function handleSelect(image: IArtworkImage, isDoubleClick?: boolean) {
    if (isDoubleClick) {
      onSelect([image]);
      resetSelection();
      return;
    }

    setImages((prevState) => {
      const isSelected = prevState.some((item) => item.id === image.id);
      if (isSelected) {
        return prevState.filter((item) => item.id !== image.id);
      }

      if (prevState.length >= count) {
        notification?.warning({
          message: `你最多只能选择${count}张图片`,
        });
        return prevState;
      }

      return prevState.concat(image);
    });
  }

  const isSelectDisabled = !images.length;

  const footer = (
    <Space>
      <div style={{ color: "#6c757d", marginRight: 12 }}>
        {!isSelectDisabled && `已选择：${images.length}`}
      </div>
      <Button onClick={handleCancel}>取消</Button>
      <Button type={"primary"} disabled={isSelectDisabled} onClick={handleConfirm}>
        选择
      </Button>
    </Space>
  );

  return (
    <Modal open={open} zIndex={zIndex} width={"80%"} onCancel={handleCancel} footer={footer}>
      <UploadButton type={type} onChange={fetchData} />
      <Spin spinning={loading}>
        <FilterableImageTable
          {...{
            params,
            setParams,
            tableData,
            fetchData,
            images,
            onSelect: handleSelect,
            pagination,
          }}
        />
      </Spin>
    </Modal>
  );
});

interface FilterableImageTableProps {
  params: Partial<ArtworkImageRequest>;
  setParams: (params: ParamsType) => void;
  tableData?: Page<IArtworkImage>;
  fetchData: () => void;
  images: IArtworkImage[];
  onSelect: (image: IArtworkImage, isDoubleClick?: boolean) => void;
  pagination: PaginationProps;
}

function FilterableImageTable(props: FilterableImageTableProps) {
  const { images } = props;

  return (
    <>
      <FilterBar {...props} />
      {props.tableData?.rows.length ? (
        <>
          <Grid columns={6} gap={16}>
            {props.tableData?.rows.map((item) => {
              const selected = images.some((i) => i.id === item.id);

              return (
                <ImageItem
                  key={item.id}
                  image={item}
                  selected={selected}
                  onModified={props.fetchData}
                  onRemoved={() => {
                    props.fetchData();
                    if (selected) {
                      props.onSelect(item);
                    }
                  }}
                  onSelect={(isDoubleClick) => props.onSelect(item, isDoubleClick)}
                />
              );
            })}
          </Grid>
          <Row justify={"center"} style={{ marginTop: "20px" }}>
            <Pagination compact {...props.pagination} pageSizeOptions={[12, 24, 36, 48]} />
          </Row>
        </>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ lineHeight: "200px" }} />
      )}
    </>
  );
}

function FilterBar({
  params,
  setParams,
  fetchData,
}: {
  params: Partial<ArtworkImageRequest>;
  setParams: (params: ParamsType) => void;
  fetchData(): void;
}) {
  function handleSearch(value: string) {
    setParams({
      name: value,
      page: 1,
    });
  }

  return (
    <Row align={"middle"} justify={"space-between"} style={{ margin: "16px 0" }}>
      <AdminSubmitSearch
        className="admin-search-control"
        placeholder={"输入图片名称"}

        style={{ width: "200px" }}
        onSearch={handleSearch}
      />
      <Space>
        <Tooltip title={"排序方式"}>
          <Select
            options={[{ value: "createtime", label: "上传时间" }]}
            value={params.orderBy}
            onChange={(value) => {
              setParams({
                orderBy: value,
              });
            }}
          />
        </Tooltip>
        <Tooltip title={params.orderType === "asc" ? "正序" : "倒序"}>
          <Button
            onClick={() => {
              setParams({
                orderType: params.orderType === "asc" ? "desc" : "asc",
              });
            }}
          >
            {params.orderType === "desc" ? <ArrowDownOutlined /> : <ArrowUpOutlined />}
          </Button>
        </Tooltip>
        <Button type={"primary"} icon={<ReloadOutlined />} onClick={fetchData}>
          刷新
        </Button>
      </Space>
    </Row>
  );
}

function ImageItem({
  image,
  selected,
  onModified,
  onRemoved,
  onSelect,
}: {
  image: IArtworkImage;
  selected: boolean;
  onModified: () => void;
  onRemoved: () => void;
  onSelect: (isDoubleClick?: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(image.name);

  const [isModifying, startModify] = useTransition();
  const [isRemoving, startRemove] = useTransition();

  /**
   * 修改图片
   */
  function handleModify() {
    startModify(async () => {
      try {
        const res = await modifyArtworkImage({
          id: image.id,
          name,
        });
        if (res.data) {
          setOpen(false);
          onModified();
        }
      } catch (e) {
        console.error("修改图片失败", e);
      }
    });
  }

  /**
   * 删除图片
   */
  function handleRemove(id: number) {
    startRemove(async () => {
      try {
        const res = await deleteArtworkImage(id);
        if (res.data) {
          notification?.success({
            message: "删除成功",
          });
          onRemoved();
        }
      } catch (e) {
        console.error("删除图片失败", e);
      }
    });
  }

  return (
    <div
      data-selected={selected}
      className="group/image-item relative cursor-pointer overflow-hidden rounded-[3px] border border-transparent p-[10px] text-[12px] shadow-[0_0_5px_rgb(195_195_195/50%)] transition-all duration-300 hover:border-[var(--pod-admin-action-text,var(--color-primary))] data-[selected=true]:border-[var(--pod-admin-action-text,var(--color-primary))]"
      role="group"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.click();
        }
      }}
      onClick={() => onSelect()}
      onDoubleClick={() => onSelect(true)}
    >
      <Spin spinning={isRemoving}>
        <div className="absolute! start-[5px] top-[5px] z-1">
          <Checkbox checked={selected} />
        </div>
        <div className="mb-[16px] h-[100px] text-center">
          <img src={image.image_url} alt={""} className="size-full object-scale-down" />
        </div>
        <div
          onKeyDown={(e) => {
            if (e.target === e.currentTarget) e.stopPropagation();
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <Popover
            open={open}
            trigger={"click"}
            onOpenChange={setOpen}
            content={
              <Form size={"large"}>
                <Space>
                  <Input
                    placeholder={"名称"}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                    }}
                  />
                  <Button
                    type={"primary"}
                    loading={isModifying}
                    icon={<CheckOutlined />}
                    onClick={handleModify}
                  />
                  <Button
                    disabled={isModifying}
                    icon={<CloseOutlined />}
                    onClick={() => {
                      setName(image.name);
                      setOpen(false);
                    }}
                  />
                </Space>
              </Form>
            }
          >
            <span
              className="mb-[4px] inline-block max-w-full cursor-pointer truncate border-b border-dashed border-[var(--pod-admin-action-text)] text-[var(--pod-admin-action-text)]"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.click();
                }
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {image.name || "--"}
            </span>
          </Popover>
        </div>
        <Space style={{ width: "100%", justifyContent: "space-between" }}>
          <div>
            {image.width}x{image.height}
          </div>
          <div>
            <CalendarOutlined style={{ marginRight: "6px" }} />
            {dayjs(image.createtime * 1000).fromNow()}
          </div>
        </Space>
        <div
          className="absolute! end-0 top-0 size-[20px] cursor-pointer text-center leading-[20px] text-[var(--pod-admin-muted,#8c8c8c)] opacity-0 hover:text-[var(--pod-admin-danger)] group-hover/image-item:opacity-100 group-focus-within/image-item:opacity-100 group-data-[selected=true]/image-item:opacity-100 [@media(hover:none)]:opacity-100"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.click();
            }
          }}
          onClick={(e) => {
            e.stopPropagation();
            handleRemove(image.id);
          }}
        >
          <CloseOutlined />
        </div>
      </Spin>
    </div>
  );
}

function UploadButton({ type, onChange }: { type: UploadType; onChange(): void }) {
  const t = useAdminT();
  const [loading, setLoading] = useState(false);

  function handleUpload(file: RcFile) {
    setLoading(true);
    uploadFile(file, undefined, undefined, undefined, type === "campaign")
      .then((res) => {
        const data = res.data;
        if (data) {
          createArtworkImage({
            name: data.name,
            image: data.url,
            type,
          }).then(onChange);
        }
      })
      .finally(() => {
        setLoading(false);
      });
  }

  return (
    <Spin spinning={loading}>
      <Tooltip
        title={t("catalog.detailImageHint")}
        trigger={["hover", "focus"]}
        mouseEnterDelay={0.1}
      >
        <div aria-description={t("catalog.detailImageHint")}>
          <Upload.Dragger
            multiple
            showUploadList={false}
            style={{ marginTop: "20px" }}
            accept={AcceptedImageFormats}
            beforeUpload={(file) => {
              handleUpload(file);
              return false;
            }}
          >
            <p style={{ fontSize: "100px", color: "gray" }}>
              <CloudUploadOutlined />
            </p>
            <p>
              将文件拖拽到此处，或 <Typography.Link>点击上传</Typography.Link>
            </p>
          </Upload.Dragger>
        </div>
      </Tooltip>
    </Spin>
  );
}
