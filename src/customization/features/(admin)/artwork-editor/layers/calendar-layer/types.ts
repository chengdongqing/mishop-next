// 支持的语言类型
export type SupportedLocale =
  | "zh-CN" // 中文（简体）
  | "zh-TW" // 中文（繁体）
  | "en-US" // 英文（美国）
  | "ja-JP" // 日文
  | "ko-KR" // 韩文
  | "th-TH" // 泰文
  | "vi-VN" // 越语
  | "ru-RU" // 俄语
  | "de-DE" // 德语
  | "fr-FR" // 法语
  | "es-ES" // 西班牙语
  | "pt-PT" // 葡萄牙语
  | "ar-SA" // 阿拉伯语
  | "fa-IR" // 波斯语
  | "tr-TR" // 土耳其语
  | "ku-TR" // 库尔德语
  | "he-IL" // 希伯来语
  | "sq-AL" // 阿尔巴尼亚语
  | "ca-ES" // 加泰罗尼亚语
  | "sl-SI" // 斯洛文尼亚语
  | "bs-BA" // 波斯尼亚语
  | "et-EE" // 爱沙尼亚语
  | "ro-RO" // 罗马尼亚语
  | "hr-HR" // 克罗地亚语
  | "bg-BG" // 保加利亚语
  | "sk-SK" // 斯洛伐克语
  | "be-BY" // 白俄罗斯语
  | "hu-HU" // 匈牙利语
  | "ga-IE" // 爱尔兰语
  | "it-IT" // 意大利语
  | "lv-LV" // 拉脱维亚语
  | "lt-LT" // 立陶宛语
  | "lb-LU" // 卢森堡语
  | "mk-MK" // 马其顿语
  | "mt-MT" // 马耳他语
  | "el-GR" // 希腊语
  | "cs-CZ" // 捷克语
  | "da-DK" // 丹麦语
  | "nl-NL" // 荷兰语
  | "pl-PL" // 波兰语
  | "fi-FI" // 芬兰语
  | "sv-SE" // 瑞典语
  | "is-IS" // 冰岛语
  | "me-ME" // 黑山语
  | "no-NO" // 挪威语
  | "la-LA"; // 拉丁语

// 日历本地化接口
export interface CalendarLocalization {
  monthNames: string[]; // 月份名称
  weekdayNames: string[]; // 星期名称（简写，一个字符）
  weekdayAbbr: string[]; // 星期名称缩写形式（最多三个字符）
  firstDayOfWeek: number; // 一周的第一天是周几 (0-6, 0表示周日)
  displayName: string; // 语言显示名称
}
