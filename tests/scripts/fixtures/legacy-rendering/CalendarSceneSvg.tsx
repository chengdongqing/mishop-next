import { useId } from "react";
import {
  calendarHeartPath,
  type CalendarScene,
} from "@pod/components/ArtworkCanvas/calendar-scene";

/** SVG remains the explicit SVG/export implementation. The Canvas painter
 * consumes the same neutral CalendarScene without creating any SVG nodes. */
export function CalendarSceneSvg({
  scene,
  builtin = false,
  editor = false,
}: {
  scene: CalendarScene;
  builtin?: boolean;
  editor?: boolean;
}) {
  const instance = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const shadowId = `calendar-shadow-${instance}`;
  return (
    <g
      pointerEvents={editor ? "none" : undefined}
      transform={`translate(${scene.left} ${scene.top}) rotate(${scene.angle} ${(scene.width * scene.zoom) / 2} ${(scene.height * scene.zoom) / 2}) scale(${scene.zoom})`}
      style={{ fontFamily: `'${scene.fontFamily}'` }}
    >
      <defs>
        {builtin && scene.fontUrl && (
          <style>{`@font-face { font-family: '${scene.fontFamily}'; src: url(${scene.fontUrl}); }`}</style>
        )}
        {scene.shadow && (
          <filter
            id={shadowId}
            x="-50%"
            y="-50%"
            width="200%"
            height="200%"
            colorInterpolationFilters="sRGB"
            filterUnits="objectBoundingBox"
          >
            <feDropShadow {...scene.shadow} />
          </filter>
        )}
      </defs>
      <g filter={scene.shadow ? `url(#${shadowId})` : undefined}>
        <rect
          width={scene.width}
          height={scene.height}
          stroke="transparent"
          strokeWidth={0}
          fill="transparent"
        />
        {scene.commands.map((command, index) =>
          command.kind === "text" ? (
            <text
              key={index}
              x={command.x}
              y={command.y}
              fontSize={command.size}
              textAnchor={command.align}
              dominantBaseline={command.baseline}
              fontWeight={command.bold ? "bold" : "normal"}
              fontFamily={scene.fontFamily}
              fill={scene.fill}
              stroke={scene.stroke}
              strokeWidth={scene.strokeWidth || undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              paintOrder="stroke"
              style={
                command.whiteGlow
                  ? { textShadow: "0 0 3px white, 0 0 3px white, 0 0 3px white, 0 0 3px white" }
                  : undefined
              }
            >
              {command.text}
            </text>
          ) : command.kind === "heart" ? (
            <g
              key={index}
              transform={`translate(${command.x} ${command.y}) scale(${command.size / 1024})`}
            >
              <path d={calendarHeartPath} fill={command.color} />
            </g>
          ) : (
            <image
              key={index}
              href={command.url}
              x={command.x}
              y={command.y}
              width={command.size}
              height={command.size}
              preserveAspectRatio="xMidYMid slice"
            />
          ),
        )}
      </g>
    </g>
  );
}
