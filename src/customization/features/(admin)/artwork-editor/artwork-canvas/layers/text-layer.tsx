import { shadowPaint } from "@pod/utils/artwork/shadow";
import { useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { newMaterial } from "@pod/utils/artwork/material";
import { MaterialPaint, paint } from "@pod/components/ArtworkMockup/components/MaterialPaint";
import { material } from "@pod/utils/artwork/material";
import {
  CurvePath,
  ImageBackgroundParagraph,
  ImageBackgroundText,
  ParagraphLines,
  paragraphLayoutData,
  renderColoredText,
} from "@pod/components/ArtworkMockup/components/TextLayer";
import { IArtworkLayer } from "@pod/types/artwork";
import { BoundingRect } from "@pod/types/common";
import { getLetterSpacing, getText, getTextAnchor } from "@pod/utils/artwork/textLayerUtils";
import { textInkTransform } from "@pod/utils/artwork/text-resize-layout";
import { useArtworkFontReady } from "@pod/hooks/artwork/useArtworkFontReady";
import React, { useId } from "react";
import { LayerPlaceholder } from "../controls/layer-control";

/**
 * 文本图层
 */
export default function TextLayer({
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
  const { tools, property } = layer;

  // 文字内容
  const text = getText(layer);
  const colors = tools.fill?.includes(",") ? tools.fill.split(",") : [];
  // 水平对齐
  const textAnchor = getTextAnchor(layer);
  // 文字间距
  const letterSpacing = getLetterSpacing(
    layer.type === "paragraph" ? { ...tools, fontSize: tools.__fontSize ?? tools.fontSize } : tools,
    // 开启自动缩放后间距缩放比例要调整
    layer.type === "text" && property.base_text?.scaleOn && property.base_text?.fixedWidth
      ? zoom * (property.base_text?.fixedWidth / tools.width)
      : zoom,
  );

  // 系统字体直接可用，自定义字体加载完成后再计算换行。
  const fontLoaded = useArtworkFontReady(tools.fontFamily, tools.fontUrl);

  // 当前大小和边距
  const left = (cachedRect?.left ?? tools.left) * zoom,
    top = (cachedRect?.top ?? tools.top) * zoom,
    width = (cachedRect?.width ?? tools.width) * zoom,
    height = (cachedRect?.height ?? tools.height) * zoom,
    angle = cachedRect?.angle ?? tools.angle,
    fontFamily = `'${tools.fontFamily}'`,
    fontSize = (tools.__fontSize ?? tools.fontSize!) * zoom;

  const svgId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const light = useEditor((state) => state.artwork?.plan_config?.materialLight);
  const hover = useEditor((state) => (isActive ? state.hoverFinish : null));
  const saved = material(tools.material);
  const effect =
    layer.type !== "text" || hover === "none"
      ? undefined
      : hover && hover !== saved?.finish
        ? newMaterial(hover)
        : saved;
  // 曲线路径元素的id
  const curvePathElId = `editor-curve-path-${svgId}`;
  // 阴影滤镜id
  const shadowFilterId = tools.shadowEnabled && `editor-text-shadow-${svgId}`;

  return (
    <>
      <g pointerEvents="none">
        <defs>
          <MaterialPaint
            id={svgId}
            effect={effect}
            size={fontSize}
            rotation={angle}
            light={light}
          />
          {shadowFilterId && (
            <filter
              id={shadowFilterId}
              x={"-50%"}
              y={"-50%"}
              width={"200%"}
              height={"200%"}
              colorInterpolationFilters={"sRGB"}
              filterUnits={"objectBoundingBox"}
            >
              <feDropShadow {...shadowPaint(tools, light, angle, zoom)} />
            </filter>
          )}
        </defs>

        {/* 段落，开启背景，但没有开启描边时，此处文本不渲染 */}
        {(layer.type === "text" ||
          !layer.property.base_paragraph?.backgroundEnabled ||
          (layer.property.base_paragraph?.backgroundEnabled &&
            !layer.property.base_paragraph?.backgroundUrl) ||
          tools.strokeEnable) && (
          <g
            // 设置偏移、旋转、纵向倾斜
            transform={`
              translate(${left} ${top})
              translate(${layer.type === "paragraph" ? width / 2 : 0} ${layer.type === "paragraph" ? height / 2 : 0})
              rotate(${angle})
              skewY(${(tools.skewEnable && !tools.curveEnable && tools.skewY) || 0})
              translate(${layer.type === "paragraph" ? -width / 2 : 0} ${layer.type === "paragraph" ? -height / 2 : 0})
            `}
          >
            {/* 曲线路径 */}
            {layer.type === "text" && (
              <CurvePath id={curvePathElId} tools={tools} zoom={zoom} isActive={isActive} />
            )}

            <g
              transform={layer.type === "text" ? textInkTransform(tools, zoom) : undefined}
              filter={shadowFilterId ? `url(#${shadowFilterId})` : undefined}
            >
              {/* 文本内容 */}
              <text
                {...paragraphLayoutData(layer, width, height, zoom)}
                // 字体大小
                fontSize={fontSize}
                // 字体
                fontFamily={fontFamily}
                // 文字颜色
                fill={tools.fill}
                {...paint(svgId, effect)}
                // 描边颜色
                stroke={
                  tools.strokeEnable && tools.strokeWidth && tools.strokeWidth > 0
                    ? tools.stroke
                    : undefined
                }
                // 描边宽度
                strokeWidth={
                  tools.strokeEnable && tools.strokeWidth && tools.strokeWidth > 0
                    ? tools.strokeWidth * zoom
                    : undefined
                }
                // 圆润描边（端点）
                strokeLinecap={"round"}
                // 圆润描边（相交处）
                strokeLinejoin={"round"}
                // 绘制顺序，先绘制描边，避免文字被覆盖
                paintOrder={"stroke"}
                // 横向对齐
                textAnchor={textAnchor}
                // 纵向对齐
                dominantBaseline={layer.type === "text" ? "central" : "alphabetic"}
                // 横向倾斜
                transform={`skewX(${(tools.skewEnable && !tools.curveEnable && tools.skewX) || 0})`}
                // 文字间距
                letterSpacing={letterSpacing}
                // 从右到左
                direction={property.individuation_paragraph?.rightToLeft ? "rtl" : undefined}
                style={{
                  // 空格原样显示
                  whiteSpace: "pre",
                }}
              >
                {layer.type === "text" ? (
                  tools.curveEnable && tools.curveRadius ? (
                    <textPath
                      href={`#${curvePathElId}`}
                      dominantBaseline={"central"}
                      startOffset={
                        textAnchor === "start" ? "0%" : textAnchor === "end" ? "100%" : "50%"
                      }
                    >
                      {effect || !colors.length ? text : renderColoredText(text, colors)}
                    </textPath>
                  ) : effect || !colors.length ? (
                    text
                  ) : (
                    renderColoredText(text, colors)
                  )
                ) : (
                  fontLoaded && (
                    <ParagraphLines
                      layer={layer}
                      width={width}
                      height={height}
                      fontSize={tools.__fontSize ?? tools.fontSize}
                      zoom={zoom}
                    />
                  )
                )}
              </text>
            </g>

            {/* 文本缩放范围边界框 */}
            <TextBoundingRect layer={layer} height={height} zoom={zoom} />
          </g>
        )}

        {/* 将图片以文字路径进行裁剪，相当于图片作为文字背景 */}
        {layer.type === "text" ? (
          effect ? null : (
            <ImageBackgroundText
              {...{
                layer,
                width,
                height,
                left,
                top,
                angle,
                fontSize,
                fontFamily,
                zoom,
              }}
            />
          )
        ) : (
          <ImageBackgroundParagraph
            {...{
              layer,
              width,
              height,
              left,
              top,
              angle,
              fontSize,
              fontFamily,
              zoom,
            }}
          />
        )}

        {/* 描边和曲线同时启用时，文字可能会被相邻文字的描边覆盖，这里在上层再绘制一次文字避免这个问题 */}
        {layer.type === "text" &&
          tools.strokeEnable &&
          tools.strokeWidth &&
          tools.strokeWidth > 0 &&
          tools.curveEnable && (
            <g
              transform={`translate(${left} ${top}) rotate(${angle}) ${textInkTransform(tools, zoom)}`}
            >
              <text
                fill={tools.fill}
                {...paint(svgId, effect)}
                fontSize={fontSize}
                fontFamily={fontFamily}
                textAnchor={textAnchor}
                dominantBaseline={"central"}
                letterSpacing={letterSpacing}
                style={{
                  // 空格原样显示
                  whiteSpace: "pre",
                }}
              >
                <textPath
                  href={`#${curvePathElId}`}
                  dominantBaseline={"central"}
                  startOffset={
                    textAnchor === "start" ? "0%" : textAnchor === "end" ? "100%" : "50%"
                  }
                >
                  {effect || !colors.length ? text : renderColoredText(text, colors)}
                </textPath>
              </text>
            </g>
          )}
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

interface TextBoundingRectProps {
  layer: IArtworkLayer;
  height: number;
  zoom: number;
}

export function TextBoundingRect(props: TextBoundingRectProps) {
  const { layer, height, zoom } = props;
  const bt = layer.property.base_text;

  if (!bt?.scaleOn || !bt.fixedWidth) {
    return null;
  }

  function calculateX() {
    const fixedWidth = bt?.fixedWidth ?? 0;

    switch (layer.tools.textAlign) {
      case "left":
        return 0;
      case "center":
        return (-fixedWidth * zoom) / 2;
      case "right":
        return -fixedWidth * zoom;
    }
  }

  const x = calculateX();
  const y = -height / 2;
  const width = bt.fixedWidth * zoom;

  return <rect x={x} y={y} width={width} height={height} fill={"none"} stroke={"#32aafb"} />;
}
