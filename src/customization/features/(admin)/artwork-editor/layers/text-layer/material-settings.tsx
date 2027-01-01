import { DeleteOutlined } from "@ant-design/icons";
import { Button, ColorPicker, Input, Switch } from "antd";
import { useId, useMemo, useState } from "react";
import { useEditorT } from "@/i18n/admin/editor-client";
import { LightFields, MaterialRange } from "../../lighting-fields";
import { NeutralSvgLayer } from "@pod/rendering/mishop-adapter/svg-layer";
import { toMaterial, toSceneLighting } from "@pod/rendering/mishop-adapter/scene";
import type { TextLayer } from "render-lattice/core";
import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import {
  finishes,
  lighting,
  material,
  newMaterial,
  type Finish,
  type Material,
  type Lighting,
} from "@pod/utils/artwork/material";
import { useLayerEdit, useLayerValue } from "../use-layer-edit";

const names = {
  none: "普通",
  deboss: "压印",
  gold: "烫金",
  silver: "烫银",
  laser: "激光雕刻",
  emboss: "浮雕",
} as const;
export function Swatch({ effect, light }: { effect?: Material; light: Lighting }) {
  const id = "sample" + useId().replace(/[^a-z0-9_-]/gi, "");
  const layer = useMemo<TextLayer>(
    () => ({
      id,
      type: "text",
      x: 0,
      y: 0,
      width: 80,
      height: 44,
      text: "Aa",
      fontFamily: "Georgia,serif",
      fontSize: 29,
      fill: "#f9ebd8",
      wrap: false,
      autoFit: false,
      placement: { x: 40, baseline: 31, anchor: "center" },
      material: toMaterial(effect),
    }),
    [id, effect],
  );
  const lighting = useMemo(() => toSceneLighting(light), [light]);
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="44"
      viewBox="0 0 80 44"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="80" height="44" fill="#995533" />
      <NeutralSvgLayer layer={layer} lighting={lighting} />
    </svg>
  );
}
export function MaterialSettings() {
  const t = useEditorT();
  const effect = material(useLayerValue((l) => l?.tools.material));
  const globalLight = lighting(useEditor((s) => s.artwork?.plan_config?.materialLight));
  const { previewFinish } = useEditorActions();
  const edit = useLayerEdit();
  function apply(value?: Material) {
    previewFinish(null);
    edit((draft) => {
      if (draft.type !== "text") return;
      if (value) draft.tools.material = value;
      else delete draft.tools.material;
    });
  }
  function choose(finish: Finish | "none") {
    apply(finish === "none" ? undefined : effect?.finish === finish ? effect : newMaterial(finish));
  }
  return (
    <div>
      <div className="grid grid-cols-3 gap-2" onMouseLeave={() => previewFinish(null)}>
        {(["none", ...finishes] as const).map((finish) => {
          const active = (effect?.finish ?? "none") === finish;
          return (
            <button
              type="button"
              key={finish}
              aria-pressed={active}
              className="min-w-0 cursor-pointer overflow-hidden rounded-md border border-neutral-400/50 text-xs aria-pressed:border-blue-500 aria-pressed:ring-1 aria-pressed:ring-blue-500"
              onMouseEnter={() => previewFinish(finish)}
              onClick={() => choose(finish)}
            >
              <Swatch
                effect={finish === "none" ? undefined : active ? effect : newMaterial(finish)}
                light={globalLight}
              />
              <span className="block py-1">{t(names[finish])}</span>
            </button>
          );
        })}
      </div>
      {effect && (
        <>
          <MaterialRange
            label={t("工艺强度")}
            value={effect.intensity}
            onChange={(intensity) => apply({ ...effect, intensity })}
          />
          <div className="flex items-center justify-between">
            {t("工艺颜色")}
            <ColorPicker
              disabledAlpha
              value={effect.color}
              onChange={(c) => apply({ ...effect, color: c.toHexString() })}
            />
          </div>
          {(["depth", "texture", "roughness"] as const).map((key) => (
            <MaterialRange
              key={key}
              label={t(
                ({ depth: "凹凸深度", texture: "纹理保留", roughness: "表面粗糙度" } as const)[key],
              )}
              value={effect[key]}
              onChange={(v) => apply({ ...effect, [key]: v })}
            />
          ))}
          <div className="my-2 flex items-center justify-between gap-1 text-xs">
            {t("继承全局光照")}
            <Switch
              size="small"
              aria-label={t("继承全局光照")}
              checked={!effect.lighting}
              onChange={(inherit) => {
                const next = { ...effect };
                if (inherit) delete next.lighting;
                else next.lighting = globalLight;
                apply(next);
              }}
            />
          </div>
          {effect.lighting && (
            <LightFields
              light={effect.lighting}
              change={(value) => apply({ ...effect, lighting: value })}
            />
          )}
          <Button size="small" onClick={() => apply(newMaterial(effect.finish))}>
            {t("恢复默认")}
          </Button>
        </>
      )}
      <Presets effect={effect} apply={apply} />
      <p className="mt-2 text-xs opacity-75">{t("仅模拟外观，不改变生产图稿")}</p>
    </div>
  );
}
function Presets({ effect, apply }: { effect?: Material; apply: (value: Material) => void }) {
  const t = useEditorT();
  const presets = useEditor((s) => s.artwork?.plan_config?.materialPresets);
  const { editDocument } = useEditorActions();
  const [name, setName] = useState("");
  const trimmed = name.trim();
  const list = Array.isArray(presets) ? presets : [];
  function save() {
    if (!effect || !trimmed) return;
    editDocument((draft) => {
      draft.plan_config ??= { type: 1, title: "", placeholder: "" };
      (draft.plan_config.materialPresets ??= []).push({ name: trimmed, effect });
    });
    setName("");
  }
  return (
    <div className="mt-3 border-t border-neutral-400/30 pt-2">
      <strong>{t("工艺预设")}</strong>
      {list.map((item, index) => {
        const value = material(item?.effect);
        if (!value || typeof item.name !== "string") return null;
        return (
          <div className="flex items-center justify-between" key={index}>
            <Button type="link" className="min-w-0" onClick={() => apply(value)}>
              <span className="truncate">{item.name}</span>
            </Button>
            <Button
              type="text"
              icon={<DeleteOutlined />}
              aria-label={t("删除") + " " + item.name}
              onClick={() =>
                editDocument((draft) => {
                  draft.plan_config.materialPresets?.splice(index, 1);
                })
              }
            />
          </div>
        );
      })}
      {effect && (
        <div className="mt-2 flex gap-1">
          <Input
            size="small"
            aria-label={t("名称")}
            placeholder={t("请输入名称")}
            maxLength={36}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            size="small"
            disabled={!trimmed || list.some((item) => item?.name === trimmed)}
            onClick={save}
          >
            {t("保存预设")}
          </Button>
        </div>
      )}
    </div>
  );
}
