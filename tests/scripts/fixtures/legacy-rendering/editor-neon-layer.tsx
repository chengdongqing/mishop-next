import { neonMode } from "@pod/layers/neon/spectrum";
import { SpectrumDefs } from "./SpectrumDefs";
import { ParagraphLines } from "./TextLayer";
import { NeonLayer as NeonLayer1 } from "@pod/layers/neon/NeonLayer";
import { IArtworkLayer } from "@pod/types/artwork";
import { BoundingRect } from "@pod/types/common";
import { getTextAnchor } from "@pod/utils/artwork/textLayerUtils";
import { useArtworkFontReady } from "@pod/hooks/artwork/useArtworkFontReady";
import React, { useId } from "react";
import { LayerPlaceholder } from "@pod/features/(admin)/artwork-editor/artwork-canvas/controls/layer-placeholder";

export default function NeonLayer({
  layer,
  zoom,
  cachedRect,
  isActive,
  onClick,
}: {
  layer: IArtworkLayer;
  zoom: number;
  cachedRect: BoundingRect | null;
  isActive: boolean;
  onClick(layer: IArtworkLayer, e: React.MouseEvent<SVGRectElement>): void;
}) {
  const { property, tools } = layer;
  const neon = property.neon!;

  // 水平对齐
  const textAnchor = getTextAnchor(layer);

  // 系统字体直接可用，自定义字体加载完成后再计算换行。
  const fontLoaded = useArtworkFontReady(tools.fontFamily, tools.fontUrl);

  // 当前大小和边距
  const left = (cachedRect?.left ?? tools.left) * zoom,
    top = (cachedRect?.top ?? tools.top) * zoom,
    width = (cachedRect?.width ?? tools.width) * zoom,
    height = (cachedRect?.height ?? tools.height) * zoom,
    angle = cachedRect?.angle ?? tools.angle,
    fontFamily = `'${tools.fontFamily}'`,
    fontSize = (tools.__fontSize ?? tools.fontSize!) * zoom,
    strokeColor = tools.stroke !== "#ffffff" ? tools.stroke : "rgb(246,246,246)";

  const svgId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  // 光晕滤镜id
  const haloFilterId = `editor-halo-${svgId}`,
    // 文本渐变id
    textGradientId = `editor-gradient-${svgId}`;

  const mode = neonMode(neon.colorCategory),
    isHalo = mode === "pulse",
    isFlow = mode === "flow";
  return (
    <>
      <g pointerEvents="none">
        <defs>
          {mode === "spectrum" ? (
            <SpectrumDefs
              gradient={textGradientId}
              filter={haloFilterId}
              width={width}
              height={height}
              strokeWidth={tools.strokeEnable ? (tools.strokeWidth ?? 1) * zoom : 1}
              zoom={zoom}
            />
          ) : isFlow ? (
            <TextGradientFlow id={textGradientId} />
          ) : (
            <TextHaloFilter id={haloFilterId} color={strokeColor!} animated={isHalo} zoom={zoom} />
          )}
        </defs>

        <g
          data-canvas-neon={mode}
          transform={`translate(${left} ${top}) rotate(${angle} ${width / 2} ${height / 2})`}
        >
          <text
            filter={!isFlow ? `url(#${haloFilterId})` : undefined}
            fontSize={fontSize}
            fontFamily={fontFamily}
            dominantBaseline="alphabetic"
            textAnchor={textAnchor}
            fill={"none"}
            paintOrder="stroke"
            stroke={
              mode === "spectrum"
                ? `url(#${textGradientId})`
                : !isFlow
                  ? strokeColor
                  : "rgb(148,148,155)"
            }
            strokeWidth={tools.strokeEnable ? tools.strokeWidth! * zoom : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              whiteSpace: "pre",
            }}
          >
            {fontLoaded && (
              <ParagraphLines
                layer={layer}
                width={width}
                height={height}
                fontSize={tools.__fontSize ?? tools.fontSize}
                zoom={zoom}
              />
            )}

            {isHalo && (
              <animate
                attributeName="stroke"
                dur="6s"
                values={NeonLayer1.AnimatedColors}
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
            {fontLoaded && (
              <ParagraphLines
                layer={layer}
                width={width}
                height={height}
                fontSize={tools.__fontSize ?? tools.fontSize}
                zoom={zoom}
              />
            )}
          </text>
        </g>
      </g>

      {/* 占位框 */}
      <LayerPlaceholder
        {...{
          layer,
          isActive,
          width,
          height,
          zoom,
          cachedRect,
          onClick(e) {
            onClick(layer, e);
          },
        }}
      />
    </>
  );
}

export function TextHaloFilter({
  id,
  color,
  animated,
  zoom = 1,
}: {
  id: string;
  color: string;
  animated: boolean;
  zoom?: number;
}) {
  return (
    <filter id={id} x="-50%" y="-50%" width="200%" height="200%">
      {/* 基础颜色 */}
      <feFlood floodColor={color} result="flood">
        {animated && (
          <>
            {/* 色彩变换动画 */}
            <animate
              attributeName="flood-color"
              dur="6s"
              values={NeonLayer1.AnimatedColors}
              repeatCount="indefinite"
            />
            {/* 忽明忽暗动画 */}
            <animate
              attributeName="flood-opacity"
              values="1;0;1;0;1"
              dur="4s"
              repeatCount="indefinite"
            />
          </>
        )}
      </feFlood>
      {/* 合成原始图形和颜色 */}
      <feComposite in="flood" in2="SourceGraphic" operator="in" result="comp" />
      {/* 创建多层光晕 */}
      <feGaussianBlur in="comp" stdDeviation={5 * zoom} result="blur1" />
      <feGaussianBlur in="comp" stdDeviation={10 * zoom} result="blur2" />
      <feGaussianBlur in="comp" stdDeviation={15 * zoom} result="blur3" />
      {/* 将所有光晕叠加 */}
      <feMerge>
        <feMergeNode in="blur1" />
        <feMergeNode in="blur2" />
        <feMergeNode in="blur3" />
        {/* 文本在最上层 */}
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  );
}

export function TextGradientFlow({ id }: { id: string }) {
  return (
    <linearGradient
      id={id}
      x1="0%"
      y1="0%"
      x2="100%"
      y2="0%"
      // 重点，铺满空缺，使其连贯
      spreadMethod={"repeat"}
    >
      {/* 渐变颜色 */}
      {NeonLayer1.Colors.filter((item) => item.id < 18).map((item, index, arr) => {
        const offset = (index / (arr.length - 1)) * 100;
        return <stop key={index} offset={`${offset}%`} stopColor={item.color} />;
      })}
      {/* 无限平移，使其看起来从右到左流动 */}
      <animate attributeName="x1" from="100%" to="-100%" dur="1s" repeatCount="indefinite" />
      <animate attributeName="x2" from="200%" to="0%" dur="1s" repeatCount="indefinite" />
    </linearGradient>
  );
}
