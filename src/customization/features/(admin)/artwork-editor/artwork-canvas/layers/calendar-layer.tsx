import { shadowPaint } from "@pod/utils/artwork/shadow";
import { useEditor, selectLayers } from "@pod/contexts/artwork/ArtworkEditorContext";
import { CalendarLocals } from "@pod/features/(admin)/artwork-editor/layers/calendar-layer/configs";
import { IArtworkLayer } from "@pod/types/artwork";
import { BoundingRect } from "@pod/types/common";
import { findSharedLayer } from "@pod/utils/artwork/imageLayerUtils";
import { loadFont } from "@pod/utils/text";
import React, { memo, useEffect, useId, useMemo } from "react";
import { SupportedLocale } from "../../layers/calendar-layer/types";
import { LayerPlaceholder } from "../controls/layer-control";
import { calculateTranslate } from "../utils";

interface CalendarLayerProps {
  layer: IArtworkLayer;
  zoom?: number;
  cachedRect?: BoundingRect | null;
  isActive: boolean;
  onClick: (layer: IArtworkLayer, e: React.MouseEvent<SVGRectElement>) => void;
}

const CalendarLayer = memo(function CalendarLayer({
  layer,
  zoom = 1,
  cachedRect = null,
  isActive,
  onClick,
}: CalendarLayerProps) {
  const { tools } = layer;

  // 依赖的图层
  const sharedLayer = useEditor((state) => findSharedLayer(selectLayers(state), layer.property));
  const linkedCalendar = useEditor((state) => {
    const id = (sharedLayer ?? layer).property.anotherLayer?.layer;
    if (!id) return undefined;
    return selectLayers(state).find(
      (item) => (item.id === id || item.layer_id === id) && item.type === "calendar",
    );
  });

  const property = (sharedLayer ?? layer).property;
  const calendar = property.calendar!;

  // 加载字体
  useEffect(() => {
    if (tools.fontFamily && tools.fontUrl) {
      loadFont(tools.fontFamily, tools.fontUrl);
    }
  }, [tools.fontUrl]);

  // 基础字体大小
  const baseTitleFontSize = 36;
  const baseWeekdayFontSize = 24;
  const baseDayFontSize = 28;

  // 显示尺寸和位置
  const displayWidth = (cachedRect?.width ?? tools.width) * zoom;
  const displayHeight = (cachedRect?.height ?? tools.height) * zoom;

  // 修改定位与旋转逻辑，确保围绕中心点旋转
  const { translateX, translateY } = calculateTranslate(layer, cachedRect, zoom);

  // 字体缩放计算
  const fontScaleFactor = useMemo(() => {
    const baseWidth = 453;
    const currentWidth = cachedRect?.width ?? tools.width;
    return currentWidth / baseWidth;
  }, [cachedRect?.width, tools.width]);

  const titleFontSize = baseTitleFontSize * fontScaleFactor;
  const weekdayFontSize = baseWeekdayFontSize * fontScaleFactor;
  const dayFontSize = baseDayFontSize * fontScaleFactor;

  const dateToShow = useMemo(() => {
    if (layer.property.calendar?.selectedDate) {
      // 使用直接的日期字符串处理，避免时区问题
      const dateParts = layer.property.calendar.selectedDate.split("-");
      if (dateParts.length === 3) {
        // 手动创建日期对象，强制使用年月日，避免时区转换
        const year = parseInt(dateParts[0], 10);
        const month = parseInt(dateParts[1], 10) - 1; // 月份从0开始
        const day = parseInt(dateParts[2], 10);
        return { day, month, year };
      }
    }
    // 如果没有有效的selectedDate，使用当前日期
    const now = new Date();
    return {
      day: now.getDate(),
      month: now.getMonth(),
      year: now.getFullYear(),
    };
  }, [layer.property.calendar?.selectedDate]);

  const currentDay = dateToShow.day;
  const currentMonth = dateToShow.month;
  const currentYear = dateToShow.year;

  // 本地化设置
  const locale = (property.calendar?.locale || "en-US") as SupportedLocale;
  const localization = CalendarLocals[locale] || CalendarLocals["en-US"];
  const monthNames = localization.monthNames;

  // 检查是否是东亚语言（中文、韩文、日文）
  const isEastAsianLanguage =
    locale.startsWith("zh") || locale.startsWith("ko") || locale.startsWith("ja");

  // 根据weekdayDisplayType选择星期名称显示方式
  let weekdayDisplayType =
    property.calendar?.weekdayDisplayType !== undefined ? property.calendar.weekdayDisplayType : 0; // 默认使用简写模式

  // 如果是共享模式，从源图层获取weekdayDisplayType
  if (property.calendar?.option === 2 && property.anotherLayer?.layer) {
    const sourceLayer = linkedCalendar;

    if (sourceLayer?.property?.calendar?.weekdayDisplayType !== undefined) {
      weekdayDisplayType = sourceLayer.property.calendar.weekdayDisplayType;
    }
  }

  // 根据显示类型选择使用简写还是缩写
  const weekDays =
    weekdayDisplayType === 0
      ? localization.weekdayNames // 使用简写(一个字符)
      : localization.weekdayAbbr || localization.weekdayNames; // 使用缩写(如"周日")，如果没有缩写就用简写

  // 转换文本大小写的辅助函数 - 修改为直接使用参数而非闭包变量
  const transformTextCase = (text: string): string => {
    let caseType = property.calendar?.textCase !== undefined ? property.calendar.textCase : 0; // 默认使用大写

    // 如果是共享模式，从源图层获取textCase
    if (property.calendar?.option === 2 && property.anotherLayer?.layer) {
      const sourceLayer = linkedCalendar;

      if (sourceLayer?.property?.calendar?.textCase !== undefined) {
        caseType = sourceLayer.property.calendar.textCase;
      }
    }

    switch (caseType) {
      case 1:
        return text
          .split(" ")
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
          .join(" ");
      case 2:
        return text.toLowerCase();
      case 0:
      default:
        return text.toUpperCase();
    }
  };

  // 反转字母顺序的辅助函数 - 修改为直接使用参数而非闭包变量
  const reverseString = (text: string): string => {
    const shouldReverse = property.calendar?.reverseLetters || false;
    if (shouldReverse) {
      return text.split("").reverse().join("");
    }
    return text;
  };

  // 应用大小写转换和字母反转
  const formattedMonthNames = monthNames.map((name) => reverseString(transformTextCase(name)));
  const formattedWeekDays = weekDays.map((day) => reverseString(transformTextCase(day)));

  // 根据位置计算元素的X坐标
  const getTextPositionX = (index: number, _: number, width: number) => {
    return width * (0.07 + index * 0.13);
  };

  // 计算日历起始日
  const firstDayRaw = new Date(currentYear, currentMonth, 1).getDay();
  const firstDayOfWeek =
    property.calendar?.firstDayOfWeek !== undefined
      ? property.calendar.firstDayOfWeek
      : localization.firstDayOfWeek;

  // 根据firstDayOfWeek重新组织星期的顺序
  const orderedWeekdays = useMemo(() => {
    const result = [];
    // 在这里使用正确的排序逻辑
    for (let i = 0; i < 7; i++) {
      // 从firstDayOfWeek开始，依次取7天
      const dayIndex = (i + firstDayOfWeek) % 7;
      result.push(formattedWeekDays[dayIndex]);
    }
    return result;
  }, [formattedWeekDays, firstDayOfWeek]);

  // 重新计算日历网格
  const calendarGrid = useMemo(() => {
    // 获取第一天是星期几 (0-6, 0表示周日)
    // 计算月份第一天应该在网格中的位置
    // (原始星期几 - 一周的第一天设置 + 7) % 7 得到偏移量
    const startOffset = (firstDayRaw - firstDayOfWeek + 7) % 7;

    // 获取当月总天数
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

    // 创建日历网格 (6行7列的二维数组)
    const grid = [];
    let dayCounter = 1;

    // 构建完整的日历网格
    for (let row = 0; row < 6; row++) {
      // 最多6行
      const weekRow = [];
      for (let col = 0; col < 7; col++) {
        // 7列 (一周7天)
        if (row === 0 && col < startOffset) {
          // 第一行前面的空位
          weekRow.push(null);
        } else if (dayCounter <= daysInMonth) {
          // 当月的日期
          weekRow.push(dayCounter++);
        } else {
          // 当月结束后的空位
          weekRow.push(null);
        }
      }
      grid.push(weekRow);

      // 如果已经填完当月所有日期并且下一行都是null，就不再添加行
      if (dayCounter > daysInMonth && weekRow.every((day) => day === null)) {
        break;
      }
    }

    return grid;
  }, [currentYear, currentMonth, firstDayOfWeek, firstDayRaw]);

  const svgId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  // 每个图层有自己独立的阴影滤镜
  const light = useEditor((state) =>
    tools.shadowFollowLight ? state.artwork?.plan_config?.materialLight : undefined,
  );
  const shadowFilterId = tools.shadowEnabled && `editor-calendar-shadow-${svgId}`;

  function getHighlightIcon(isSelectedDay: boolean) {
    const highlightEnabled =
      calendar?.option === 1 && calendar?.personalization === 1 && !!calendar?.highlightEnabled;
    const highlightIcon = calendar?.highlightIcon;
    const customImageUrl = calendar?.customImageUrl;
    const iconScale = property.calendar?.iconScale || 1;
    const iconOffsetY = property.calendar?.iconOffsetY || 0;

    if (!isSelectedDay || !highlightEnabled) return null;

    // 自定义图片
    if ((highlightIcon === "customImage" || highlightIcon === "custom") && customImageUrl) {
      const iconSize = dayFontSize * 2.0 * iconScale;

      return (
        <image
          href={customImageUrl}
          width={iconSize}
          height={iconSize}
          x={-iconSize / 2}
          y={-iconSize / 2 - (iconOffsetY || 0)}
          preserveAspectRatio="xMidYMid slice"
        />
      );
    }

    return (
      <g
        transform={`translate(${-dayFontSize * 1.05} ${-dayFontSize * 1.05}) scale(${(dayFontSize * 2.1) / 1024})`}
      >
        <path
          d="M529.769412 956.837647c-6.023529 0-11.806118-2.409412-16.022588-6.625882l-136.252236-136.553412c-1.807059-1.807059-177.091765-176.911059-202.270117-201.908706C101.074824 538.021647 57.524706 455.258353 49.272471 372.434824c-8.192-82.401882 20.48-160.828235 80.715294-220.762353 59.151059-58.729412 131.192471-83.365647 208.293647-71.198118 64.030118 10.059294 129.867294 45.176471 191.488 101.978353 61.620706-56.801882 127.457882-91.919059 191.427764-101.978353 77.161412-12.167529 149.202824 12.468706 208.293648 71.198118 60.295529 59.934118 88.967529 138.360471 80.775529 220.762353-8.252235 82.823529-51.802353 165.586824-126.012235 239.314823-54.814118 54.512941-335.631059 335.631059-338.522353 338.522353a22.588235 22.588235 0 0 1-15.962353 6.625882zM301.537882 127.819294c-50.416941 0-96.376471 20.239059-136.975058 60.355765-50.959059 50.296471-74.209882 113.242353-67.282824 182.151529 7.107765 71.378824 45.959529 143.721412 112.158118 209.136941 24.997647 24.696471 199.137882 197.571765 200.884706 199.318589l119.446588 118.90447c60.235294-59.934118 273.347765-271.841882 320.331294-318.223059 66.258824-65.415529 104.990118-137.758118 112.158118-209.136941 6.927059-68.909176-16.384-131.915294-67.282824-182.151529-48.790588-48.188235-105.411765-67.704471-168.056471-57.825883-59.693176 9.336471-122.398118 44.995765-181.308235 103.243295a22.528 22.528 0 0 1-31.683765 0c-58.910118-58.247529-121.615059-93.967059-181.308235-103.30353a200.824471 200.824471 0 0 0-31.081412-2.409412z"
          fill={calendar.iconColor}
        />
      </g>
    );
  }

  const fontFamily = `'${tools.fontFamily}'`;
  const effectiveFillColor = tools.fill || "transparent";

  return (
    <>
      <g
        className="calendar-layer"
        pointerEvents="none"
        transform={`translate(${translateX} ${translateY}) rotate(${cachedRect?.angle ?? tools.angle} ${displayWidth / 2} ${displayHeight / 2}) scale(${zoom})`}
      >
        {/* 阴影滤镜定义 */}
        <defs>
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
              <feDropShadow {...shadowPaint(tools, light, cachedRect?.angle ?? tools.angle)} />
            </filter>
          )}
        </defs>

        <g filter={shadowFilterId ? `url(#${shadowFilterId})` : undefined}>
          {/* 背景矩形 */}
          <rect
            width={cachedRect?.width ?? tools.width}
            height={cachedRect?.height ?? tools.height}
            stroke="transparent"
            strokeWidth={0}
            fill="transparent"
          />

          {/* 月份和年份 */}
          <g>
            <text
              x={(cachedRect?.width ?? tools.width) * 0.05}
              y={(cachedRect?.height ?? tools.height) * 0.12}
              textAnchor="start"
              dominantBaseline="middle"
              fontSize={titleFontSize}
              fontWeight="bold"
              fontFamily={fontFamily}
              fill={effectiveFillColor}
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
            >
              {isEastAsianLanguage ? currentMonth + 1 : formattedMonthNames[currentMonth]}
            </text>

            <text
              x={(cachedRect?.width ?? tools.width) * 0.85}
              y={(cachedRect?.height ?? tools.height) * 0.12}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={titleFontSize}
              fontWeight="bold"
              fontFamily={fontFamily}
              fill={effectiveFillColor}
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
            >
              {currentYear}
            </text>
          </g>

          {/* 星期标题行 - 在东亚语言中不显示 */}
          {!isEastAsianLanguage && (
            <g>
              {orderedWeekdays.map((day, index) => (
                <text
                  key={`weekday-${index}`}
                  x={getTextPositionX(index, 7, cachedRect?.width ?? tools.width)}
                  y={(cachedRect?.height ?? tools.height) * 0.22}
                  textAnchor="middle"
                  fontSize={weekdayFontSize}
                  fontWeight="bold"
                  fontFamily={fontFamily}
                  fill={effectiveFillColor}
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
                >
                  {day}
                </text>
              ))}
            </g>
          )}

          {/* 对于东亚语言，使用数字替代星期几 */}
          {isEastAsianLanguage && (
            <g>
              {[1, 2, 3, 4, 5, 6, 7].map((num, index) => {
                const adjustedNum = ((num - 1 + firstDayOfWeek) % 7) + 1;
                return (
                  <text
                    key={`weekday-num-${index}`}
                    x={getTextPositionX(index, 7, cachedRect?.width ?? tools.width)}
                    y={(cachedRect?.height ?? tools.height) * 0.22}
                    textAnchor="middle"
                    fontSize={weekdayFontSize}
                    fontWeight="bold"
                    fontFamily={fontFamily}
                    fill={effectiveFillColor}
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
                  >
                    {adjustedNum}
                  </text>
                );
              })}
            </g>
          )}

          {/* 日期网格 */}
          <g>
            {calendarGrid.map((week, rowIndex) => (
              <g key={`week-${rowIndex}`}>
                {week.map((day, colIndex) => {
                  if (day === null) return null;

                  // 根据文本方向调整列索引
                  const displayColIndex = colIndex;

                  const isSelectedDay = day === currentDay;
                  const fontSize = dayFontSize;
                  const centerX = getTextPositionX(
                    displayColIndex,
                    7,
                    cachedRect?.width ?? tools.width,
                  );
                  const centerY = (cachedRect?.height ?? tools.height) * (0.3 + rowIndex * 0.11);

                  // 检查高亮功能是否启用
                  const isHighlightEnabled = property.calendar?.highlightEnabled !== false;

                  return (
                    <g key={`day-${rowIndex}-${colIndex}`}>
                      {isSelectedDay && (
                        <g transform={`translate(${centerX}, ${centerY})`}>
                          {getHighlightIcon(isSelectedDay)}
                        </g>
                      )}
                      <text
                        x={centerX}
                        y={centerY}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={fontSize}
                        fontWeight={isSelectedDay ? "bold" : "normal"}
                        fontFamily={fontFamily}
                        fill={effectiveFillColor}
                        style={{
                          pointerEvents: "none",
                          position: "relative",
                          zIndex:
                            isSelectedDay &&
                            (property.calendar?.highlightIcon === "customImage" ||
                              property.calendar?.highlightIcon === "custom")
                              ? 10
                              : "auto",
                          textShadow:
                            isSelectedDay &&
                            isHighlightEnabled &&
                            (property.calendar?.highlightIcon === "customImage" ||
                              property.calendar?.highlightIcon === "custom")
                              ? "0 0 3px white, 0 0 3px white, 0 0 3px white, 0 0 3px white"
                              : "none",
                        }}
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
                      >
                        {day}
                      </text>
                    </g>
                  );
                })}
              </g>
            ))}
          </g>
        </g>
      </g>

      {/* 添加LayerPlaceholder组件来处理点击和选中 */}
      <LayerPlaceholder
        layer={layer}
        isActive={isActive}
        width={displayWidth}
        height={displayHeight}
        zoom={zoom}
        cachedRect={cachedRect}
        onClick={(e) => onClick(layer, e)}
      />
    </>
  );
});

export default CalendarLayer;
