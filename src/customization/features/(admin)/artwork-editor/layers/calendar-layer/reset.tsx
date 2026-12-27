/**
 * 重置日历图层状态函数
 * 用于在关闭个性化或切换为共享模式时重置相关设置
 */
export function resetCalendarLayerState(
  calendar: import("@pod/types/artwork").IArtworkLayerProperty["calendar"] | undefined,
  isSharing = false,
) {
  if (!calendar) return;

  // 如果是切换到共享模式，关闭个性化
  if (isSharing) {
    calendar.personalization = 0;
  }

  // 重置基础设置
  calendar.title = undefined;
  calendar.highlightEnabled = true;
  calendar.highlightIcon = "heart";
  calendar.iconColor = "#ff0000";
  calendar.customImageUrl = "";
  calendar.iconScale = 1;
  calendar.iconOffsetY = 0;
  calendar.requiredOn = false;

  // 如果是切换到共享模式，重置日历相关配置
  if (isSharing) {
    // 重置一周开始设置
    calendar.firstDayOfWeek = 1;
    calendar.weekdayDisplayType = 0;
    calendar.textCase = 0;

    // 重置开关设置
    calendar.layerToggleOn = false;
    calendar.layerDefaultEnable = true;
  }

  // 重置颜色选项
  calendar.colorOption = undefined;
  calendar.colorSelectCategory = {
    value: null,
    selectID: null,
  };
  calendar.inputColorChangeOn = false;
  calendar.colorTitle = undefined;

  // 重置字体选项
  calendar.inputFontChangeOn = false;
  calendar.fontSelectCategory = {
    value: null,
    selectID: null,
  };
  calendar.fontTitle = undefined;
}
