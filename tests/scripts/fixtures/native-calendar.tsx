import { createRoot } from "react-dom/client";
import { useMemo, useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { useCanvasEngine } from "@/contexts/artwork-engine";
import {
  EditorEngineProvider,
  EngineControl,
} from "@pod/features/(admin)/artwork-editor/engine-control";
import {
  NativeCanvasSurface,
  SceneOrder,
  useSceneLayer,
} from "@pod/components/ArtworkCanvas/NativeCanvasSurface";
import { CalendarSceneSvg } from "@pod/components/ArtworkCanvas/CalendarSceneSvg";
import {
  describeCalendarScene,
  prepareCalendarPaint,
  type CalendarScene,
} from "@pod/components/ArtworkCanvas/calendar-paint";
import { LayerType } from "@pod/enums/layer";
import type { IArtworkLayer } from "@pod/types/artwork";
const icon = document.createElement("canvas");
icon.width = 120;
icon.height = 60;
const iconCtx = icon.getContext("2d")!;
iconCtx.fillStyle = "#f7c500";
iconCtx.fillRect(0, 0, 60, 60);
iconCtx.fillStyle = "#e92f48";
iconCtx.fillRect(60, 0, 60, 60);
const url = icon.toDataURL();
function layer(id: number, date: string, custom: boolean): IArtworkLayer {
  return {
    id,
    layer_id: id,
    title: "Calendar",
    pid: 0,
    index_layer: id,
    index_preview: id,
    visible: true,
    selectable: true,
    type: LayerType.CALENDAR,
    property: {
      calendar: {
        option: 1,
        personalization: 1,
        highlightEnabled: true,
        selectedDate: date,
        locale: custom ? "zh-CN" : "en-US",
        firstDayOfWeek: 1,
        weekdayDisplayType: 1,
        highlightIcon: custom ? "customImage" : "heart",
        iconColor: "#fe2050",
        customImageUrl: custom ? url : undefined,
        iconScale: 1.25,
        iconOffsetY: 3,
      },
    },
    tools: {
      left: 24 + (id - 1) * 340,
      top: 30,
      width: 330,
      height: 320,
      angle: custom ? 7 : 0,
      fontFamily: "Arial",
      fill: "#1c2532",
      strokeEnable: true,
      strokeWidth: 0.5,
      stroke: "#303030",
      shadowEnabled: true,
      shadowLighting: {
        angle: 234.462322208026 + (custom ? 7 : 0),
        elevation: 45,
        power: 100,
        distance: Math.hypot(5, 7),
      },
      shadowBlur: 2,
      shadowColor: "#4b5266",
    },
  };
}
function Native({ id, scene }: { id: number; scene: CalendarScene }) {
  const command = useMemo(() => ({ id, prepare: () => prepareCalendarPaint(scene) }), [id, scene]);
  useSceneLayer(command);
  return null;
}
function Demo() {
  const canvas = useCanvasEngine();
  const [changed, setChanged] = useState(false);
  const li = useMemo(
    () => [layer(1, changed ? "2027-01-18" : "2027-01-11", false), layer(2, "2027-02-14", true)],
    [changed],
  );
  return (
    <>
      <EngineControl />
      <button onClick={() => setChanged(!changed)}>Date change</button>
      <div id="calendar" style={{ width: 720, height: 400, background: "white" }}>
        {canvas ? (
          <NativeCanvasSurface width={720} height={400}>
            <SceneOrder ids={[1, 2]} />
            {li.map((l, index) => (
              <Native
                id={l.id}
                key={l.id}
                scene={describeCalendarScene(l, {
                  mode: index === 0 ? "editor" : "preview",
                  left: l.tools.left,
                  top: l.tools.top,
                })}
              />
            ))}
          </NativeCanvasSurface>
        ) : (
          <svg width="720" height="400" viewBox="0 0 720 400">
            {li.map((l, index) => (
              <CalendarSceneSvg
                key={l.id}
                scene={describeCalendarScene(l, {
                  mode: index === 0 ? "editor" : "preview",
                  left: l.tools.left,
                  top: l.tools.top,
                })}
              />
            ))}
          </svg>
        )}
      </div>
    </>
  );
}
createRoot(document.getElementById("app")!).render(
  <NextIntlClientProvider locale="en" messages={{}}>
    <EditorEngineProvider>
      <Demo />
    </EditorEngineProvider>
  </NextIntlClientProvider>,
);
