import { CalendarLocals } from "@pod/features/(admin)/artwork-editor/layers/calendar-layer/configs";
import type { SupportedLocale } from "@pod/features/(admin)/artwork-editor/layers/calendar-layer/types";
import type { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import { shadowPaint } from "@pod/utils/artwork/shadow";
import type { Lighting } from "@pod/utils/artwork/material";

export const calendarHeartPath =
  "M529.769412 956.837647c-6.023529 0-11.806118-2.409412-16.022588-6.625882l-136.252236-136.553412c-1.807059-1.807059-177.091765-176.911059-202.270117-201.908706C101.074824 538.021647 57.524706 455.258353 49.272471 372.434824c-8.192-82.401882 20.48-160.828235 80.715294-220.762353 59.151059-58.729412 131.192471-83.365647 208.293647-71.198118 64.030118 10.059294 129.867294 45.176471 191.488 101.978353 61.620706-56.801882 127.457882-91.919059 191.427764-101.978353 77.161412-12.167529 149.202824 12.468706 208.293648 71.198118 60.295529 59.934118 88.967529 138.360471 80.775529 220.762353-8.252235 82.823529-51.802353 165.586824-126.012235 239.314823-54.814118 54.512941-335.631059 335.631059-338.522353 338.522353a22.588235 22.588235 0 0 1-15.962353 6.625882zM301.537882 127.819294c-50.416941 0-96.376471 20.239059-136.975058 60.355765-50.959059 50.296471-74.209882 113.242353-67.282824 182.151529 7.107765 71.378824 45.959529 143.721412 112.158118 209.136941 24.997647 24.696471 199.137882 197.571765 200.884706 199.318589l119.446588 118.90447c60.235294-59.934118 273.347765-271.841882 320.331294-318.223059 66.258824-65.415529 104.990118-137.758118 112.158118-209.136941 6.927059-68.909176-16.384-131.915294-67.282824-182.151529-48.790588-48.188235-105.411765-67.704471-168.056471-57.825883-59.693176 9.336471-122.398118 44.995765-181.308235 103.243295a22.528 22.528 0 0 1-31.683765 0c-58.910118-58.247529-121.615059-93.967059-181.308235-103.30353a200.824471 200.824471 0 0 0-31.081412-2.409412z";

type Text = {
  kind: "text";
  text: string;
  x: number;
  y: number;
  size: number;
  align: "start" | "middle" | "end";
  baseline: "middle" | "alphabetic";
  bold: boolean;
  whiteGlow?: boolean;
};
type Highlight = {
  kind: "image" | "heart";
  x: number;
  y: number;
  size: number;
  color?: string;
  url?: string;
};
export type CalendarCommand = Text | Highlight;
export interface CalendarScene {
  commands: CalendarCommand[];
  width: number;
  height: number;
  left: number;
  top: number;
  angle: number;
  zoom: number;
  fontFamily: string;
  fontUrl?: string;
  fill: string;
  stroke?: string;
  strokeWidth: number;
  shadow?: ReturnType<typeof shadowPaint>;
}
export interface CalendarSceneOptions {
  mode?: "editor" | "preview";
  property?: Partial<IArtworkLayerProperty>;
  linkedCalendar?: IArtworkLayer;
  rect?: BoundingRect | null;
  zoom?: number;
  left?: number;
  top?: number;
  angle?: number;
  light?: Lighting;
}

function parseDate(value?: string | null) {
  if (value) {
    const [year, month, day] = value.split("-").map(Number);
    if (Number.isFinite(year) && month >= 1 && month <= 12 && day >= 1 && day <= 31)
      return { year, month: month - 1, day };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

/** Pure calendar layout used by SVG publication/export and native Canvas.
 * Calendar cell positions, localized labels, selected-day art and shadow all
 * derive from the authored data, never from a hidden SVG element. */
export function describeCalendarScene(
  layer: IArtworkLayer,
  options: CalendarSceneOptions = {},
): CalendarScene {
  const { tools } = layer;
  const property = options.property ?? layer.property;
  const calendar = property.calendar ?? {};
  const editor = options.mode === "editor";
  const linked =
    editor && calendar.option === 2 && property.anotherLayer?.layer
      ? options.linkedCalendar?.property.calendar
      : undefined;
  const zoom = options.zoom ?? 1;
  const width = options.rect?.width ?? tools.width;
  const height = options.rect?.height ?? tools.height;
  const angle = options.angle ?? options.rect?.angle ?? tools.angle ?? 0;
  const left = options.left ?? (options.rect?.left ?? tools.left ?? 0) * zoom;
  const top = options.top ?? (options.rect?.top ?? tools.top ?? 0) * zoom;
  const {
    year,
    month,
    day: selected,
  } = parseDate(editor ? layer.property.calendar?.selectedDate : calendar.selectedDate);
  const locale = (calendar.locale || "en-US") as SupportedLocale;
  const localization = CalendarLocals[locale] ?? CalendarLocals["en-US"];
  const eastAsian = /^(zh|ko|ja)/.test(locale);
  const caseType = linked?.textCase ?? calendar.textCase ?? 0;
  const formatted = (value: string) => {
    let text =
      caseType === 1
        ? value
            .split(" ")
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(" ")
        : caseType === 2
          ? value.toLowerCase()
          : value.toUpperCase();
    if (calendar.reverseLetters) text = text.split("").reverse().join("");
    return text;
  };
  const firstDay = calendar.firstDayOfWeek ?? localization.firstDayOfWeek;
  const weekdayType = linked?.weekdayDisplayType ?? calendar.weekdayDisplayType ?? 0;
  const weekdays =
    weekdayType === 0
      ? localization.weekdayNames
      : (localization.weekdayAbbr ?? localization.weekdayNames);
  const positionX = (index: number) => width * (0.07 + index * 0.13);
  const titleSize = (36 * width) / 453;
  const weekdaySize = (24 * width) / 453;
  const daySize = (28 * width) / 453;
  const commands: CalendarCommand[] = [];
  const text = (
    value: string | number,
    x: number,
    y: number,
    size: number,
    align: Text["align"],
    baseline: Text["baseline"],
    bold: boolean,
    whiteGlow = false,
  ) =>
    commands.push({
      kind: "text",
      text: String(value),
      x,
      y,
      size,
      align,
      baseline,
      bold,
      whiteGlow,
    });
  text(
    eastAsian ? month + 1 : formatted(localization.monthNames[month]),
    width * 0.05,
    height * 0.12,
    titleSize,
    "start",
    "middle",
    true,
  );
  text(year, width * 0.85, height * 0.12, titleSize, "end", "middle", true);
  for (let i = 0; i < 7; i++)
    text(
      eastAsian ? ((i + firstDay) % 7) + 1 : formatted(weekdays[(i + firstDay) % 7]),
      positionX(i),
      height * 0.22,
      weekdaySize,
      "middle",
      "alphabetic",
      true,
    );
  const offset = (new Date(year, month, 1).getDay() - firstDay + 7) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  // Preserve historical editor/preview highlight enable semantics.
  const highlightOn = editor
    ? calendar.option === 1 && calendar.personalization === 1 && !!calendar.highlightEnabled
    : calendar.personalization === 1 && calendar.highlightEnabled !== false;
  const custom = calendar.highlightIcon === "customImage" || calendar.highlightIcon === "custom";
  const iconSettings = editor ? property.calendar : calendar;
  for (let day = 1; day <= days; day++) {
    const cell = offset + day - 1;
    const x = positionX(cell % 7),
      y = height * (0.3 + Math.floor(cell / 7) * 0.11);
    const current = day === selected;
    if (current && highlightOn) {
      if (custom && calendar.customImageUrl) {
        const size = daySize * 2 * (iconSettings?.iconScale || 1);
        commands.push({
          kind: "image",
          x: x - size / 2,
          y: y - size / 2 - (iconSettings?.iconOffsetY || 0),
          size,
          url: calendar.customImageUrl,
        });
      } else {
        const size = daySize * 2.1;
        commands.push({
          kind: "heart",
          x: x - size / 2,
          y: y - size / 2,
          size,
          color: calendar.iconColor ?? "black",
        });
      }
    }
    const whiteGlow =
      current && custom && (editor ? property.calendar?.highlightEnabled !== false : highlightOn);
    text(day, x, y, daySize, "middle", "middle", current, whiteGlow);
  }
  return {
    commands,
    width,
    height,
    left,
    top,
    angle,
    zoom,
    fontFamily: tools.fontFamily || "sans-serif",
    fontUrl: tools.fontUrl,
    fill: tools.fill || "transparent",
    stroke: tools.strokeEnable && (tools.strokeWidth ?? 0) > 0 ? tools.stroke : undefined,
    strokeWidth: tools.strokeEnable ? Math.max(0, tools.strokeWidth ?? 0) * (editor ? zoom : 1) : 0,
    shadow: tools.shadowEnabled ? shadowPaint(tools, options.light, angle) : undefined,
  };
}
