import { useEditorT, type EditorPhrase } from "@/i18n/admin/editor-client";
import { useLayerEdit, useLayerPropertyFields } from "../use-layer-edit";

import { CalendarLocals } from "@pod/features/(admin)/artwork-editor/layers/calendar-layer/configs";
import { SearchOutlined } from "@ant-design/icons";
import { Form, Select, Typography } from "antd";
import { useEffect } from "react";
import { SupportedLocale } from "./types";

// 语言的中文名称映射
const LOCALE_NAME_MAP: Record<SupportedLocale, EditorPhrase> = {
  "zh-CN": "简体中文",
  "zh-TW": "繁体中文",
  "en-US": "英语",
  "ja-JP": "日语",
  "ko-KR": "韩语",
  "th-TH": "泰语",
  "vi-VN": "越南语",
  "ru-RU": "俄语",
  "de-DE": "德语",
  "fr-FR": "法语",
  "es-ES": "西班牙语",
  "pt-PT": "葡萄牙语",
  "ar-SA": "阿拉伯语",
  "fa-IR": "波斯语",
  "tr-TR": "土耳其语",
  "ku-TR": "库尔德语",
  "he-IL": "希伯来语",
  "sq-AL": "阿尔巴尼亚语",
  "ca-ES": "加泰罗尼亚语",
  "sl-SI": "斯洛文尼亚语",
  "bs-BA": "波斯尼亚语",
  "et-EE": "爱沙尼亚语",
  "ro-RO": "罗马尼亚语",
  "hr-HR": "克罗地亚语",
  "bg-BG": "保加利亚语",
  "sk-SK": "斯洛伐克语",
  "be-BY": "白俄罗斯语",
  "hu-HU": "匈牙利语",
  "ga-IE": "爱尔兰语",
  "it-IT": "意大利语",
  "lv-LV": "拉脱维亚语",
  "lt-LT": "立陶宛语",
  "lb-LU": "卢森堡语",
  "mk-MK": "马其顿语",
  "mt-MT": "马耳他语",
  "el-GR": "希腊语",
  "cs-CZ": "捷克语",
  "da-DK": "丹麦语",
  "nl-NL": "荷兰语",
  "pl-PL": "波兰语",
  "fi-FI": "芬兰语",
  "sv-SE": "瑞典语",
  "is-IS": "冰岛语",
  "me-ME": "黑山语",
  "no-NO": "挪威语",
  "la-LA": "拉丁语",
};

// 语言分组显示
const groupedLocales = {
  asia: ["zh-CN", "zh-TW", "ja-JP", "ko-KR", "th-TH", "vi-VN"],
  europe: [
    "en-US",
    "fr-FR",
    "de-DE",
    "es-ES",
    "it-IT",
    "ru-RU",
    "pt-PT",
    "nl-NL",
    "pl-PL",
    "cs-CZ",
    "sv-SE",
    "da-DK",
    "fi-FI",
    "no-NO",
    "is-IS",
  ],
  middleEast: ["ar-SA", "fa-IR", "tr-TR", "ku-TR", "he-IL"],
  eastEurope: [
    "ro-RO",
    "bg-BG",
    "hr-HR",
    "sk-SK",
    "sl-SI",
    "et-EE",
    "lv-LV",
    "lt-LT",
    "hu-HU",
    "be-BY",
  ],
  other: ["el-GR", "ga-IE", "ca-ES", "sq-AL", "bs-BA", "lb-LU", "mk-MK", "mt-MT", "me-ME", "la-LA"],
};

// 语言分组标题
const groupLabels = {
  asia: "亚洲语言",
  europe: "欧洲主要语言",
  middleEast: "中东语言",
  eastEurope: "东欧语言",
  other: "其他语言",
} as const satisfies Record<string, EditorPhrase>;

export default function LocaleSelection() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const calendar = useLayerPropertyFields("calendar", ["locale"])!;

  // 在组件加载时检查日历语言设置，如果未设置则默认为英文
  useEffect(() => {
    editLayerDraft((draft) => {
      const calendar = draft.property.calendar!;

      if (!calendar.locale) {
        calendar.locale = "en-US";
      }
    });
  }, []);

  const filterOption = (input: string, option?: { value?: SupportedLocale }) => {
    if (!option || !option.value) return false;
    const value = option.value as SupportedLocale;
    const chineseName = LOCALE_NAME_MAP[value];
    if (!chineseName) return false;

    return (
      editorT(chineseName).toLowerCase().includes(input.toLowerCase()) ||
      chineseName.toLowerCase().includes(input.toLowerCase()) ||
      value.toLowerCase().includes(input.toLowerCase())
    );
  };

  return (
    <Form.Item
      label={
        <Typography.Text style={{ color: "var(--editor-text)" }}>
          {editorT("选择日历语言:")}
        </Typography.Text>
      }
    >
      <Select
        showSearch
        value={calendar.locale}
        onChange={(value) => {
          editLayerDraft((draft) => {
            const calendar = draft.property.calendar!;

            // 如果没有选择语言，默认为英文
            calendar.locale = value || "en-US";
          });
        }}
        placeholder={editorT("搜索或选择日历语言")}
        popupMatchSelectWidth={false}
        className="localeSelect"
        filterOption={filterOption}
        suffixIcon={<SearchOutlined />}
        optionFilterProp="children"
      >
        {Object.entries(groupLabels).map(([group, label]) => (
          <Select.OptGroup key={group} label={editorT(label)}>
            {Object.entries(CalendarLocals)
              .filter(([localeKey]) =>
                groupedLocales[group as keyof typeof groupedLocales]?.includes(
                  localeKey as SupportedLocale,
                ),
              )
              .sort((a, b) =>
                editorT(LOCALE_NAME_MAP[a[0] as SupportedLocale]).localeCompare(
                  editorT(LOCALE_NAME_MAP[b[0] as SupportedLocale]),
                ),
              )
              .map(([localeKey]) => (
                <Select.Option key={localeKey} value={localeKey}>
                  {editorT(LOCALE_NAME_MAP[localeKey as SupportedLocale])}
                </Select.Option>
              ))}
          </Select.OptGroup>
        ))}
      </Select>
    </Form.Item>
  );
}
