import { useArtworkMockupContext } from "@pod/contexts/artwork/ArtworkMockupContext";
import { CalendarLocals } from "@pod/features/(admin)/artwork-editor/layers/calendar-layer/configs";
import { SupportedLocale } from "@pod/features/(admin)/artwork-editor/layers/calendar-layer/types";
import { IArtworkLayer } from "@pod/types/artwork";
import { loadFont } from "@pod/utils/text";
import { useEffect, useId, useMemo } from "react";

/**
 * 日历图层
 */
export function CalendarLayer({
  layer,
  left,
  top,
  angle,
}: {
  layer: IArtworkLayer;
  left?: number;
  top?: number;
  angle?: number;
}) {
  const { tools, property } = layer;
  const calendar = property.calendar!;

  // 解析选择的日期，避免时区问题
  const dateToShow = useMemo(() => {
    if (calendar?.selectedDate) {
      try {
        // 直接解析日期字符串，避免时区问题
        const dateParts = calendar.selectedDate.split("-");
        if (dateParts.length === 3) {
          const year = parseInt(dateParts[0], 10);
          const month = parseInt(dateParts[1], 10) - 1; // 月份从0开始
          const day = parseInt(dateParts[2], 10);
          return { day, month, year };
        }
      } catch (err) {
        console.error("日期解析错误:", err);
      }
    }

    // 如果没有有效的selectedDate，使用当前日期
    const now = new Date();
    return {
      day: now.getDate(),
      month: now.getMonth(),
      year: now.getFullYear(),
    };
  }, [calendar?.selectedDate]);

  const currentDay = dateToShow.day;
  const currentMonth = dateToShow.month;
  const currentYear = dateToShow.year;

  // 获取日历本地化设置
  const locale = (calendar?.locale || "en-US") as SupportedLocale;
  const localization = CalendarLocals[locale] || CalendarLocals["en-US"];

  // 月份名称 - 基于选择的语言
  const monthNames = localization.monthNames;

  // 检查是否是东亚语言（中文、韩文、日文）
  const isEastAsianLanguage =
    locale.startsWith("zh") || locale.startsWith("ko") || locale.startsWith("ja");

  // 根据weekdayDisplayType选择星期名称显示方式
  const weekdayDisplayType =
    calendar?.weekdayDisplayType !== undefined ? calendar.weekdayDisplayType : 0; // 默认使用简写模式

  // 根据显示类型选择使用简写还是缩写
  const weekDays =
    weekdayDisplayType === 0
      ? localization.weekdayNames // 使用简写(一个字符)
      : localization.weekdayAbbr || localization.weekdayNames; // 使用缩写(如"周一")，如果没有缩写就用简写

  // 处理文本大小写设置
  const textCase = calendar?.textCase !== undefined ? calendar.textCase : 0; // 默认使用大写

  // 字母反向设置
  const reverseLetters = calendar?.reverseLetters || false; // 默认不反转字母

  // 转换文本大小写的辅助函数
  const transformTextCase = (text: string): string => {
    switch (textCase) {
      case 1: // 首字母大写
        return text
          .split(" ")
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
          .join(" ");
      case 2: // 小写
        return text.toLowerCase();
      case 0: // 大写
      default: // 默认使用大写
        return text.toUpperCase();
    }
  };

  // 反转字母顺序的辅助函数
  const reverseString = (text: string): string => {
    if (reverseLetters) {
      return text.split("").reverse().join("");
    }
    return text;
  };

  // 应用大小写转换和字母反转
  const formattedMonthNames = monthNames.map((name) => reverseString(transformTextCase(name)));
  const formattedWeekDays = weekDays.map((day) => reverseString(transformTextCase(day)));

  // 根据位置计算元素的X坐标 - 修改参数名避免警告
  const getTextPositionX = (index: number, _: number, width: number, itemSpacing: number) => {
    return width * (0.07 + index * itemSpacing);
  };

  // 获取一周的第一天设置 - 优先使用图层属性中的设置
  const firstDayOfWeek =
    calendar?.firstDayOfWeek !== undefined ? calendar.firstDayOfWeek : localization.firstDayOfWeek;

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
    // 当月第一天 - 使用Date对象获取当月第一天是星期几
    const firstDateOfMonth = new Date(currentYear, currentMonth, 1);
    // 获取第一天是星期几 (0-6, 0表示周日)
    const firstDayWeekday = firstDateOfMonth.getDay();

    // 计算月份第一天应该在网格中的位置
    // 当firstDayOfWeek为0(周日)时，保持原样；当为1(周一)时，需要调整偏移
    const startOffset = (firstDayWeekday - firstDayOfWeek + 7) % 7;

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
      if (dayCounter > daysInMonth && row < 5) {
        const nextRowWouldBeAllNull = true;
        if (nextRowWouldBeAllNull) {
          break;
        }
      }
    }

    return grid;
  }, [currentYear, currentMonth, firstDayOfWeek]);

  // 阴影滤镜id - 重要修改：使用当前图层ID
  // 这确保即使在共享模式下，每个图层都有自己独立的阴影滤镜
  const instance = useId();
  const shadowFilterId = tools.shadowEnabled && `shadow-filter-${layer.id}_${instance}`;

  // 基础字体大小 - 与编辑区保持一致
  const baseTitleFontSize = 36;
  const baseWeekdayFontSize = 24;
  const baseDayFontSize = 28;

  // 计算字体缩放比例 - 根据实际宽度与基础宽度比例来缩放字体
  const fontScaleFactor = useMemo(() => {
    // 使用原始宽度作为基准
    const baseWidth = 453;
    // 当前图层的实际宽度
    const currentWidth = tools.width;
    // 计算比例
    return currentWidth / baseWidth;
  }, [tools.width]);

  // 计算应用缩放后的字体大小
  const titleFontSize = baseTitleFontSize * fontScaleFactor;
  const weekdayFontSize = baseWeekdayFontSize * fontScaleFactor;
  const dayFontSize = baseDayFontSize * fontScaleFactor;

  // 检查是否启用高亮图标
  const isHighlightEnabled =
    calendar?.personalization === 1 && calendar?.highlightEnabled !== false;

  // 获取选中的高亮图标
  const getHighlightIcon = (isSelectedDay: boolean) => {
    // 如果未启用高亮或不是选中的日期，则不显示图标
    if (!isSelectedDay || !isHighlightEnabled) return null;

    const highlightIcon = calendar?.highlightIcon;
    // 获取图标颜色设置，默认使用内置颜色
    const iconColor = calendar?.iconColor;

    // 如果是自定义图片
    if (
      (highlightIcon === "customImage" || highlightIcon === "custom") &&
      calendar?.customImageUrl
    ) {
      const scale = calendar.iconScale || 1.0;
      const offsetY = calendar.iconOffsetY || 0;

      // 减小图标尺寸，确保更适合显示
      const iconSize = dayFontSize * 2.0 * scale;

      return (
        <image
          href={calendar.customImageUrl}
          width={iconSize}
          height={iconSize}
          x={-iconSize / 2}
          y={-iconSize / 2 - (offsetY || 0)}
          preserveAspectRatio="xMidYMid slice" // 使用slice而不是meet，确保填充整个区域
        />
      );
    }

    return (
      <svg
        viewBox="0 0 1024 1024"
        width={dayFontSize * 2.1}
        height={dayFontSize * 2.1}
        x={-dayFontSize * 1.05}
        y={-dayFontSize * 1.05}
      >
        <path
          d="M529.769412 956.837647c-6.023529 0-11.806118-2.409412-16.022588-6.625882l-136.252236-136.553412c-1.807059-1.807059-177.091765-176.911059-202.270117-201.908706C101.074824 538.021647 57.524706 455.258353 49.272471 372.434824c-8.192-82.401882 20.48-160.828235 80.715294-220.762353 59.151059-58.729412 131.192471-83.365647 208.293647-71.198118 64.030118 10.059294 129.867294 45.176471 191.488 101.978353 61.620706-56.801882 127.457882-91.919059 191.427764-101.978353 77.161412-12.167529 149.202824 12.468706 208.293648 71.198118 60.295529 59.934118 88.967529 138.360471 80.775529 220.762353-8.252235 82.823529-51.802353 165.586824-126.012235 239.314823-54.814118 54.512941-335.631059 335.631059-338.522353 338.522353a22.588235 22.588235 0 0 1-15.962353 6.625882zM301.537882 127.819294c-50.416941 0-96.376471 20.239059-136.975058 60.355765-50.959059 50.296471-74.209882 113.242353-67.282824 182.151529 7.107765 71.378824 45.959529 143.721412 112.158118 209.136941 24.997647 24.696471 199.137882 197.571765 200.884706 199.318589l119.446588 118.90447c60.235294-59.934118 273.347765-271.841882 320.331294-318.223059 66.258824-65.415529 104.990118-137.758118 112.158118-209.136941 6.927059-68.909176-16.384-131.915294-67.282824-182.151529-48.790588-48.188235-105.411765-67.704471-168.056471-57.825883-59.693176 9.336471-122.398118 44.995765-181.308235 103.243295a22.528 22.528 0 0 1-31.683765 0c-58.910118-58.247529-121.615059-93.967059-181.308235-103.30353a200.824471 200.824471 0 0 0-31.081412-2.409412z"
          fill={iconColor}
        />
      </svg>
    );
  };

  const { builtin } = useArtworkMockupContext();

  // 加载字体
  useEffect(() => {
    if (!builtin) {
      // 加载字体到文档
      if (tools.fontFamily && tools.fontUrl) {
        loadFont(tools.fontFamily, tools.fontUrl);
      }
    }
  }, [tools.fontUrl, tools.fontFamily, builtin]);

  const fontFamily = tools.fontFamily;

  const effectiveFillColor = tools.fill || "transparent";

  return (
    <g
      transform={`translate(${left !== undefined ? left : tools.left || 0}, ${top !== undefined ? top : tools.top || 0}) rotate(${angle !== undefined ? angle : tools.angle || 0}, ${tools.width / 2}, ${tools.height / 2})`}
      style={{
        fontFamily: `'${fontFamily}'`,
      }}
    >
      <defs>
        {builtin && tools.fontUrl && (
          <style>
            {`
              @font-face {
                font-family: '${fontFamily}';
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
            <feDropShadow
              dx={tools.shadowX}
              dy={tools.shadowY}
              stdDeviation={tools.shadowBlur}
              floodColor={tools.shadowColor}
            />
          </filter>
        )}
      </defs>

      {/* 将阴影应用于整个日历图层 */}
      <g filter={shadowFilterId ? `url(#${shadowFilterId})` : undefined}>
        {/* 背景矩形 - 设置为透明背景，与编辑区一致 */}
        <rect
          width={tools.width}
          height={tools.height}
          stroke="transparent"
          strokeWidth={0}
          fill="transparent"
        />

        {/* 月份和年份 - 使用与编辑区一致的样式 */}
        <g>
          {/* 月份位置 */}
          <text
            x={tools.width * 0.05}
            y={tools.height * 0.12}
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
                ? tools.strokeWidth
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

          {/* 年份位置 */}
          <text
            x={tools.width * 0.85}
            y={tools.height * 0.12}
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
                ? tools.strokeWidth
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

        {/* 星期标题行 - 在东亚语言中不显示文字，只显示数字 */}
        {!isEastAsianLanguage ? (
          <g>
            {orderedWeekdays.map((day, index) => (
              <text
                key={`weekday-${index}`}
                x={getTextPositionX(index, 7, tools.width, 0.13)}
                y={tools.height * 0.22}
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
                    ? tools.strokeWidth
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
        ) : (
          <g>
            {[1, 2, 3, 4, 5, 6, 7].map((num, index) => {
              // 计算正确的星期顺序基于firstDayOfWeek
              const adjustedNum = ((num - 1 + firstDayOfWeek) % 7) + 1;
              return (
                <text
                  key={`weekday-num-${index}`}
                  x={getTextPositionX(index, 7, tools.width, 0.13)}
                  y={tools.height * 0.22}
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
                      ? tools.strokeWidth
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
                const isSelectedDay = day === currentDay;

                // 日期字体大小和位置
                const fontSize = dayFontSize;
                const centerX = getTextPositionX(colIndex, 7, tools.width, 0.13);
                const centerY = tools.height * (0.3 + rowIndex * 0.11);

                return (
                  <g key={`day-${rowIndex}-${colIndex}`}>
                    {/* 先渲染图标作为背景 */}
                    {isSelectedDay && isHighlightEnabled && (
                      <g transform={`translate(${centerX}, ${centerY})`}>
                        {getHighlightIcon(isSelectedDay)}
                      </g>
                    )}
                    {/* 再渲染文本确保在前景 */}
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
                        position: "relative",
                        zIndex: 2,
                        textShadow:
                          isSelectedDay &&
                          isHighlightEnabled &&
                          (calendar?.highlightIcon === "customImage" ||
                            calendar?.highlightIcon === "custom")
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
                          ? tools.strokeWidth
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
  );
}
