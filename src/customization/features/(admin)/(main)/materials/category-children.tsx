"use client";
import { useState } from "react";
import { MaterialEditor } from "material-lattice/react";
import { defaultSurface, type MaterialParameters } from "material-lattice";
import { uploadFile } from "@pod/services/common";
import { LazyContainer } from "@pod/components/LazyContainer/LazyContainer";
import {
  App,
  Button,
  Collapse,
  ColorPicker,
  Input,
  Modal,
  Select,
  Space,
  Switch,
  Upload,
  Tooltip,
} from "antd";
import { EditOutlined, PlusOutlined } from "@ant-design/icons";
import { useRequest } from "ahooks";
import { ResourceChildrenPanel } from "@pod/components/ResourceChildrenPanel/ResourceChildrenPanel";
import { ResourceCategoryForm } from "@pod/components/ResourceWorkspace/CategoryForm";
import { Swatch } from "@pod/components/MaterialSwatch";
import { MaterialRange, LightFields } from "@pod/features/(admin)/artwork-editor/lighting-fields";
import { useAdminT } from "@/i18n/admin/client";
import { useEditorT } from "@/i18n/admin/editor-client";
import {
  fetchMaterialCategories,
  saveMaterialOption,
  removeMaterialOption,
} from "@pod/services/material-categories";
import {
  defaultLight,
  newMaterial,
  lighting,
  type MaterialCategoryInput,
} from "@pod/utils/artwork/material";
import type { IResource, IResourceCategory } from "@pod/types/resource";

const materialEditorLabels: Record<string, string> = {
  color: "基础颜色",
  metallic: "金属度",
  roughness: "表面粗糙度",
  depth: "凹凸深度",
  texture: "纹理强度",
  opacity: "不透明度",
  transmission: "透射",
  ior: "折射率",
  specular: "镜面反射",
  occlusion: "环境光遮蔽",
  emission: "自发光",
  emissionColor: "自发光颜色",
  clearcoat: "清漆层",
  subsurface: "次表面散射",
  anisotropy: "各向异性",
  iridescence: "虹彩强度",
  textureScale: "纹理缩放",
  textureAngle: "纹理旋转",
  normalStrength: "法线强度",
  heightStrength: "高度强度",
  pattern: "程序纹理",
  baseColor: "颜色贴图",
  normal: "法线贴图",
  height: "高度贴图",
  "map.baseColor": "颜色贴图",
  "map.normal": "法线贴图",
  "map.height": "高度贴图",
  "map.roughness": "粗糙度贴图",
  "map.metallic": "金属度贴图",
  "map.occlusion": "环境光遮蔽贴图",
  "map.emission": "自发光贴图",
  "map.opacity": "不透明度贴图",
  presets: "材质预设",
  advanced: "高级参数",
  textures: "贴图与纹理",
  clear: "清除",
  none: "无",
  stone: "石材",
  wood: "木材",
  leather: "皮革",
  paper: "纸张",
  cloth: "布料",
  fabric: "布料",
  glass: "玻璃",
  metal: "拉丝金属",
  ceramic: "陶瓷",
  glow: "发光材质",
};
type Entry = MaterialCategoryInput["items"][number];
export default function CategoryChildren({
  categoryId,
  onChange,
}: {
  categoryId: number | null;
  onChange?: (category: IResourceCategory) => void;
}) {
  const t = useAdminT(),
    editorT = useEditorT(),
    { notification } = App.useApp();
  const {
    data: category,
    loading,
    refresh,
    mutate,
  } = useRequest(
    async () => {
      if (!categoryId) return;
      const result = await fetchMaterialCategories();
      if (!result.ok) throw Error(result.error.message);
      return result.data.find((c) => c.id === categoryId);
    },
    { refreshDeps: [categoryId] },
  );
  const [draft, setDraft] = useState<{ entry: Entry; key: number } | null>(null);
  const [draftOpen, setDraftOpen] = useState(false);
  function openDraft(entry: Entry) {
    setDraft((old) => ({ entry, key: (old?.key ?? 0) + 1 }));
    setDraftOpen(true);
  }
  if (!categoryId) return null;
  function changed(value: IResourceCategory) {
    mutate(value);
    onChange?.(value);
  }
  async function remove(id: number) {
    const result = await removeMaterialOption(categoryId!, id);
    if (!result.ok) {
      notification.error({ title: result.error.message });
      throw Error(result.error.message);
    }
    changed(result.data);
  }
  const options = category?.list ?? [];
  const Item = ResourceChildrenPanel.OptionItem;
  return (
    <>
      <ResourceChildrenPanel
        title={editorT("高级材质")}
        options={options}
        loading={loading}
        initialLoading={loading && !category}
        extra={
          <Button
            ghost
            size="middle"
            type="primary"
            icon={<PlusOutlined />}
            style={{ marginBottom: 24 }}
            onClick={() => openDraft({ name: "", material: newMaterial("custom") })}
          >
            {t("nativeLibrary.add")}
          </Button>
        }
        renderItem={(option) => (
          <Item key={option.id} option={option} remove={remove} onRemove={refresh}>
            <div className="flex w-full items-center justify-between gap-2 pe-10 ps-2">
              <button
                className="z-1 min-w-0 cursor-pointer truncate border-b border-dashed border-[var(--pod-admin-action-text)] text-[var(--pod-admin-action-text)]"
                type="button"
                onClick={() =>
                  option.material &&
                  openDraft({ id: option.id, name: option.name, material: option.material })
                }
              >
                {option.name}
              </button>
              <div className="flex shrink-0 items-center gap-2">
                <div className="w-[44px] overflow-hidden rounded-md">
                  <Swatch effect={option.material} light={defaultLight} height={44} />
                </div>
                <Button
                  className="z-1"
                  type="text"
                  size="small"
                  aria-label={editorT("编辑")}
                  icon={<EditOutlined />}
                  onClick={() =>
                    option.material &&
                    openDraft({ id: option.id, name: option.name, material: option.material })
                  }
                />
              </div>
            </div>
          </Item>
        )}
        onChange={(list) => {
          if (category) changed({ ...category, list: list as IResource[] });
        }}
      />
      <LazyContainer open={draftOpen} destroyOnHidden>
        {draft && (
          <MaterialOptionModal
            key={draft.key}
            categoryId={categoryId}
            initial={draft.entry}
            onClose={() => setDraftOpen(false)}
            onSaved={changed}
          />
        )}
      </LazyContainer>
    </>
  );
}

function MaterialOptionModal({
  categoryId,
  initial,
  open,
  onClose,
  onSaved,
}: {
  categoryId: number;
  initial: Entry;
  open?: boolean;
  onClose: () => void;
  onSaved: (category: IResourceCategory) => void;
}) {
  const t = useEditorT(),
    { notification } = App.useApp();
  const [draft, setDraft] = useState<Entry>(initial),
    [busy, setBusy] = useState(false);
  const effect = draft.material;
  function setMaterial(patch: Partial<Entry["material"]>) {
    setDraft((old) => ({ ...old, material: { ...old.material, ...patch } }));
  }
  async function save() {
    setBusy(true);
    try {
      const result = await saveMaterialOption(categoryId, draft);
      if (!result.ok) {
        notification.error({ title: result.error.message });
        return;
      }
      notification.success({ title: t("设置已保存") });
      onClose();
      onSaved(result.data);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      open={open}
      destroyOnHidden
      title={draft.id ? t("编辑") + t("高级材质") : t("新增材质")}
      width={560}
      style={{ top: 24, maxWidth: "calc(100vw - 32px)" }}
      styles={{ body: { maxHeight: "calc(100dvh - 170px)", overflowY: "auto", paddingInline: 4 } }}
      onCancel={onClose}
      onOk={save}
      confirmLoading={busy}
      okButtonProps={{ disabled: !draft.name.trim() }}
    >
      <ResourceCategoryForm layout="vertical" size="large" className="space-y-4">
        <label className="mb-4 flex flex-col gap-1">
          {t("名称")}
          <Input
            value={draft.name}
            onChange={(e) => setDraft((old) => ({ ...old, name: e.target.value }))}
          />
        </label>
        {effect.finish === "custom" ? (
          <MaterialEditor
            value={{
              color: effect.color,
              metallic: effect.metallic ?? 0,
              roughness: effect.roughness,
              depth: effect.depth,
              texture: effect.texture,
              iridescence: effect.iridescence ?? 0,
              surface: effect.surface ?? defaultSurface(),
            }}
            onChange={(value: MaterialParameters) => setMaterial(value)}
            label={(key) => t((materialEditorLabels[key] ?? "高级材质") as Parameters<typeof t>[0])}
            preview={
              <div className="flex justify-center rounded-[var(--pod-admin-card-radius,12px)] border border-[var(--pod-admin-border)] bg-[var(--pod-admin-subtle)] p-3">
                <div className="w-[160px] overflow-hidden rounded-md">
                  <Swatch effect={effect} light={defaultLight} height={160} />
                </div>
              </div>
            }
            renderSection={(field) => (
              <Collapse
                className="overflow-hidden rounded-[var(--pod-admin-card-radius,12px)]! border-[var(--pod-admin-border)]! bg-[var(--pod-admin-subtle)]!"
                items={[
                  {
                    key: field.key,
                    label: <span className="font-medium">{field.label}</span>,
                    children: field.children,
                  },
                ]}
              />
            )}
            renderPattern={(field) => (
              <div className="flex items-center justify-between gap-3">
                <span>{field.label}</span>
                <Select
                  aria-label={field.label}
                  className="min-w-32"
                  value={field.value}
                  options={field.options}
                  onChange={field.change}
                />
              </div>
            )}
            renderRange={(field) => (
              <MaterialRange
                label={field.label}
                value={field.value}
                min={field.min}
                max={field.max}
                step={field.step}
                unit={field.key === "ior" ? "" : field.key === "textureAngle" ? "°" : "%"}
                onChange={field.change}
              />
            )}
            renderColor={(field) => (
              <div className="flex items-center justify-between gap-3">
                <span>{field.label}</span>
                <ColorPicker
                  disabledAlpha
                  value={field.value}
                  onChange={(c) => field.change(c.toHexString())}
                />
              </div>
            )}
            renderPreset={(field) => (
              <Tooltip title={field.label}>
                <Button type="text" className="h-auto! p-1!" onClick={field.apply}>
                  <div className="w-[42px] overflow-hidden rounded-md">
                    <Swatch
                      effect={{ ...newMaterial("custom"), ...field.parameters }}
                      light={defaultLight}
                      height={42}
                    />
                  </div>
                </Button>
              </Tooltip>
            )}
            renderMap={(field) => (
              <div className="my-2 flex items-center justify-between gap-2">
                <span>{field.label}</span>
                <Space size={4}>
                  {field.asset && (
                    <img
                      className="size-9 rounded object-contain"
                      src={field.asset}
                      alt={field.label}
                    />
                  )}
                  <Upload
                    accept="image/png,image/jpeg,image/webp"
                    showUploadList={false}
                    disabled={field.disabled}
                    beforeUpload={(file) => {
                      void field.selectFile(file);
                      return false;
                    }}
                  >
                    <Button size="small" loading={field.busy}>
                      {t("上传")}
                    </Button>
                  </Upload>
                  {field.asset && (
                    <Button size="small" type="text" onClick={field.clear}>
                      {t("清除")}
                    </Button>
                  )}
                </Space>
              </div>
            )}
            upload={async (_slot, file) => {
              const result = await uploadFile(file, file.name);
              if (!result.data?.url) throw Error(t("材质贴图上传失败"));
              return result.data.url;
            }}
            onError={(error) =>
              notification.error({ title: error instanceof Error ? error.message : t("刷新") })
            }
          />
        ) : (
          <>
            <div className="mb-3 w-[120px] overflow-hidden rounded-md">
              <Swatch effect={effect} light={defaultLight} height={120} />
            </div>
            <Space>
              {t("工艺颜色")}
              <ColorPicker
                disabledAlpha
                value={effect.color}
                onChange={(c) => setMaterial({ color: c.toHexString() })}
              />
            </Space>
            {(["intensity", "depth", "texture", "roughness"] as const).map((key) => (
              <MaterialRange
                key={key}
                label={t(
                  (
                    {
                      intensity: "工艺强度",
                      depth: "凹凸深度",
                      texture: "纹理强度",
                      roughness: "表面粗糙度",
                    } as const
                  )[key],
                )}
                value={effect[key]}
                onChange={(v) => setMaterial({ [key]: v })}
              />
            ))}
            <Button
              type="default"
              onClick={() =>
                setMaterial({
                  finish: "custom",
                  depth:
                    effect.finish === "deboss" || effect.finish === "laser"
                      ? -Math.abs(effect.depth)
                      : effect.depth,
                  metallic: ["gold", "silver", "brushed", "titanium"].includes(effect.finish)
                    ? 100
                    : 0,
                  iridescence: effect.finish === "holographic" ? 70 : 0,
                  surface: defaultSurface(),
                })
              }
            >
              {t("转换为自由材质")}
            </Button>
          </>
        )}
        <div className="flex items-center justify-between gap-3 border-t border-[var(--pod-admin-border)] pt-3">
          <span>{t("继承全局光照")}</span>
          <Switch
            checked={!effect.lighting}
            onChange={(inherit) =>
              setDraft((old) => {
                const next = { ...old.material };
                if (inherit) delete next.lighting;
                else next.lighting = lighting();
                return { ...old, material: next };
              })
            }
          />
        </div>
        {effect.lighting && (
          <LightFields
            light={effect.lighting}
            change={(value) => setMaterial({ lighting: value })}
          />
        )}
      </ResourceCategoryForm>
    </Modal>
  );
}
