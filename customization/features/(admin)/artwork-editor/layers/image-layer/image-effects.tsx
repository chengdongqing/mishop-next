import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit, useLayerValue, useLayerPropertyFields } from "../use-layer-edit";

import { fetchImageEffectList } from "@pod/services/artwork";
import { ImageEffect, ImageUploadOption } from "@pod/types/artwork";
import { generateId } from "@pod/utils/common";
import {
  CloseOutlined,
  ExportOutlined,
  HolderOutlined,
  PlusCircleOutlined,
  QuestionCircleOutlined,
} from "@ant-design/icons";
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
import { Form, Row, Space, Tooltip, TreeSelect } from "antd";
import { useEffect, useRef, useState } from "react";
import MiniButton from "../../mini-button";
import { layerFormClasses as styles } from "@pod/features/(admin)/artwork-editor/layers/editor-layer-form-classes";

export default function ImageEffects() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  const layerId = useLayerValue((layer) => layer?.id);
  const imageUpload = useLayerPropertyFields("imageUpload", ["imageEffectSet"]);

  const [currenEffectsTree, setCurrenEffectsTree] = useState<ImageEffect[]>(
    imageUpload?.imageEffectSet?.imageEffectList || [],
  );

  // 处理右侧表单点击编辑进入图片效果未更新
  useEffect(() => {
    if (imageUpload?.imageEffectSet) {
      setCurrenEffectsTree(imageUpload.imageEffectSet.imageEffectList);
    }
  }, [layerId, imageUpload?.imageEffectSet]);

  const [effectsTree, setEffectsTree] = useState<ImageEffect[]>([]);

  const { loading } = useRequest(async () => {
    const { data } = await fetchImageEffectList();
    if (data) {
      setEffectsTree(disableParentNodes(data));
    }
  });

  useEffect(() => {
    if (effectsTree.length) {
      setEffectsTree(disableParentNodes(effectsTree));
    }
  }, [currenEffectsTree, currenEffectsTree.length, effectsTree.length]);

  /**
   * 禁用节点--如果节点已选中，则禁用该节点并递归处理子节点
   */
  function disableParentNodes(nodes: ImageEffect[]): ImageEffect[] {
    return nodes.map((node) => ({
      ...node,
      disabled:
        currenEffectsTree.findIndex((item) => item.action === node.action && item.action) > -1 ||
        node.status === 0,
      list: node.list ? disableParentNodes(node.list) : [],
    }));
  }

  /**
   * 处理排序
   */
  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (over && active.id !== over?.id) {
      const fromIndex = currenEffectsTree.findIndex((item) => item.id === active.id);
      const toIndex = currenEffectsTree.findIndex((item) => item.id === over.id);
      const newArray = arrayMove(currenEffectsTree, fromIndex, toIndex);
      setCurrenEffectsTree(newArray);

      const actions = handleAction(effectsTree, newArray);

      editLayerDraft((draft) => {
        const set = draft.property.imageUpload?.imageEffectSet;
        if (set) {
          set.imageEffectList = newArray;
          set.imageEffects = actions;
        }
      });
    }
  }

  return (
    <Form.Item
      label={
        <Space>
          {editorT("图像效果:")}
          <Tooltip title={editorT("必须开通图像效果服务才可使用")}>
            <QuestionCircleOutlined className={styles.helpIcon} />
          </Tooltip>
          <a
            href={"https://doc.shoppaas.co/web/#/5/205"}
            target={"_blank"}
            rel="noopener noreferrer"
            style={{ fontSize: "14px", color: "#add8ff" }}
          >
            {editorT("查看帮助文档")} <ExportOutlined />
          </a>
        </Space>
      }
    >
      <div className={styles.insetPanel}>
        {currenEffectsTree.length > 0 && (
          <DndContext
            onDragEnd={handleDragEnd}
            accessibility={{ container: document.body }}
            modifiers={[restrictToVerticalAxis, restrictToWindowEdges]}
          >
            <SortableContext items={currenEffectsTree} strategy={verticalListSortingStrategy}>
              {currenEffectsTree.map((item) => (
                <EffectsItem
                  imageUpload={imageUpload}
                  effectsTree={effectsTree}
                  item={item}
                  currenEffectsTree={currenEffectsTree}
                  setCurrenEffectsTree={setCurrenEffectsTree}
                  key={item.id}
                  loading={loading}
                />
              ))}
            </SortableContext>
          </DndContext>
        )}
        {currenEffectsTree.length === 0 && (
          <Row className={styles.effectTooltip}>{editorT("点击添加按钮添加新的效果")}</Row>
        )}
        {currenEffectsTree.length < 5 && (
          <Row justify={"center"}>
            <MiniButton
              onClick={() => {
                setCurrenEffectsTree([
                  ...currenEffectsTree,
                  {
                    id: generateId().toString(),
                    name: "",
                    action: "",
                    status: 1,
                    price: 1,
                    typeCode: "",
                    loadTime: 0,
                  },
                ]);
              }}
            >
              <Space size={4}>
                <PlusCircleOutlined />
                {editorT("添加")}
              </Space>
            </MiniButton>
          </Row>
        )}
      </div>
    </Form.Item>
  );
}

function EffectsItem({
  imageUpload: _unusedImageUpload,
  effectsTree,
  item,
  currenEffectsTree,
  setCurrenEffectsTree,
  loading,
}: {
  imageUpload?: Partial<ImageUploadOption>;
  effectsTree: ImageEffect[];
  item: ImageEffect;
  currenEffectsTree: ImageEffect[];
  setCurrenEffectsTree: (currenEffectsTree: ImageEffect[]) => void;
  loading: boolean;
}) {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();
  // 下拉框控制器
  const [open, setOpen] = useState(false);
  // 当前选择的项
  const currenExpand = useRef(item.action);

  const { listeners, setNodeRef, transform, transition, active } = useSortable({
    id: item.id,
  });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    zIndex: item.id === active?.id ? 1 : 0,
    marginBottom: "10px",
    display: "flex",
    alignItems: "center",
  };
  // 自定义渲染函数
  const renderTreeNode = (node: ImageEffect) => {
    const { name, list, thumbnail } = node;
    return (
      <div style={{ display: "flex", alignItems: "center" }}>
        {!list?.length && thumbnail && (
          <img
            alt={""}
            src={thumbnail}
            style={{
              width: "60px",
              height: "60px",
              marginRight: "10px",
              borderRadius: "6px",
              border: "1px solid #ccc",
              boxShadow: "0 0 6px rgba(0, 0, 0, .2)",
            }}
          />
        )}
        <span>{name}</span>
      </div>
    );
  };

  return (
    <div ref={setNodeRef} style={style}>
      <HolderOutlined
        {...listeners}
        style={{ fontSize: "16px", marginRight: "5px", cursor: "move" }}
      />
      <TreeSelect
        rootClassName={styles.imageEffects}
        loading={loading}
        open={open}
        placeholder={editorT("请选择效果")}
        treeData={effectsTree}
        value={item.action}
        fieldNames={{ label: "name", value: "action", children: "list" }}
        disabled={item.disabled}
        treeExpandAction={"click"}
        treeTitleRender={renderTreeNode} // 使用自定义渲染函数
        onOpenChange={(value) => {
          if (currenExpand.current !== item.action && currenExpand.current) {
            currenExpand.current = "";
            return;
          }
          setOpen(value);
        }}
        onSelect={(action, value) => {
          currenExpand.current = action;
          if ((value.list?.length ?? 0) > 0) return;

          const newEffectsTree = currenEffectsTree.map((val) => {
            if (val.id === item.id) {
              val = { ...val };
              const { name, price, typeCode, status, list, disabled, loadTime } = value;
              val.action = action;
              val.disabled = disabled;
              val.list = list;
              val.name = name;
              val.price = price;
              val.status = status;
              val.typeCode = typeCode;
              val.loadTime = loadTime;
            }
            return val;
          });

          setCurrenEffectsTree(newEffectsTree);
          const actions = handleAction(effectsTree, newEffectsTree);

          editLayerDraft((draft) => {
            const set = draft.property.imageUpload?.imageEffectSet;
            if (set) {
              set.imageEffectList = newEffectsTree;
              set.imageEffects = actions;
            }
          });
        }}
      />
      <div
        className={styles.effectDelete}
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
          const newEffectsTree = currenEffectsTree.filter((val) => {
            return val.id !== item.id;
          });
          const actions = handleAction(effectsTree, newEffectsTree);

          editLayerDraft((draft) => {
            const set = draft.property.imageUpload?.imageEffectSet;
            if (set) {
              set.imageEffectList = newEffectsTree;
              set.imageEffects = actions;
            }
          });

          setCurrenEffectsTree(newEffectsTree);
        }}
      >
        <CloseOutlined />
      </div>
    </div>
  );
}

/**
 * 处理提交的图片效果的action
 */
function handleAction(effectsTree: ImageEffect[], currenEffectsTree: ImageEffect[]) {
  const actions: string[] = [];
  currenEffectsTree.forEach((item) => {
    if (item.action) {
      const parentId = findParentActions(effectsTree, item.action);
      if (parentId) {
        actions.push(parentId);
      }
    }
  });
  return actions;
}

/**
 *根据action 查找拼接所有的父节点的action
 * @param effectsTree 图片效果树
 * @param action 选中的节点action
 * @param parentActions
 * @returns 拼接后的action
 */
function findParentActions(
  effectsTree: ImageEffect[],
  action: string,
  parentActions: string[] = [],
): string {
  for (const item of effectsTree) {
    if (item.action === action) {
      // 如果找到了目标节点，返回自身的action，表示没有父节点
      return parentActions.concat(item.action).join(".");
    }
    if (item.list?.length) {
      // 直接在递归调用时传递parentActions，避免重复push和pop操作
      const result = findParentActions(item.list, action, parentActions.concat(item.action));
      if (result) {
        return result;
      }
    }
  }
  // 如果在当前树中没有找到目标节点，返回空字符串
  return "";
}
