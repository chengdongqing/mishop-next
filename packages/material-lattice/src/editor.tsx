"use client";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  defaultSurface,
  surfaceRanges,
  texturePatterns,
  textureSlots,
  type MaterialParameters,
  type PbrSurface,
  type SurfaceRangeKey,
  type TextureSlot,
} from "./model.js";
import { materialPresets } from "./presets.js";
/** Headless, controlled editor with native defaults, optional host widgets and
 * host-owned uploads. Consumers can skin the same parameter logic without
 * taking a dependency on MiShop or Ant Design. */
export interface RangeField {
  key: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  change(value: number): void;
}
export interface MaterialEditorProps {
  value: MaterialParameters;
  onChange(value: MaterialParameters): void;
  label?(key: string): string;
  renderRange?(field: RangeField): ReactNode;
  renderSection?(field: { key: string; label: string; children: ReactNode }): ReactNode;
  renderPattern?(field: {
    label: string;
    value: PbrSurface["pattern"];
    options: { value: PbrSurface["pattern"]; label: string }[];
    change(value: PbrSurface["pattern"]): void;
  }): ReactNode;
  renderColor?(field: { label: string; value: string; change(value: string): void }): ReactNode;
  renderPreset?(field: {
    key: string;
    label: string;
    parameters: MaterialParameters;
    apply(): void;
  }): ReactNode;
  renderMap?(field: {
    slot: TextureSlot;
    label: string;
    asset?: string;
    busy: boolean;
    disabled: boolean;
    selectFile(file: File): Promise<void>;
    clear(): void;
  }): ReactNode;
  upload?(slot: TextureSlot, file: File): Promise<string>;
  preview?: ReactNode;
  onError?(error: unknown): void;
}
const labels: Record<string, string> = {
  color: "Base colour",
  metallic: "Metallic",
  roughness: "Roughness",
  depth: "Relief depth",
  texture: "Texture strength",
  opacity: "Opacity",
  transmission: "Transmission",
  ior: "Index of refraction",
  specular: "Specular",
  occlusion: "Ambient occlusion",
  emission: "Emission",
  emissionColor: "Emission colour",
  clearcoat: "Clearcoat",
  subsurface: "Subsurface",
  anisotropy: "Anisotropy",
  iridescence: "Iridescence",
  textureScale: "Texture scale",
  textureAngle: "Texture angle",
  normalStrength: "Normal strength",
  heightStrength: "Height strength",
  pattern: "Procedural texture",
  baseColor: "Base colour map",
  normal: "Normal map",
  height: "Height map",
  presets: "Presets",
  advanced: "Advanced",
  textures: "Textures",
};
export function MaterialEditor({
  value,
  onChange,
  label,
  renderRange,
  renderSection,
  renderPattern,
  renderColor,
  renderPreset,
  renderMap,
  upload,
  preview,
  onError,
}: MaterialEditorProps) {
  const [busy, setBusy] = useState<TextureSlot | null>(null);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  }, [value]);
  const t = (key: string) =>
    label?.(key) ??
    labels[key] ??
    (key.startsWith("map.") ? (labels[key.slice(4)] ?? key.slice(4)) + " map" : key);
  const surface = value.surface ?? defaultSurface();
  const updateSurface = (patch: Partial<PbrSurface>) =>
    onChange({ ...value, surface: { ...surface, ...patch } });
  const range = (
    key: string,
    val: number,
    min: number,
    max: number,
    step: number,
    change: (value: number) => void,
  ) => {
    const field = { key, label: t(key), value: val, min, max, step, change };
    return (
      <div key={key}>
        {renderRange?.(field) ?? (
          <label style={{ display: "block" }}>
            {field.label} <small>{val}</small>
            <input
              type="range"
              style={{ width: "100%" }}
              min={min}
              max={max}
              step={step}
              value={val}
              onChange={(e) => change(Number(e.target.value))}
            />
          </label>
        )}
      </div>
    );
  };
  const surfaceRange = (key: SurfaceRangeKey) =>
    range(
      key,
      surface[key],
      surfaceRanges[key][0],
      surfaceRanges[key][1],
      key === "ior" ? 0.01 : 1,
      (v) => updateSurface({ [key]: v }),
    );
  const baseRange = (key: "metallic" | "roughness" | "depth" | "texture" | "iridescence") =>
    range(key, value[key], key === "depth" ? -100 : 0, 100, 1, (v) =>
      onChange({ ...value, [key]: v }),
    );
  const color = (key: string, val: string, change: (value: string) => void) =>
    renderColor?.({ label: t(key), value: val, change }) ?? (
      <label>
        {t(key)} <input type="color" value={val} onChange={(e) => change(e.target.value)} />
      </label>
    );
  const section = (key: string, children: ReactNode, lazy = false) =>
    renderSection?.({ key, label: t(key), children }) ?? (
      <details onToggle={lazy ? (e) => setPresetsOpen(e.currentTarget.open) : undefined}>
        <summary style={{ cursor: "pointer" }}>{t(key)}</summary>
        {(!lazy || presetsOpen) && children}
      </details>
    );
  const pattern = {
    label: t("pattern"),
    value: surface.pattern,
    options: texturePatterns.map((value) => ({ value, label: t(value) })),
    change: (pattern: PbrSurface["pattern"]) => updateSurface({ pattern }),
  };
  return (
    <div data-material-lattice-editor="" style={{ display: "grid", gap: 12 }}>
      {preview}
      {section(
        "presets",
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
          {materialPresets.map((p) => (
            <div key={p.key}>
              {renderPreset?.({
                key: p.key,
                label: t(p.key),
                parameters: p.parameters,
                apply: () => onChange(structuredClone(p.parameters)),
              }) ?? (
                <button type="button" onClick={() => onChange(structuredClone(p.parameters))}>
                  {t(p.key)}
                </button>
              )}
            </div>
          ))}
        </div>,
        true,
      )}
      {color("color", value.color, (color) => onChange({ ...value, color }))}
      {(["metallic", "roughness", "depth", "texture"] as const).map(baseRange)}
      {surfaceRange("opacity")}
      {section(
        "advanced",
        <>
          {(
            [
              "specular",
              "ior",
              "transmission",
              "occlusion",
              "clearcoat",
              "subsurface",
              "anisotropy",
              "emission",
            ] as const
          ).map(surfaceRange)}
          {color("emissionColor", surface.emissionColor, (emissionColor) =>
            updateSurface({ emissionColor }),
          )}
          {baseRange("iridescence")}
        </>,
      )}
      {section(
        "textures",
        <>
          {renderPattern?.(pattern) ?? (
            <label>
              {t("pattern")}{" "}
              <select
                value={surface.pattern}
                onChange={(e) =>
                  updateSurface({ pattern: e.target.value as PbrSurface["pattern"] })
                }
              >
                {texturePatterns.map((p) => (
                  <option key={p} value={p}>
                    {t(p)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(["textureScale", "textureAngle", "normalStrength", "heightStrength"] as const).map(
            surfaceRange,
          )}
          {upload &&
            textureSlots.map((slot) => {
              const clear = () => {
                const current = latest.current,
                  maps = { ...current.surface.maps };
                delete maps[slot];
                onChange({ ...current, surface: { ...current.surface, maps } });
              };
              const selectFile = async (file: File) => {
                setBusy(slot);
                try {
                  const id = await upload(slot, file);
                  const current = latest.current;
                  onChange({
                    ...current,
                    surface: { ...current.surface, maps: { ...current.surface.maps, [slot]: id } },
                  });
                } catch (error) {
                  onError?.(error);
                } finally {
                  setBusy(null);
                }
              };
              const field = {
                slot,
                label: t("map." + slot),
                asset: surface.maps[slot],
                busy: busy === slot,
                disabled: busy !== null,
                selectFile,
                clear,
              };
              return (
                <div key={slot}>
                  {renderMap?.(field) ?? (
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                        marginTop: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <label>
                        {field.label}{" "}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={field.disabled}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) void selectFile(file);
                          }}
                        />
                      </label>
                      {field.asset && (
                        <button type="button" onClick={clear}>
                          {t("clear")}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </>,
      )}
    </div>
  );
}
