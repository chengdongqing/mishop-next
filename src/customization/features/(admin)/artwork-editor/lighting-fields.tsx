import { Slider } from "antd";
import { useEditorT } from "@/i18n/admin/editor-client";
import { lighting, type Lighting } from "@pod/utils/artwork/material";

export function MaterialRange({
  label,
  value,
  onChange,
  max = 100,
  unit = max === 360 ? "°" : "%",
}: {
  label: string;
  value: number;
  max?: number;
  unit?: "%" | "°";
  onChange: (next: number) => void;
}) {
  return (
    <div className="mt-2">
      <div className="flex justify-between text-xs">
        <span>{label}</span>
        <span className="tabular-nums">
          {Number(value.toFixed(2))}
          {unit}
        </span>
      </div>
      <Slider ariaLabelForHandle={label} value={value} max={max} onChange={onChange} />
    </div>
  );
}
export function LightFields({
  light,
  change,
}: {
  light: Lighting;
  change: (value: Lighting) => void;
}) {
  const t = useEditorT();
  return (
    <>
      <MaterialRange
        label={t("光源方向")}
        value={light.angle}
        max={360}
        onChange={(angle) => change({ ...light, angle })}
      />
      <MaterialRange
        label={t("光源高度")}
        value={lighting(light).elevation}
        max={90}
        unit="°"
        onChange={(elevation) => change({ ...light, elevation })}
      />
      <MaterialRange
        label={t("光照强度")}
        value={light.power}
        onChange={(power) => change({ ...light, power })}
      />
    </>
  );
}
