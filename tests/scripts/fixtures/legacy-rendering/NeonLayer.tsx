import { neonMode } from "@pod/layers/neon/spectrum";
import { SpectrumDefs } from "./SpectrumDefs";
import { ParagraphLines } from "./TextLayer";
import { useArtworkMockupContext } from "@pod/contexts/artwork/ArtworkMockupContext";
import { NeonLayer as _NeonLayer } from "@pod/layers/neon/NeonLayer";
import { TextGradientFlow, TextHaloFilter } from "./editor-neon-layer";
import { IArtworkLayer } from "@pod/types/artwork";
import { getTextAnchor } from "@pod/utils/artwork/textLayerUtils";
import { useId } from "react";
import { useArtworkFontReady } from "@pod/hooks/artwork/useArtworkFontReady";

/**
 * 霓虹灯图层
 */
export function NeonLayer({ layer }: { layer: IArtworkLayer }) {
  const { property, tools } = layer;
  const neon = property.neon!;

  // 水平对齐
  const textAnchor = getTextAnchor(layer);

  const { builtin } = useArtworkMockupContext();
  // 系统字体立即就绪；导出保留内嵌字体的同步渲染。
  const fontLoaded = useArtworkFontReady(tools.fontFamily, tools.fontUrl, builtin);

  // 当前大小和边距
  const left = tools.left,
    top = tools.top,
    width = tools.width,
    height = tools.height,
    angle = tools.angle,
    fontFamily = `'${tools.fontFamily}'`,
    fontSize = tools.__fontSize ?? tools.fontSize!,
    strokeColor = tools.stroke !== "#ffffff" ? tools.stroke : "rgb(246,246,246)";

  // A stable, instance-specific definition avoids invalidating unchanged
  // native masks on every product-preview state update.
  const svgId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const haloFilterId = `halo-filter-${layer.id}_${svgId}`,
    textGradientId = `gradient-${layer.id}_${svgId}`;

  const mode = neonMode(neon.colorCategory),
    isHalo = mode === "pulse",
    isFlow = mode === "flow";
  return (
    <>
      <defs>
        {builtin && tools.fontUrl && (
          <style>
            {`
              @font-face {
                font-family: ${fontFamily};
                src: url(${tools.fontUrl});
              }
          `}
          </style>
        )}

        {mode === "spectrum" ? (
          <SpectrumDefs
            gradient={textGradientId}
            filter={haloFilterId}
            width={width}
            height={height}
            strokeWidth={tools.strokeEnable ? tools.strokeWidth : 1}
            frozen={builtin}
          />
        ) : isFlow ? (
          <TextGradientFlow id={textGradientId} />
        ) : (
          <TextHaloFilter id={haloFilterId} color={strokeColor!} animated={isHalo} />
        )}
      </defs>

      <g
        data-canvas-neon={mode}
        transform={`translate(${left} ${top}) rotate(${angle})`}
        transformOrigin={`${width / 2} ${height / 2}`}
      >
        <text
          filter={!isFlow ? `url(#${haloFilterId})` : undefined}
          fontSize={fontSize}
          fontFamily={fontFamily}
          dominantBaseline="alphabetic"
          textAnchor={textAnchor}
          paintOrder="stroke"
          fill="none"
          stroke={
            mode === "spectrum"
              ? `url(#${textGradientId})`
              : !isFlow
                ? strokeColor
                : "rgb(148,148,155)"
          }
          strokeWidth={tools.strokeEnable ? tools.strokeWidth : undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{
            whiteSpace: "pre",
          }}
        >
          {fontLoaded && <ParagraphLines layer={layer} width={width} height={height} />}

          {isHalo && (
            <animate
              attributeName="stroke"
              dur="6s"
              values={_NeonLayer.AnimatedColors}
              repeatCount="indefinite"
            />
          )}
        </text>
        {/* 用2个text，兼容Safari浏览器 */}
        <text
          fontSize={fontSize}
          fontFamily={fontFamily}
          dominantBaseline="alphabetic"
          textAnchor={textAnchor}
          fill={!isFlow ? tools.fill : `url(#${textGradientId})`}
          style={{
            whiteSpace: "pre",
          }}
        >
          {fontLoaded && <ParagraphLines layer={layer} width={width} height={height} />}
        </text>
      </g>
    </>
  );
}
