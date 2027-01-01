import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { Swatch } from "@pod/features/(admin)/artwork-editor/layers/text-layer/material-settings";
import { SvgRepositioningLayer } from "@pod/features/(admin)/artwork-editor/artwork-canvas/layers/artwork-layers";
import { newMaterial } from "@pod/utils/artwork/material";
import type { IEditorClipartReposition } from "@pod/types/artwork";

const clipartUrl =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"><rect width="20" height="30" fill="#00ff00"/></svg>',
  );
const reposition = { layerId: 1, clipartUrl } as IEditorClipartReposition;
const effect = newMaterial("gold");
function Demo() {
  const [left, setLeft] = useState(10),
    [elevation, setElevation] = useState(25);
  return (
    <>
      <button id="move" onClick={() => setLeft(75)}>
        Move crop
      </button>
      <button id="light" onClick={() => setElevation(75)}>
        Raise light
      </button>
      <div id="swatch" style={{ width: 80 }}>
        <Swatch effect={effect} light={{ angle: 60, power: 80, elevation }} />
      </div>
      <svg id="crop" width={120} height={70} viewBox="0 0 120 70">
        <SvgRepositioningLayer
          reposition={reposition}
          cachedRect={{ left, top: 10, width: 30, height: 40, angle: 0 }}
        />
      </svg>
    </>
  );
}
createRoot(document.getElementById("app")!).render(<Demo />);
