import { Slider, theme } from "antd";
import { useEffect, useRef, type PointerEvent } from "react";
import { useOptionalEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { useEditorT } from "@/i18n/admin/editor-client";
import { lighting, type Lighting } from "@pod/utils/artwork/material";

export function MaterialRange({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  unit = max === 360 ? "°" : "%",
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: "%" | "°" | "";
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
      <Slider
        style={{ marginInline: 16 }}
        ariaLabelForHandle={label}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={onChange}
      />
    </div>
  );
}
/** One pointer gesture updates azimuth and elevation together. Sliders remain
 * available for fine adjustment, including keyboard and assistive technology. */
export function LightDial({
  light,
  change,
}: {
  light: Lighting;
  change: (value: Lighting) => void;
}) {
  const t = useEditorT();
  const { token } = theme.useToken();
  const actions = useOptionalEditorActions();
  const beginGesture = actions?.beginGesture;
  const endGesture = actions?.endGesture;
  const active = useRef<number | null>(null);
  const last = useRef(lighting(light));
  const resolved = lighting(light);
  const radians = (resolved.angle * Math.PI) / 180;
  const radius = ((90 - resolved.elevation) / 90) * 42;
  const x = 50 + Math.cos(radians) * radius;
  const y = 50 + Math.sin(radians) * radius;

  function update(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    // The SVG is square; percentages preserve accuracy at every device ratio.
    const px = ((event.clientX - bounds.left) / bounds.width) * 100 - 50;
    const py = ((event.clientY - bounds.top) / bounds.height) * 100 - 50;
    const distance = Math.hypot(px, py);
    const elevation = Math.round(90 - (Math.min(42, distance) / 42) * 90);
    const angle =
      elevation === 90
        ? last.current.angle
        : Math.round(((Math.atan2(py, px) * 180) / Math.PI + 360) % 360) % 360;
    if (angle !== last.current.angle || elevation !== last.current.elevation) {
      last.current = { ...last.current, angle, elevation };
      change({ ...light, angle, elevation });
    }
  }

  function finish(pointerId: number) {
    if (active.current !== pointerId) return;
    active.current = null;
    endGesture?.();
  }

  useEffect(
    () => () => {
      if (active.current !== null) {
        active.current = null;
        endGesture?.();
      }
    },
    [endGesture],
  );

  return (
    <div
      style={{
        marginTop: 8,
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: 8,
        rowGap: 4,
      }}
    >
      <svg
        aria-label={t("拖动调整光源")}
        role="button"
        tabIndex={0}
        data-light-dial
        viewBox="0 0 100 100"
        className="shrink-0 cursor-grab touch-none select-none rounded-full active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{
          width: 100,
          height: 100,
          flexShrink: 0,
          touchAction: "none",
          userSelect: "none",
          borderRadius: "50%",
          outlineColor: token.colorPrimaryText,
        }}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || active.current !== null) return;
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          beginGesture?.();
          active.current = event.pointerId;
          last.current = resolved;
          // The editor already groups touchstart/end. Delay the first touch edit
          // until movement/up so its compatibility gesture cannot split history.
          if (event.pointerType !== "touch") update(event);
        }}
        onPointerMove={(event) => {
          if (active.current === event.pointerId) update(event);
        }}
        onPointerUp={(event) => {
          if (active.current === event.pointerId) {
            update(event);
            finish(event.pointerId);
          }
        }}
        onPointerCancel={(event) => finish(event.pointerId)}
        onLostPointerCapture={(event) => finish(event.pointerId)}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 15 : 5;
          let { angle, elevation } = resolved;
          switch (event.key) {
            case "ArrowLeft":
              angle = (angle - step + 360) % 360;
              break;
            case "ArrowRight":
              angle = (angle + step) % 360;
              break;
            case "ArrowUp":
              elevation = Math.min(90, elevation + step);
              break;
            case "ArrowDown":
              elevation = Math.max(0, elevation - step);
              break;
            default:
              return;
          }
          event.preventDefault();
          event.stopPropagation();
          change({ ...light, angle, elevation });
        }}
      >
        <title>{t("拖动调整光源")}</title>
        <circle
          cx="50"
          cy="50"
          r="42"
          fill={token.colorFillSecondary}
          stroke={token.colorTextSecondary}
        />
        {[28, 14].map((r) => (
          <circle
            key={r}
            cx="50"
            cy="50"
            r={r}
            stroke={token.colorTextSecondary}
            strokeDasharray="2 3"
            opacity=".55"
            fill="none"
          />
        ))}
        <path
          d="M8 50h84M50 8v84"
          stroke={token.colorTextSecondary}
          strokeWidth=".8"
          opacity=".55"
          strokeDasharray="2 3"
        />
        <circle cx="50" cy="50" r="3" fill={token.colorTextTertiary} />
        <line x1="50" y1="50" x2={x} y2={y} stroke={token.colorPrimaryText} strokeWidth="2" />
        <circle
          cx={x}
          cy={y}
          r="9"
          fill={token.colorPrimaryText}
          stroke={token.colorTextLightSolid}
          strokeWidth="1.5"
        />
        <circle cx={x} cy={y} r="3" fill={token.colorTextLightSolid} />
      </svg>
      <div
        style={{
          display: "flex",
          flex: 1,
          minWidth: 96,
          flexDirection: "column",
          gap: 4,
          fontSize: 12,
        }}
      >
        <strong>{t("拖动调整光源")}</strong>
        <span style={{ color: token.colorTextSecondary }}>{t("越靠中心，光源越高")}</span>
        <span className="tabular-nums" style={{ color: token.colorTextSecondary }}>
          {resolved.angle}° · {resolved.elevation}°
        </span>
      </div>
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
      <LightDial light={light} change={change} />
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
