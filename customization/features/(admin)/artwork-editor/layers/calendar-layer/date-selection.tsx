import { useEditorT } from "@/i18n/admin/editor-client";
import { useLayerEdit, useLayerPropertyFields } from "../use-layer-edit";

import { CalendarOutlined } from "@ant-design/icons";
import { DatePicker, Form } from "antd";
import dayjs from "dayjs";
import { useEffect } from "react";

export default function DateSelection() {
  const editorT = useEditorT();

  const editLayerDraft = useLayerEdit();

  const calendar = useLayerPropertyFields("calendar", ["selectedDate"]);

  // 初始化selectedDate，确保有一个默认值
  useEffect(() => {
    editLayerDraft((draft) => {
      const calendar = draft.property.calendar!;

      if (calendar && !calendar.selectedDate) {
        // 使用当前日期作为初始值，但只在第一次初始化时设置
        calendar.selectedDate = dayjs().format("YYYY-MM-DD");
      }
    });
  }, []); // 空依赖数组，确保只在组件首次挂载时执行一次

  return (
    <Form.Item label={editorT("默认日期(仅用于预览)")}>
      <DatePicker
        allowClear={false}
        format="YYYY-MM-DD"
        style={{ width: "100%" }}
        suffixIcon={<CalendarOutlined />}
        value={calendar?.selectedDate ? dayjs(calendar.selectedDate) : null}
        onChange={(_, date) => {
          editLayerDraft((draft) => {
            const calendar = draft.property.calendar!;

            calendar!.selectedDate = date as string;
          });
        }}
      />
    </Form.Item>
  );
}
