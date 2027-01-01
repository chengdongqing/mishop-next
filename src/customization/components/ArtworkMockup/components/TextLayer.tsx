import { shadowPaint } from "@pod/utils/artwork/shadow";
import { MaterialPaint, paint } from "@pod/components/ArtworkMockup/components/MaterialPaint";
import { material } from "@pod/utils/artwork/material";
import { wrappedTextInset } from "@pod/utils/artwork/text-sizing";
import { textInkTransform } from "@pod/utils/artwork/text-resize-layout";
import { useArtworkMockupContext } from "@pod/contexts/artwork/ArtworkMockupContext";
import { IArtworkLayer, IArtworkLayerTools } from "@pod/types/artwork";
import { getLetterSpacing, getText, getTextAnchor } from "@pod/utils/artwork/textLayerUtils";
import { generateId, isSafariOrIOS } from "@pod/utils/common";
import { createCurvePath } from "@pod/utils/geometry";
import { createWrappedLines } from "@pod/utils/text";
import { useArtworkFontReady } from "@pod/hooks/artwork/useArtworkFontReady";
import { useId, useMemo } from "react";

/**
 * 文本图层
 */
export function TextLayer({ layer }: { layer: IArtworkLayer }) {
  const { tools, property } = layer;

  // 文字内容
  const text = getText(layer);
  // 水平对齐
  const textAnchor = getTextAnchor(layer);
  // 文字间距
  const letterSpacing = getLetterSpacing(
    layer.type === "paragraph" ? { ...tools, fontSize: tools.__fontSize ?? tools.fontSize } : tools,
    // 开启自动缩放后间距缩放比例要调整
    layer.type === "text" && property.base_text?.scaleOn && property.base_text?.fixedWidth
      ? property.base_text?.fixedWidth / (tools.__width ?? tools.width)
      : 1,
  );

  const { builtin, materialLight: light } = useArtworkMockupContext();
  const effect = layer.type === "text" ? material(tools.material) : undefined;
  const svgId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  // 系统字体立即就绪；导出保留内嵌字体的同步渲染。
  const fontLoaded = useArtworkFontReady(tools.fontFamily, tools.fontUrl, builtin);

  // 当前大小和边距
  const left = tools.left,
    top = tools.top,
    width = tools.width,
    height = tools.height,
    angle = tools.angle,
    fontFamily = `'${tools.fontFamily}'`,
    fontSize = tools.__fontSize ?? tools.fontSize!;

  // 曲线路径元素的id
  const instance = useId();
  const curvePathElId = `curve-path_${layer.id}_${instance}`;
  // 阴影滤镜id
  const shadowFilterId = tools.shadowEnabled && `shadow-filter-${layer.id}_${instance}`;

  /**
   * 彩色色值列表
   */
  const colors = useMemo(() => {
    if (!tools.fill?.includes(",")) {
      return [];
    }
    return tools.fill?.split(",");
  }, [tools.fill]);

  return (
    <>
      <defs>
        <MaterialPaint id={svgId} effect={effect} size={fontSize} rotation={angle} light={light} />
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
            <feDropShadow {...shadowPaint(tools, light, angle)} />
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
            rotate(${angle})
            skewY(${(tools.skewEnable && !tools.curveEnable && tools.skewY) || 0})
            ${layer.type === "text" ? textInkTransform(tools) : ""}
          `}
          transformOrigin={layer.type === "paragraph" ? `${width / 2} ${height / 2}` : undefined}
          filter={shadowFilterId ? `url(#${shadowFilterId})` : undefined}
        >
          {/* 曲线路径 */}
          {layer.type === "text" && <CurvePath id={curvePathElId} tools={tools} />}
          {/* 文本内容 */}
          <text
            // 字体大小
            fontSize={fontSize}
            // 字体
            fontFamily={fontFamily}
            // 文字颜色
            fill={tools.fill || "transparent"}
            {...paint(svgId, effect)}
            // 描边颜色
            stroke={tools.strokeEnable ? tools.stroke : undefined}
            // 描边宽度
            strokeWidth={tools.strokeEnable ? tools.strokeWidth : undefined}
            // 圆润描边（端点）
            strokeLinecap={"round"}
            // 圆润描边（相交处）
            strokeLinejoin={"round"}
            // 绘制顺序，先绘制描边，避免文字被覆盖
            paintOrder={"stroke"}
            // 横向对齐
            textAnchor={textAnchor}
            // 纵向对齐
            dominantBaseline={layer.type === "text" ? "central" : "text-before-edge"}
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
              fontLoaded && <ParagraphLines layer={layer} width={width} height={height} />
            )}
          </text>
        </g>
      )}

      {/* 将图片以文字路径进行裁剪，相当于图片作为文字的背景 */}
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
          }}
        />
      )}

      {/*
        1.描边和曲线同时启用时，文字可能会被相邻文字的描边覆盖，这里特地在上层再绘制一次文字避免这个问题
        2.只开启了描边，svg转canvas时，需要这层文字才不被描边覆盖，可能是转换时没有处理paintOrder参数
       */}
      {layer.type === "text" && tools.strokeEnable && tools.curveEnable && (
        <g transform={`translate(${left} ${top}) rotate(${angle}) ${textInkTransform(tools)}`}>
          <text
            fill={tools.fill || "transparent"}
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
            {tools.curveEnable ? (
              <textPath
                href={`#${curvePathElId}`}
                dominantBaseline={"central"}
                startOffset={textAnchor === "start" ? "0%" : textAnchor === "end" ? "100%" : "50%"}
              >
                {effect || !colors.length ? text : renderColoredText(text, colors)}
              </textPath>
            ) : effect || !colors.length ? (
              text
            ) : (
              renderColoredText(text, colors)
            )}
          </text>
        </g>
      )}
    </>
  );
}

function renderColoredText(text: string, colors: string[]) {
  let colorIndex = 0;

  return text.split("").map((char, index) => {
    if (char === " ") {
      return char;
    }

    const currentColor = colors[colorIndex % colors.length];
    colorIndex++;

    return (
      <tspan
        key={index}
        fill={currentColor}
        dy={isSafariOrIOS && index === 0 ? "0.35em" : undefined}
      >
        {char}
      </tspan>
    );
  });
}

/**
 * 曲线路径元素
 */
export function CurvePath({
  id,
  tools,
  zoom = 1,
  isActive = false,
}: {
  id: string;
  tools: IArtworkLayerTools;
  zoom?: number;
  isActive?: boolean;
}) {
  // 曲线路径
  const curvePath = useMemo(() => {
    if (!tools.curveEnable || !tools.curveRadius) {
      return null;
    }
    return createCurvePath(tools.curveRadius, tools.fontSize! * zoom, tools.textAlign === "center");
  }, [tools.curveEnable, tools.curveRadius, tools.fontSize, tools.textAlign, zoom]);

  return (
    curvePath && (
      <path id={id} d={curvePath} fill="none" stroke={isActive ? "#00c4cc" : "transparent"} />
    )
  );
}

/**
 * 图片背景文本
 */
export function ImageBackgroundText({
  layer,
  width,
  height,
  left,
  top,
  angle,
  fontSize,
  fontFamily,
  zoom = 1,
}: {
  layer: IArtworkLayer;
  width: number;
  height: number;
  left: number;
  top: number;
  angle: number;
  fontSize: number;
  fontFamily: string;
  zoom?: number;
}) {
  const id = `clip-path_${generateId()}`;
  const tools = layer.tools;
  const property = layer.property;
  const bt = layer.property.base_text;

  // 文本如果开启了曲线则不显示
  if (tools.curveEnable) {
    return null;
  }

  // 没有启用文本背景则不显示
  if (!bt?.backgroundEnabled || !bt.backgroundUrl || width < 0 || height < 0) {
    return null;
  }

  const text = getText(layer);

  // 根据对齐方式计算水平偏移
  function getOffsetX() {
    if (tools.textAlign === "center") {
      return -width / 2;
    }
    if (tools.textAlign === "left") {
      return 0;
    }
    return -width;
  }

  const letterSpacing = getLetterSpacing(
    tools,
    // 开启自动缩放后间距缩放比例要调整
    property.base_text?.scaleOn && property.base_text?.fixedWidth
      ? property.base_text?.fixedWidth / (tools.__width ?? tools.width)
      : zoom,
  );

  return (
    <g
      transform={`translate(${left} ${top}) rotate(${angle}) skewY(${(tools.skewEnable && tools.skewY) || 0})`}
    >
      <defs>
        <clipPath id={id} clipPathUnits="userSpaceOnUse">
          <text
            fill={layer.tools.fill}
            fontSize={fontSize}
            fontFamily={fontFamily}
            textAnchor={getTextAnchor(layer)}
            dominantBaseline={"central"}
            letterSpacing={letterSpacing}
            transform={`${textInkTransform(tools, zoom)} skewX(${(tools.skewEnable && tools.skewX) || 0})`}
          >
            {text}
          </text>
        </clipPath>
      </defs>
      <image
        width={width}
        height={height}
        x={getOffsetX()}
        y={-height / 2}
        href={bt.backgroundUrl}
        clipPath={`url(#${id})`}
        imageRendering="optimizeSpeed"
        preserveAspectRatio="xMidYMid slice"
      />
    </g>
  );
}

/**
 * 图片背景段落
 */
export function ImageBackgroundParagraph({
  layer,
  width,
  height,
  left,
  top,
  angle,
  fontSize,
  fontFamily,
  zoom,
}: {
  layer: IArtworkLayer;
  width: number;
  height: number;
  left: number;
  top: number;
  angle: number;
  fontSize: number;
  fontFamily: string;
  zoom?: number;
}) {
  const id = `clip-path_${generateId()}`;
  const bp = layer.property.base_paragraph;

  if (!bp?.backgroundEnabled || !bp.backgroundUrl || width < 0 || height < 0) {
    return null;
  }

  return (
    <g transform={`translate(${left} ${top}) rotate(${angle} ${width / 2} ${height / 2})`}>
      <defs>
        <clipPath id={id} clipPathUnits="userSpaceOnUse">
          <text
            fill={layer.tools.fill}
            fontSize={fontSize}
            fontFamily={fontFamily}
            letterSpacing={getLetterSpacing(
              { ...layer.tools, fontSize: layer.tools.__fontSize ?? layer.tools.fontSize },
              zoom,
            )}
            direction={layer.property.individuation_paragraph?.rightToLeft ? "rtl" : undefined}
            textAnchor={getTextAnchor(layer)}
            dominantBaseline="text-before-edge"
          >
            <ParagraphLines
              layer={layer}
              width={width}
              height={height}
              fontSize={fontSize / (zoom ?? 1)}
              zoom={zoom}
            />
          </text>
        </clipPath>
      </defs>
      <image
        width={width}
        height={height}
        href={bp.backgroundUrl}
        clipPath={`url(#${id})`}
        imageRendering="optimizeSpeed"
        preserveAspectRatio="xMidYMid slice"
      />
    </g>
  );
}

/**
 * 段落的每一行
 */
export function ParagraphLines({
  layer,
  width,
  height,
  fontSize,
  zoom = 1,
}: {
  layer: IArtworkLayer;
  width: number;
  height: number;
  fontSize?: number | null;
  zoom?: number;
}) {
  const { tools, property } = layer;
  const verticalAlign = property.base_paragraph?.verticalAlign;

  const maxLines =
    layer.type === "paragraph"
      ? layer.property.individuation_paragraph?.inputLineLimit || undefined
      : undefined;

  const effectiveFontSize = fontSize ?? tools.__fontSize ?? tools.fontSize!;
  if (effectiveFontSize <= 0) return null;
  const strokePadding = tools.strokeEnable ? Math.max(0, tools.strokeWidth ?? 0) : 0;
  const inlinePadding = wrappedTextInset(width / zoom, effectiveFontSize, strokePadding);
  const lines = createWrappedLines({
    text: getText(layer),
    fontSize: effectiveFontSize,
    fontFamily: tools.fontFamily!,
    maxWidth: Math.max(1, width / zoom - 2 * inlinePadding),
    lineHeight: tools.lineHeight || 1,
    maxLines,
    letterSpacing:
      layer.type === "paragraph" ? getLetterSpacing({ ...tools, fontSize: effectiveFontSize }) : 0,
  });

  // 段落总高度
  const totalHeight = lines.reduce((sum, line) => sum + line.dy * zoom, 0);
  // 垂直偏移量
  const offsetY = verticalAlign === "top" ? 0 : (height - totalHeight) / 2;

  let x = inlinePadding * zoom;
  if (tools.textAlign === "center") {
    x = width / 2;
  } else if (tools.textAlign === "right") {
    x = width - inlinePadding * zoom;
  }

  return lines.map((line, index) => {
    let dy = line.dy * zoom;

    // 对第一行垂直偏移，后面的行都将相对第一行偏移
    if (index === 0) {
      dy = offsetY + dy / 1.5;
    }

    return (
      <tspan key={index} x={x} dy={dy} style={{ visibility: line.text ? undefined : "hidden" }}>
        {line.text || "."} {/* 兼容换行 */}
      </tspan>
    );
  });
}
