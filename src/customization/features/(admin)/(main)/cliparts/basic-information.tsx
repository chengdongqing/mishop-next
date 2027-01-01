import AdminSkeleton from "@/components/admin/admin-skeleton";
import { useAdminT } from "@/i18n/admin/client";
import { ResourceCategoryForm } from "@pod/components/ResourceWorkspace/CategoryForm";
const ClipartDropdownJpeg = "/pod-assets/cliparts/clipart-dropdown.jpeg";
const ClipartRadioPng = "/pod-assets/cliparts/clipart-radio.png";
const ClipartThumbnailJpeg = "/pod-assets/cliparts/clipart-thumbnail.jpeg";
import { ImageTooltip } from "@pod/components";
import { ResourceDisplayType } from "@pod/enums/resource";
import {
  createClipartCategory,
  fetchClipartCategory,
  fetchClipartCategoryTreeLazy,
  modifyClipartCategory,
} from "@pod/services/clipart";
import { uploadFile } from "@pod/services/common";
import { IResourceCategory } from "@pod/types/resource";
import { AcceptedImageFormats } from "@pod/utils/file";
import {
  CloudUploadOutlined,
  DeleteOutlined,
  EditOutlined,
  Loading3QuartersOutlined,
  SaveOutlined,
} from "@ant-design/icons";
import { useRequest } from "ahooks";
import {
  App,
  Button,
  Form,
  Input,
  Radio,
  Space,
  TreeSelect,
  Tooltip,
  Typography,
  Upload,
} from "antd";
import { useEffect, useState } from "react";
import styles from "./styles.module.css";

export default function BasicInformation({
  id,
  parentId,
  onChange,
}: {
  id: number | null;
  parentId: number | null;
  onChange: (id: number) => void;
}) {
  const t = useAdminT();
  const [form] = Form.useForm();
  const [type, setType] = useState<ResourceDisplayType>(ResourceDisplayType.THUMBNAIL);
  const [hasChildren, setHasChildren] = useState(false);
  const [isTreeLoading, setIsTreeLoading] = useState(false);

  // 剪贴画类别树
  const [categoryTree, setCategoryTree] = useState<IResourceCategory[]>([]);

  async function loadTreeNode(
    key: number | null = null,
    data: NonNullable<Parameters<typeof fetchClipartCategoryTreeLazy>[1]> = {},
  ) {
    const children = (await fetchClipartCategoryTreeLazy(key, data)).data?.rows;
    setCategoryTree(buildTree(children as IResourceCategory[]));
    setIsTreeLoading(true);
  }

  const { loading: categoryLoading } = useRequest(loadTreeNode);

  // 树的处理
  function buildTree(items: IResourceCategory[]): IResourceCategory[] {
    const map = new Map<number, IResourceCategory>();
    const roots: IResourceCategory[] = [];

    // 将所有项存入 map 中
    items.forEach((item) => {
      map.set(item.id, { ...item, children: [] });
    });

    // 将所有项根据 pid 关系组织成树结构
    items.forEach((item) => {
      const parent = map.get(item.pid as number);
      if (parent) {
        parent.children.push(map.get(item.id)!);
      } else {
        roots.push(map.get(item.id)!);
      }
    });

    return roots;
  }

  const { loading } = useRequest(
    async () => {
      if (id) {
        // 加载类别数据
        const res = (await fetchClipartCategory(id)).data;
        if (res) {
          if (res.pid === 0) {
            res.pid = undefined;
          }
          if (!res.children_type) {
            res.children_type = "1";
          }
          if (!res.json || Array.isArray(res.json)) {
            res.json = { showThumbnails: "1", placeholder: "", switch: false };
          }

          // 处理缺失字段
          if (res.json.switch === "true") {
            res.json.switch = "1";
          } else if (res.json?.switch === "false") {
            res.json.switch = "0";
          }
          if (!res.json.showThumbnails) {
            res.json.showThumbnails = "1";
          }
          if (!res.json.placeholder) {
            res.json.placeholder = "";
          }

          form.setFieldsValue(res);
          setType(res.type);
          setHasChildren(!!res.has_child);
        }
      } else {
        // 重置表单
        form.resetFields();
        setType(ResourceDisplayType.THUMBNAIL);
        setHasChildren(false);
        // 此处需要保留，
        if (parentId && isTreeLoading) {
          form.setFieldValue("pid", parentId);
        }
      }
    },
    {
      refreshDeps: [id, parentId],
    },
  );

  // 在树结构查询结束后，设置pid
  useEffect(() => {
    if (parentId && isTreeLoading) {
      form.setFieldValue("pid", parentId);
    }
  }, [parentId, isTreeLoading]);

  const [submitting, setSubmitting] = useState(false);
  const { notification } = App.useApp();

  /**
   * 处理表单提交
   */
  async function handleSubmit(values: Partial<IResourceCategory>) {
    setSubmitting(true);
    const params = Object.assign({ id }, values) as IResourceCategory;

    if (params.json) {
      const switchVal = form.getFieldValue("json").switch.toString();
      if (switchVal) {
        params.json.switch = switchVal;
      }
      if (params.json?.switch !== undefined) {
        const placeholder = form.getFieldValue("json").placeholder;
        if (placeholder) {
          params.json.placeholder = placeholder;
        }
        const showThumbnails = form.getFieldValue("json").showThumbnails;
        if (showThumbnails) {
          params.json.showThumbnails = showThumbnails;
        }
      }
    }

    try {
      const res = await (id ? modifyClipartCategory(params) : createClipartCategory(values));
      if (res.data) {
        onChange(res.data.id);
        notification.success({
          title: id ? t("nativeLibrary.saved") : t("nativeLibrary.created"),
        });
        // 刷新树节点
        loadTreeNode();
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-w-0">
      <Typography.Title level={5}>{t("nativeLibrary.baseInfo")}</Typography.Title>
      {id && loading ? <AdminSkeleton variant="layer" /> : null}
      <div hidden={!!id && loading} inert={!!id && loading} aria-busy={loading}>
        <ResourceCategoryForm
          form={form}
          size={"large"}
          layout={"vertical"}
          onFinish={handleSubmit}
          initialValues={{
            type: "1",
            children_type: "1",
            json: { switch: "1", showThumbnails: "1" },
          }}
        >
          <Form.Item label={t("common.name")} name={"name"} rules={[{ required: true }]}>
            <Input aria-label={t("nativeLibrary.categoryName")} autoComplete={"off"} />
          </Form.Item>
          <Form.Item name={"thumb_image"} noStyle />
          <Form.Item
            label={t("nativeLibrary.thumbnail")}
            name={"thumb_image_url"}
            tooltip={t("nativeLibrary.thumbnailSize")}
            rootClassName={styles.breviary}
          >
            <ThumbnailEditor
              onChange={(_, url) => {
                form.setFieldValue("thumb_image", url);
              }}
            />
          </Form.Item>
          <Form.Item label={t("nativeLibrary.parentCategory")} name={"pid"}>
            <TreeSelect
              allowClear
              placeholder={t("nativeLibrary.choose")}
              treeData={categoryTree}
              loading={categoryLoading}
              fieldNames={{ label: "name", value: "id" }}
            />
          </Form.Item>
          <Form.Item
            label={t("nativeLibrary.displayStyle")}
            name={"type"}
            extra={type === ResourceDisplayType.THUMBNAIL && t("nativeLibrary.clipartColorNote")}
          >
            <Radio.Group
              value={type}
              onChange={(e) => {
                setType(e.target.value);
              }}
            >
              <ShowTypeRadios />
            </Radio.Group>
          </Form.Item>
          {type === ResourceDisplayType.DROPDOWN && (
            <>
              <Form.Item label={t("nativeLibrary.dropdownHint")} name={["json", "placeholder"]}>
                <Input autoComplete={"off"} />
              </Form.Item>
              <Form.Item label={t("nativeLibrary.dropdownThumb")} name={["json", "showThumbnails"]}>
                <Radio.Group>
                  <Space orientation={"vertical"}>
                    <Radio value={"1"}>{t("nativeLibrary.show")}</Radio>
                    <Radio value={"0"}>{t("nativeLibrary.hide")}</Radio>
                  </Space>
                </Radio.Group>
              </Form.Item>
            </>
          )}
          {type === ResourceDisplayType.THUMBNAIL && (
            <Form.Item label={t("nativeLibrary.hoverStyle")} name={["json", "switch"]}>
              <Radio.Group>
                <Space orientation={"vertical"}>
                  <Radio value={"1"}>{t("nativeLibrary.showName")}</Radio>
                  <Radio value={"2"}>{t("nativeLibrary.showOriginal")}</Radio>
                  <Radio value={"0"}>{t("nativeLibrary.hide")}</Radio>
                </Space>
              </Radio.Group>
            </Form.Item>
          )}
          <Form.Item
            label={t("nativeLibrary.childDisplay")}
            name={"children_type"}
            hidden={!hasChildren}
          >
            <Radio.Group>
              <ShowTypeRadios />
            </Radio.Group>
          </Form.Item>
          <Button
            type={"primary"}
            icon={<SaveOutlined />}
            htmlType={"submit"}
            loading={submitting}
            className="white-text-btn save-btn"
          >
            {id ? t("common.save") : t("nativeLibrary.create")}
          </Button>
        </ResourceCategoryForm>
      </div>
    </div>
  );
}

function ShowTypeRadios() {
  const t = useAdminT();
  return (
    <Space orientation={"vertical"}>
      <Radio value={ResourceDisplayType.THUMBNAIL}>
        {t("nativeLibrary.thumbnail")} <ImageTooltip src={ClipartThumbnailJpeg} placement={"top"} />
      </Radio>
      <Radio value={ResourceDisplayType.DROPDOWN}>
        {t("nativeLibrary.dropdown")} <ImageTooltip src={ClipartDropdownJpeg} placement={"top"} />
      </Radio>
      <Radio value={ResourceDisplayType.BUTTON}>
        {t("nativeLibrary.radio")} <ImageTooltip src={ClipartRadioPng} placement={"top"} />
      </Radio>
    </Space>
  );
}

function ThumbnailEditor({
  value,
  onChange,
}: {
  value?: string | null;
  onChange?(value: string | null, shortUrl: string | null): void;
}) {
  const t = useAdminT();
  const { run, loading } = useRequest(
    async (file: File) => {
      const data = (await uploadFile(file)).data;
      if (data) {
        onChange?.(data.fullurl, data.url);
      }
    },
    {
      manual: true,
      loadingDelay: 200,
    },
  );

  /**
   * 处理上传
   */
  function handleUpload(file: File) {
    run(file);
    return false;
  }

  return (
    <div className="group/clipart-thumb relative flex size-[60px] items-center justify-center overflow-hidden rounded-[3px] bg-[#c7c7c7]">
      {!value && !loading && (
        <Upload showUploadList={false} accept={AcceptedImageFormats} beforeUpload={handleUpload}>
          <Tooltip
            title={t("catalog.detailImageHint")}
            trigger={["hover", "focus"]}
            mouseEnterDelay={0.1}
          >
            <div
              className="flex size-[60px] cursor-pointer items-center justify-center text-[20px]"
              aria-label={t("nativeLibrary.upload")}
              aria-description={t("catalog.detailImageHint")}
            >
              <CloudUploadOutlined />
            </div>
          </Tooltip>
        </Upload>
      )}

      {loading && (
        <div
          className={
            "!absolute top-0 left-0 z-1 flex h-full w-full items-center justify-center bg-[#c7c7c7]"
          }
        >
          <Loading3QuartersOutlined spin style={{ fontSize: "20px" }} />
        </div>
      )}

      {value && (
        <>
          <img
            src={value}
            alt={""}
            className="size-full rounded-[3px] border border-[#d6d6d6] bg-[var(--pod-admin-surface)] object-scale-down"
          />
          <div className="absolute! inset-0 flex size-full bg-black/50 opacity-0 group-hover/clipart-thumb:opacity-100 group-focus-within/clipart-thumb:opacity-100 [@media(hover:none)]:opacity-100">
            <Upload
              showUploadList={false}
              accept={AcceptedImageFormats}
              beforeUpload={handleUpload}
            >
              <Tooltip
                title={t("nativeLibrary.change") + " · " + t("catalog.detailImageHint")}
                trigger={["hover", "focus"]}
                mouseEnterDelay={0.1}
              >
                <div
                  className="flex h-[60px] w-[30px] cursor-pointer items-center justify-center text-[#e0e0e0]"
                  aria-label={t("nativeLibrary.change")}
                  aria-description={t("catalog.detailImageHint")}
                >
                  <EditOutlined />
                </div>
              </Tooltip>
            </Upload>
            <div className="h-full w-px bg-[#999]" />
            <div
              className="flex h-[60px] w-[30px] cursor-pointer items-center justify-center text-[#e0e0e0]"
              title={t("common.delete")}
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
                onChange?.(null, null);
              }}
            >
              <DeleteOutlined />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
