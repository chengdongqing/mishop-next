import zhCN from "antd/es/date-picker/locale/zh_CN";
import zhTW from "antd/es/date-picker/locale/zh_TW";
import enUS from "antd/es/date-picker/locale/en_US";
import arEG from "antd/es/date-picker/locale/ar_EG";
import "dayjs/locale/zh-cn";
import "dayjs/locale/zh-tw";
import "dayjs/locale/ar";

export const adminCalendarLanguages = {
  "zh-CN": {
    picker: zhCN,
    dayjs: "zh-cn",
    date: "YYYY[年]MM[月]DD[日]",
    dateTime: "YYYY[年]MM[月]DD[日] HH:mm",
    month: "YYYY[\u5e74]MM[\u6708]",
    year: "YYYY[\u5e74]",
  },
  "zh-TW": {
    picker: zhTW,
    dayjs: "zh-tw",
    date: "YYYY[年]MM[月]DD[日]",
    dateTime: "YYYY[年]MM[月]DD[日] HH:mm",
    month: "YYYY[\u5e74]MM[\u6708]",
    year: "YYYY[\u5e74]",
  },
  en: {
    picker: enUS,
    dayjs: "en",
    date: "MMM D, YYYY",
    dateTime: "MMM D, YYYY HH:mm",
    month: "MMMM YYYY",
    year: "YYYY",
  },
  ar: {
    picker: arEG,
    dayjs: "ar",
    date: "D MMM YYYY",
    dateTime: "D MMM YYYY HH:mm",
    month: "MMMM YYYY",
    year: "YYYY",
  },
} as const;
