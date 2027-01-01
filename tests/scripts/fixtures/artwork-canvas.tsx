import { CanvasContext, boxFor } from "@pod/components/ArtworkCanvas/interaction";
import { useContext, useLayoutEffect, useMemo, useState } from "react";
import { RectControl } from "@pod/components/Controls/RectControl/RectControl";
import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { ArtworkEditorContext } from "@pod/contexts/artwork/ArtworkEditorContext";
import { ArtworkMockup } from "@pod/components/ArtworkMockup/ArtworkMockup";
import {
  EditorEngineProvider,
  EngineControl,
} from "@pod/features/(admin)/artwork-editor/engine-control";
import { ArtworkReference } from "@pod/components/ArtworkCanvas/ArtworkReference";
import { finishes, newMaterial } from "@pod/utils/artwork/material";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";

// These are authored artwork assets, not serialized layer markup. Both backends
// render the same layer model, which exercises the actual preview entry point.
const picture =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#24ac74"/></svg>',
  );
const alphaShape =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="19" fill="white"/></svg>',
  );
const repositionPicture =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="40" height="40" fill="#ff8800"/><rect x="40" width="40" height="40" fill="#0055ff"/></svg>',
  );
const art: IArtwork = {
  id: 42,
  name: "Native canvas regression",
  preview_image: "",
  status: null,
  publish: true,
  type: "",
  update: false,
  width: 360,
  high: 190,
  style: "",
  clipart_categories: [],
  templates: [],
  plan_config: { type: 0, title: "", placeholder: "" },
};
function authored(
  id: number,
  type: LayerType,
  tools: Partial<IArtworkLayer["tools"]>,
  property: IArtworkLayer["property"] = {},
  url?: string,
): IArtworkLayer {
  return {
    id,
    layer_id: id,
    type,
    title: `Layer ${id}`,
    index_layer: id,
    index_preview: id,
    visible: true,
    selectable: true,
    pid: 0,
    property,
    url,
    tools: { left: 0, top: 0, width: 40, height: 40, angle: 0, ...tools },
  };
}
const alphaCrop: IArtworkLayer["property"] = {
  individuation_image: { option: ImageLayerOption.UPLOAD_PHOTO },
  imageUpload: {
    type: 3,
    customShape: { enabled: true, type: 1 as const, libraryShapeUrl: alphaShape },
  },
};
const text = { fontFamily: "Georgia", fontSize: 30, fill: "#111", textAlign: "left" as const };
function createLayers(offset: number, broken: boolean): IArtworkLayer[] {
  const angle = (10 * Math.PI) / 180;
  return [
    authored(1, LayerType.COLOR, { width: 360, height: 190, fill: "#e6c3a2" }),
    authored(2, LayerType.TEXT, {
      ...text,
      left: offset,
      top: 35,
      width: 60,
      height: 50,
      text: "LU",
      strokeEnable: true,
      stroke: "#444",
      strokeWidth: 1,
      skewEnable: true,
      skewX: 8,
      letterSpacing: 0.1,
      shadowEnabled: true,
      shadowLighting: {
        angle: 233.130102354156,
        elevation: 45,
        power: 100,
        distance: Math.hypot(3, 4),
      },
      shadowBlur: 2,
      shadowColor: "rgba(81,32,0,0.8)",
    }),
    authored(
      3,
      LayerType.IMAGE,
      { left: 120, top: 12, width: 40, height: 40, angle: 12, opacity: 0.75 },
      {},
      broken ? "/missing.png" : picture,
    ),
    authored(
      4,
      LayerType.IMAGE,
      {
        left: 198,
        top: 12,
        width: 44,
        height: 44,
        shadowEnabled: true,
        shadowLighting: { angle: 225.0, elevation: 45, power: 100, distance: Math.hypot(2, 2) },
        shadowBlur: 2,
        shadowColor: "#000",
      },
      alphaCrop,
      picture,
    ),
    authored(
      5,
      LayerType.IMAGE,
      {
        left: 260,
        top: 69,
        width: 40,
        height: 40,
        angle: 10,
        flipX: true,
        __width: 80,
        __height: 40,
        __angle: 10,
        __left: 240 + Math.cos(angle) * (offset - 18),
        __top: 69 + Math.sin(angle) * (offset - 18),
      },
      alphaCrop,
      repositionPicture,
    ),
    authored(6, LayerType.TEXT, {
      ...text,
      left: 305,
      top: 30,
      textAlign: "center",
      text: "Curve",
      fontSize: 19,
      fill: "#3b211c",
      curveEnable: true,
      curveRadius: 100,
    }),
    authored(7, LayerType.TEXT, {
      ...text,
      left: 80,
      top: 66,
      textAlign: "center",
      text: "Arc",
      fontSize: 15,
      fill: "#3b211c",
      curveEnable: true,
      curveRadius: -100,
      shadowEnabled: true,
      shadowLighting: {
        angle: 243.434948822922,
        elevation: 45,
        power: 100,
        distance: Math.hypot(2, 4),
      },
      shadowBlur: 1.5,
      shadowColor: "rgba(17,34,51,0.8)",
    }),
    authored(8, LayerType.PARAGRAPH, {
      ...text,
      left: 327,
      top: 64,
      width: 24,
      height: 32,
      angle: 4,
      text: "One\nTwo",
      fontSize: 10,
      fill: "#3b211c",
      textAlign: "center",
      lineHeight: 1.2,
      shadowEnabled: true,
      shadowLighting: {
        angle: 255.565051177078,
        elevation: 45,
        power: 100,
        distance: Math.hypot(1, 3),
      },
      shadowBlur: 1,
      shadowColor: "#223344",
    }),
    ...finishes.map((finish, i) =>
      authored(10 + i, LayerType.TEXT, {
        ...text,
        left: 12 + i * 70,
        top: 131,
        text: "Aa",
        fontSize: 28,
        material: newMaterial(finish),
      }),
    ),
    authored(
      20,
      LayerType.NEON,
      {
        fontFamily: "Arial",
        fontSize: 27,
        text: "GLOW",
        left: 180,
        top: 152,
        width: 150,
        height: 36,
        textAlign: "center",
        lineHeight: 1,
        fill: "white",
        strokeEnable: true,
        strokeWidth: 2,
      },
      { neon: { colorCategory: 18, text: "GLOW" } },
    ),
    authored(
      21,
      LayerType.NEON,
      {
        fontFamily: "Arial",
        fontSize: 28,
        text: "NEON",
        left: 10,
        top: 152,
        width: 130,
        height: 36,
        textAlign: "center",
        lineHeight: 1,
        strokeEnable: true,
        strokeWidth: 2,
        fill: "white",
      },
      { neon: { colorCategory: 19, text: "NEON" } },
    ),
  ];
}
function Pick({ select }: { select: () => void }) {
  const surface = useContext(CanvasContext);
  useLayoutEffect(() => {
    if (!surface) return;
    surface.layers.set(2, {
      box: boxFor({ left: 18, top: 10, width: 60, height: 50, angle: 0 }),
      cursor: "pointer",
      start: () => {},
      click: select,
    });
    return () => {
      surface.layers.delete(2);
    };
  }, [surface, select]);
  return null;
}
function Surface({ id, offset, move }: { id: string; offset: number; move: (x: number) => void }) {
  const [selected, select] = useState(false);
  const [rect, setRect] = useState({ left: 18, top: 10, width: 60, height: 50, angle: 0 });
  const [broken, setBroken] = useState(false);
  const editor = id === "editor";
  const layers = useMemo(() => createLayers(offset, broken), [offset, broken]);
  return (
    <>
      {editor && <button onClick={() => setBroken(!broken)}>photo</button>}
      <div
        id={id}
        data-selected={selected}
        data-x={rect.left}
        data-angle={rect.angle}
        data-width={rect.width}
        style={{ position: "relative", width: 360, height: 190, margin: 52 }}
      >
        <ArtworkMockup
          artwork={art}
          layers={layers}
          formGroups={[]}
          idSuffix={editor ? "_editor" : id === "modal" ? "_effect" : undefined}
          controls={
            editor ? (
              selected ? (
                <RectControl
                  rect={rect}
                  onChange={(value) => {
                    setRect(value);
                    move(value.left);
                  }}
                />
              ) : (
                <Pick select={() => select(true)} />
              )
            ) : undefined
          }
        />
      </div>
    </>
  );
}
function Demo() {
  const [copies, setCopies] = useState(0);
  const [x, move] = useState(18);
  return (
    <NextIntlClientProvider locale="zh-CN" messages={{}} timeZone="UTC">
      <ArtworkEditorContext artwork={null}>
        <EditorEngineProvider>
          <EngineControl />
          <button onClick={() => setCopies(1)}>one</button>
          <button onClick={() => setCopies(6)}>six</button>
          <div
            style={{
              position: "fixed",
              top: 20,
              left: 510,
              display: "grid",
              gridTemplateColumns: "repeat(2,340px)",
            }}
            id="copies"
          >
            {Array.from({ length: copies }, (_, i) => (
              <div key={i} style={{ width: 330, height: 174 }}>
                <ArtworkReference id="artwork_42">{null}</ArtworkReference>
              </div>
            ))}
          </div>
          {["editor", "preview", "modal"].map((id) => (
            <Surface key={id} id={id} offset={x} move={move} />
          ))}
        </EditorEngineProvider>
      </ArtworkEditorContext>
    </NextIntlClientProvider>
  );
}
createRoot(document.getElementById("app")!).render(<Demo />);
