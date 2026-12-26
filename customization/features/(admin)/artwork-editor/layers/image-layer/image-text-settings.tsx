import { useEditorT } from "@/i18n/admin/editor-client";
import { useResourceEdit, useEditorResources } from "../use-layer-edit";
import { useLayerEdit, useLayerValue, useLayerPropertyFields } from "../use-layer-edit";
import { useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { LazyContainer } from "@pod/components";
import { ImageTextDirection } from "@pod/enums/layer";
import { ResourceCategory, ResourceType } from "@pod/enums/resource";
import ImageGroup from "@pod/features/(admin)/artwork-editor/layers/image-group";
import ClipartSearch from "@pod/features/(admin)/artwork-editor/layers/image-layer/clipart-search";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";
import { AddButton1 } from "@pod/features/(admin)/artwork-editor/layers/resource-edits/add-button";
import ClipartFormModal from "@pod/features/(admin)/artwork-editor/layers/resource-edits/clipart-form";
import EditButton from "@pod/features/(admin)/artwork-editor/layers/resource-edits/edit-button";
import SearchButton from "@pod/features/(admin)/artwork-editor/layers/resource-edits/search-button";
import Switch from "@pod/features/(admin)/artwork-editor/layers/switch";
import { fetchClipartCategoryTreeLazy, findParentIds } from "@pod/services/clipart";
import { fetchRelationResource } from "@pod/services/common";
import { useResourcePoolStore } from "@pod/stores/artwork/resourcePool";

import { IResource, IResourceCategory } from "@pod/types/resource";
import { updateTreeData } from "@pod/utils/tree";
import { LoadingOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { Form, Input, InputNumber, Radio, Row, Space, Spin, TreeSelect } from "antd";
import classNames from "classnames";
import { useEffect, useState } from "react";

export default function ImageTextSettings() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const it = useLayerPropertyFields("imageText", [
    "defaultValue",
    "direction",
    "limit",
    "placeholder",
    "remark",
    "required",
    "spacing",
  ]);

  useEffect(() => {
    editLayerDraft((draft) => {
      const property = draft.property;
      const it = draft.property.imageText!;

      if (!it) {
        property.imageText = {
          direction: ImageTextDirection.LTR,
        };
      }
    });
  }, [it]);

  return (
    <Form layout={"vertical"} size={"large"}>
      <ImageTextTitle />
      <Form.Item label={editorT("提示文字:")}>
        <Input
          value={it?.placeholder}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const it = draft.property.imageText!;

              it!.placeholder = e.target.value;
            });
          }}
        />
      </Form.Item>
      {!!it && <ClipartControl />}
      <Form.Item label={editorT("默认值:")}>
        <Input
          value={it?.defaultValue}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const it = draft.property.imageText!;

              it!.defaultValue = e.target.value;
            });
          }}
        />
      </Form.Item>
      <Form.Item label={editorT("字数限制:")}>
        <InputNumber
          min={1}
          max={1000}
          style={{ width: "100%" }}
          value={it?.limit}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const it = draft.property.imageText!;

              it!.limit = value;
            });
          }}
        />
      </Form.Item>
      <Form.Item label={editorT("字符间距:")}>
        <InputNumber
          style={{ width: "100%" }}
          value={it?.spacing}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const it = draft.property.imageText!;

              it!.spacing = value || 0;
            });
          }}
        />
      </Form.Item>
      <Form.Item label={editorT("排列方向")}>
        <Radio.Group
          value={it?.direction}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const it = draft.property.imageText!;

              it!.direction = e.target.value;
            });
          }}
        >
          <Space direction={"vertical"}>
            <Radio value={ImageTextDirection.LTR}>{editorT("从左到右")}</Radio>
            <Radio value={ImageTextDirection.RTL}>{editorT("从右到左")}</Radio>
            <Radio value={ImageTextDirection.TTB}>{editorT("从上到下")}</Radio>
            <Radio value={ImageTextDirection.BTT}>{editorT("从下到上")}</Radio>
          </Space>
        </Radio.Group>
      </Form.Item>
      <Form.Item label={editorT("说明文字:")}>
        <Input.TextArea
          autoSize={{ minRows: 3 }}
          value={it?.remark}
          onChange={(e) => {
            editLayerDraft((draft) => {
              const it = draft.property.imageText!;

              it!.remark = e.target.value;
            });
          }}
        />
      </Form.Item>
      <Form.Item>
        <Switch
          label={editorT("此选项是否必填")}
          checked={it?.required}
          onChange={(value) => {
            editLayerDraft((draft) => {
              const it = draft.property.imageText!;

              it!.required = value;
            });
          }}
        />
      </Form.Item>
    </Form>
  );
}

function ClipartControl() {
  const editorT = useEditorT();

  const it = useLayerPropertyFields("imageText", ["clipartCategoryId"])!;
  const editResources = useResourceEdit();

  const editLayerDraft = useLayerEdit();

  const updateEvent$ = useEditor((state) => state.updateEvent$);
  const resourceCategories = useEditorResources();

  // 查询默认值的所有父id，方便展开树
  const [parentIds, setParentIds] = useState<number[]>([]);

  function loadParentIds(id: number) {
    findParentIds(id).then((res) => {
      const parentIds = res.data || [];
      setParentIds(parentIds);

      // 递归查询直到目标节点
      if (parentIds.length) {
        let i = 0;

        async function load(id: number) {
          await loadTreeNode(id);

          i++;
          if (parentIds[i]) {
            load(parentIds[i]);
          }
        }

        load(parentIds[i]);
      }
    });
  }

  useEffect(() => {
    if (it?.clipartCategoryId) {
      loadParentIds(it?.clipartCategoryId);
    }
  }, [it]);

  // 可选剪贴画类别树
  const { categoryTree, setCategoryTree } = useResourcePoolStore();

  async function loadTreeNode(key = 0, data?: Parameters<typeof fetchClipartCategoryTreeLazy>[1]) {
    const children = (await fetchClipartCategoryTreeLazy(key, data)).data?.rows;
    if (key === 0) {
      setCategoryTree(() => children as IResourceCategory[]);
    } else if (children?.length) {
      setCategoryTree((origin) => {
        return updateTreeData(origin, key, children) as IResourceCategory[];
      });
    }

    pushToResourceCategories(children);
  }

  // 保存到资源库
  function pushToResourceCategories(children: IResourceCategory[] | undefined) {
    editResources((resourceCategories) => {
      const additionalMap = new Map<number, IResourceCategory>();
      for (const item of resourceCategories) {
        if (item.category_type === ResourceCategory.CLIPART_CATEGORY) {
          additionalMap.set(item.id, item);
        }
      }

      const newCategories: IResourceCategory[] = [];

      for (const item of children || []) {
        if (additionalMap.has(item.id)) {
          // 更新已存在的
          const existing = additionalMap.get(item.id)!;
          Object.assign(existing, item);
        } else {
          // 收集新增的
          newCategories.push(item);
        }
      }

      if (newCategories.length) {
        resourceCategories.push(...newCategories);
      }

      // 触发预览表单更新
      setTimeout(() => {
        updateEvent$.emit();
      }, 300);
    });
  }

  const { loading: categoryLoading } = useRequest(loadTreeNode, {
    manual: !!categoryTree.length,
  });

  useEffect(() => {
    if (resourceCategories.length < categoryTree.length) {
      pushToResourceCategories(categoryTree);
    }
  }, [categoryTree, resourceCategories]);

  // 已选类别下属剪贴画
  const {
    data: cliparts,
    loading,
    run,
    refresh: refreshOptions,
  } = useRequest(
    async (categoryId) => {
      if (categoryId) {
        return (await fetchRelationResource(ResourceType.IMAGE, categoryId)).data?.rows;
      }
    },
    {
      // 保存到资源库，方便预览表单使用；这里保存子级数据
      onSuccess(options) {
        editResources((resourceCategories) => {
          const category1 = resourceCategories.find((item) => {
            return (
              item.id === it.clipartCategoryId &&
              item.category_type === ResourceCategory.CLIPART_CATEGORY
            );
          });
          if (category1) {
            category1.list = options || [];
          }
        });
      },
      manual: true,
    },
  );

  useEffect(() => {
    if (it.clipartCategoryId) {
      run(it.clipartCategoryId);
    }
  }, [it.clipartCategoryId]);

  function handleCategoryChange(value: number | undefined) {
    editLayerDraft((draft) => {
      const it = draft.property.imageText!;

      it.clipartCategoryId = value;
    });
  }

  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [isAdd, setIsAdd] = useState(false);

  return (
    <>
      <Spin
        indicator={<LoadingOutlined style={{ fontSize: 24, color: "var(--color-primary)" }} spin />}
        spinning={loading || categoryLoading}
      >
        <Form.Item
          label={
            <SearchButton label={editorT("剪贴画")} onClick={() => setSearchModalOpen(true)} />
          }
          required
        >
          <TreeSelect
            rootClassName={styles.treeSelect}
            placeholder={editorT("请选择")}
            value={it.clipartCategoryId}
            onChange={handleCategoryChange}
            fieldNames={{ label: "name", value: "id" }}
            treeData={categoryTree}
            loadData={(node) => {
              return loadTreeNode(node.key as number, { orderType: "asc" });
            }}
            treeDefaultExpandedKeys={parentIds}
            loading={categoryLoading}
            treeNodeFilterProp={"name"}
            showSearch
            allowClear
          />
          <AddButton1
            onClick={() => {
              setIsAdd(true);
              setFormModalOpen(true);
            }}
          />
        </Form.Item>
      </Spin>
      {!!it.clipartCategoryId && (
        <PreviewPanel
          label={
            resourceCategories.find(
              (item) =>
                item.id === it.clipartCategoryId &&
                item.category_type === ResourceCategory.CLIPART_CATEGORY,
            )?.name || editorT("未命名类别")
          }
          cliparts={cliparts}
          onEdit={() => {
            setIsAdd(false);
            setFormModalOpen(true);
          }}
        />
      )}

      {/* 表单弹窗 */}
      <LazyContainer open={formModalOpen}>
        <ClipartFormModal
          id={isAdd ? null : (it.clipartCategoryId ?? null)}
          onCancel={() => {
            setFormModalOpen(false);

            // 刷新数据
            if (it.clipartCategoryId) loadParentIds(it.clipartCategoryId);
            refreshOptions();
          }}
          onChange={(id) => {
            handleCategoryChange(id);

            if (isAdd) {
              // 新增模式，创建类别后进入编辑模式，可添加具体的选项
              setIsAdd(false);
            } else {
              // 编辑模式，保存后直接关闭弹窗
              setFormModalOpen(false);
            }

            // 刷新数据
            if (it.clipartCategoryId) loadParentIds(it.clipartCategoryId);
            refreshOptions();
          }}
        />
      </LazyContainer>

      {/* 搜索弹窗 */}
      <LazyContainer open={searchModalOpen} destroyOnHidden>
        <ClipartSearch
          onCancel={() => setSearchModalOpen(false)}
          onSelect={(res) => {
            setSearchModalOpen(false);

            handleCategoryChange(res.id);
            loadParentIds(res.id);
          }}
        />
      </LazyContainer>
    </>
  );
}

function PreviewPanel({
  label,
  cliparts,
  onEdit,
}: {
  label: string;
  cliparts: IResource[] | undefined;
  onEdit: () => void;
}) {
  return (
    <div className={classNames(styles.repositionPanel, styles.insetPanel)}>
      <div className={"flex justify-between gap-x-10 overflow-hidden"}>
        <div className={"flex-1 overflow-hidden"}>
          <span className={"text-[12px] font-bold break-words text-[var(--editor-text)]"}>
            {label}
          </span>
          <EditButton onClick={onEdit} />
        </div>
      </div>
      <Row className={styles.clipartOptions}>
        <ImageGroup options={cliparts} />
      </Row>
    </div>
  );
}

function ImageTextTitle() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const value = useLayerValue((layer) => layer?.property.imageText?.title);
  return (
    <Form.Item label={editorT("选项标题:")}>
      <Input
        placeholder={editorT("请输入")}
        value={value}
        onChange={(e) => {
          editLayerDraft((draft) => {
            const it = draft.property.imageText!;

            it!.title = e.target.value;
          });
        }}
      />
    </Form.Item>
  );
}
