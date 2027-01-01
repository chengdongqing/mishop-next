import { Slider } from "antd";
import { useEditorT } from "@/i18n/admin/editor-client";
import type { Lighting } from "@pod/utils/artwork/material";

export function MaterialRange({
  label,
  value,
  onChange,
  max = 100,
}: {
  label: string;
  value: number;
  max?: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="mt-2">
      <div className="flex justify-between text-xs">
        <span>{label}</span>
        <span className="tabular-nums">
          {value}
          {max === 360 ? "°" : "%"}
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
        label={t("光照强度")}
        value={light.power}
        onChange={(power) => change({ ...light, power })}
      />
    </>
  );
}
