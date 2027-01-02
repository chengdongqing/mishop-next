import { useState } from "react";
import { LazyContainer } from "@pod/components/LazyContainer/LazyContainer";
import AddButton from "../resource-edits/add-button";
import EditButton from "../resource-edits/edit-button";
import ImageGroup from "../image-group";
import MiniButton from "@pod/features/(admin)/artwork-editor/mini-button";
import { MaterialCategoryDialog } from "@pod/components/MaterialCategoryDialog";
import { Button, Input, Select, Alert, Form } from "antd";
import Switch from "../switch";
import { layerFormClasses as styles } from "../editor-layer-form-classes";
import { useRequest } from "ahooks";
import { useEditorT } from "@/i18n/admin/editor-client";
import { Swatch } from "@pod/components/MaterialSwatch";
import { fetchMaterialCategories } from "@pod/services/material-categories";
import { lighting, material } from "@pod/utils/artwork/material";
import { useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { useLayerEdit, useLayerValue, useResourceEdit } from "../use-layer-edit";
import type { IResourceCategory } from "@pod/types/resource";

export function MaterialSettings({ fixed = false }: { fixed?: boolean } = {}) {
  const t = useEditorT(),
    edit = useLayerEdit(),
    editResources = useResourceEdit();
  const textConfig = useLayerValue((layer) => layer?.property.individuation_text);
  const fixedCategory = useLayerValue((layer) => layer?.property.materialSelectCategory);
  const config = fixed
    ? {
        option: 1,
        inputMaterialChangeOn: true,
        materialSelectCategory: fixedCategory,
        materialTitle: "",
      }
    : textConfig;
  function updateChoice(
    layer: import("@pod/types/artwork").IArtworkLayer,
    value: { value: number | null; selectID: number | null },
  ) {
    if (fixed) layer.property.materialSelectCategory = value;
    else {
      layer.property.individuation_text ??= {};
      layer.property.individuation_text.inputMaterialChangeOn = true;
      layer.property.individuation_text.materialSelectCategory = value;
    }
  }
  const global = lighting(useEditor((s) => s.artwork?.plan_config?.materialLight));
  const {
    data: categories,
    loading,
    error,
    refresh,
    mutate,
  } = useRequest(
    async () => {
      const result = await fetchMaterialCategories();
      if (!result.ok) throw Error(result.error.message);
      return result.data;
    },
    { refreshOnWindowFocus: true },
  );
  const [categoryDraft, setCategoryDraft] = useState<{ id: number | null; key: number }>({
    id: null,
    key: 0,
  });
  const [categoryOpen, setCategoryOpen] = useState(false);
  function openCategory(id: number | null) {
    setCategoryDraft((old) => ({ id, key: old.key + 1 }));
    setCategoryOpen(true);
  }
  const selected = categories?.find((c) => c.id === config?.materialSelectCategory?.value);
  const remember = (category: IResourceCategory) => {
    editResources((resources) => {
      const index = resources.findIndex((r) => r.id === category.id);
      if (index >= 0) resources[index] = category;
      else resources.push(category);
    });
  };
  const choose = (category: IResourceCategory, id: number) => {
    const choice = category.list.find((item) => item.id === id);
    if (!choice?.material) return;
    remember(category);
    edit((layer) => {
      updateChoice(layer, { value: category.id, selectID: id });
      layer.tools.material = material(choice.material);
    });
  };
  function selectCategory(category?: IResourceCategory) {
    if (category) remember(category);
    edit((layer) => {
      updateChoice(layer, { value: category?.id ?? null, selectID: null });
      delete layer.tools.material;
    });
  }
  function clearDefault() {
    edit((layer) => {
      updateChoice(layer, { value: config?.materialSelectCategory?.value ?? null, selectID: null });
      delete layer.tools.material;
    });
  }
  if (config?.option !== 1 || !config.inputMaterialChangeOn) return null;
  return (
    <div>
      {error && (
        <Alert
          type="error"
          title={error.message}
          action={
            <Button size="small" onClick={refresh}>
              {t("刷新")}
            </Button>
          }
        />
      )}
      {!fixed && (
        <Form.Item label={t("选项标题:")}>
          <Input
            value={config.materialTitle ?? ""}
            placeholder={t("高级材质")}
            onChange={(e) =>
              edit((layer) => {
                layer.property.individuation_text!.materialTitle = e.target.value;
              })
            }
          />
        </Form.Item>
      )}
      <Form.Item
        label={<AddButton label={t("材质类别")} onClick={() => openCategory(null)} />}
        required
      >
        <Select
          aria-label={t("材质类别")}
          allowClear
          loading={loading}
          showSearch={{ optionFilterProp: "label" }}
          value={config.materialSelectCategory?.value ?? undefined}
          placeholder={t("请选择")}
          options={categories?.map((c) => ({ label: c.name, value: c.id }))}
          onChange={(id) => selectCategory(categories?.find((c) => c.id === id))}
        />
        {selected && (
          <div className="mt-2">
            <span className="break-words">{selected.name}</span>
            <EditButton onClick={() => openCategory(selected.id)} />
          </div>
        )}
      </Form.Item>
      {!!selected?.list.length && (
        <>
          <ImageGroup
            selectable
            options={selected.list}
            value={config.materialSelectCategory?.selectID}
            onChange={(id) => choose(selected, id)}
            renderPreview={(item) => (
              <div className="flex h-full w-full items-center justify-center bg-[var(--glass-control-solid)]">
                <Swatch effect={item.material} light={global} height={40} />
              </div>
            )}
          />
          {!!config.materialSelectCategory?.selectID && (
            <div className="mt-5 text-center">
              <MiniButton onClick={clearDefault}>{t("清除默认值")}</MiniButton>
            </div>
          )}
        </>
      )}
      <LazyContainer open={categoryOpen} destroyOnHidden>
        <MaterialCategoryDialog
          key={categoryDraft.key}
          id={categoryDraft.id}
          onClose={() => setCategoryOpen(false)}
          onSaved={(category) => {
            mutate((previous) => [
              ...(previous ?? []).filter((item) => item.id !== category.id),
              category,
            ]);
            const id =
              category.id === config.materialSelectCategory?.value
                ? category.list.find((item) => item.id === config.materialSelectCategory?.selectID)
                    ?.id
                : undefined;
            if (id) choose(category, id);
            else selectCategory(category);
            refresh();
          }}
        />
      </LazyContainer>
    </div>
  );
}

export function MaterialControl() {
  const t = useEditorT(),
    edit = useLayerEdit();
  const cfg = useLayerValue((layer) => layer?.property.individuation_text);
  if (cfg?.option !== 1) return null;
  return (
    <Form.Item>
      <Switch
        style={{ margin: 0 }}
        checked={!!cfg?.inputMaterialChangeOn}
        label={t("启用高级材质")}
        onChange={(enabled) =>
          edit((layer) => {
            const cfg = (layer.property.individuation_text ??= {});
            cfg.inputMaterialChangeOn = enabled;
            if (enabled) {
              cfg.inputColorChangeOn = false;
              cfg.materialTitle ||= t("高级材质");
              cfg.materialSelectCategory ??= { value: null, selectID: null };
            } else {
              delete cfg.materialSelectCategory;
              delete layer.tools.material;
            }
          })
        }
      />
      {cfg?.inputMaterialChangeOn && (
        <div className={styles.insetPanel + " " + styles.spacedPanel}>
          <MaterialSettings />
        </div>
      )}
    </Form.Item>
  );
}

/** Static layer finish. Unlike buyer personalization this only changes the
 * authored layer pixels, never creates a buyer form or replaces an image. */
export function FixedMaterialControl() {
  const t = useEditorT(),
    edit = useLayerEdit();
  const enabled = useLayerValue(
    (layer) => !!(layer?.property.fixedMaterial?.enabled ?? layer?.tools.material),
  );
  return (
    <Form layout="vertical" size="large">
      <Form.Item>
        <Switch
          checked={enabled}
          label={t("启用高级材质")}
          onChange={(on) =>
            edit((layer) => {
              layer.property.fixedMaterial = { enabled: on };
              if (!on) {
                delete layer.property.materialSelectCategory;
                delete layer.tools.material;
              }
            })
          }
        />
      </Form.Item>
      {enabled && (
        <div className={styles.insetPanel}>
          <MaterialSettings fixed />
        </div>
      )}
    </Form>
  );
}
