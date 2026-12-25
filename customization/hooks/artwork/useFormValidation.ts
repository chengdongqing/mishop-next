import { IFormGroup } from "@pod/types/preview";
import { FormInstance } from "antd";
import { useEffect } from "react";

/**
 * 设置初始值
 */
export function useFormValidation(formGroup: IFormGroup, form: FormInstance) {
  const firstFormItem = formGroup?.children[0];

  useEffect(
    () => {
      // 如果开关关闭则不做处理
      if (firstFormItem?.type === "switch" && firstFormItem.value === false) {
        // 处理开关默认关闭的情况
        form.setFieldValue(formGroup.key, false);
        return;
      }

      // 获取指定表单项的默认值
      const item = formGroup.children.find(({ key }) => {
        return !key.endsWith("switch") && !key.endsWith("group");
      });
      if (item) {
        form.setFieldValue(formGroup.key, item.value);
      } else {
        // 处理剪贴画组，没有选中组时，在开关关闭后再打开无法进行必填校验的问题
        const groupItem = formGroup.children.find(({ key }) => {
          return key.endsWith("group");
        });
        if (groupItem && !groupItem.value) {
          form.setFieldValue(formGroup.key, null);
        }
      }
    },
    // 在初始和开关状态变化后触发
    [form, formGroup, firstFormItem?.type === "switch" && firstFormItem.value],
  );
}
