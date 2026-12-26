import { LayerEmitValues, useFormContext } from "@pod/contexts/front/FormContext";
import { useFormValidation } from "@pod/hooks/artwork";
import { ParagraphLinesDisplay } from "@pod/features/(admin)/artwork-editor/preview-panel/customization-form";
import { IFormGroup } from "@pod/types/preview";
import PreviewFormItem from "@pod/utils/artwork/PreviewFormItem";
import { usePreviewSnapshot } from "@pod/hooks/artwork/usePreviewSession";
import type { PreviewSession } from "@pod/stores/preview/preview-session";
import { useMemoizedFn } from "ahooks";
import { EventEmitter } from "ahooks/lib/useEventEmitter";
import { Form, FormInstance, Space } from "antd";
import { memo, startTransition, useEffect } from "react";
import { useShopT } from "@/i18n/shop/client";
import styles from "./styles.module.css";

const FormGroup = memo(function FormGroup({
  formGroup,
  form,
  emitter,
  onChange,
  session,
}: {
  formGroup: IFormGroup;
  form: FormInstance;
  emitter: EventEmitter<LayerEmitValues>;
  onChange: () => void;
  session: PreviewSession;
}) {
  useFormValidation(formGroup, form);
  const view = usePreviewSnapshot(session, () => session.getFieldView(formGroup.key)) ?? formGroup;
  const { direction } = useFormContext();
  const t = useShopT();
  const requiredMessage = t("shop.customFieldRequired");
  useEffect(() => {
    // AntD retains displayed validation text until revalidation. Translate an
    // already visible error when the locale changes without touching untouched
    // fields, values or required-state semantics.
    const errors = form.getFieldError(formGroup.key);
    if (errors.length && !errors.includes(requiredMessage)) {
      // Validation rejection is expected: AntD retains and displays the error.
      void form.validateFields([formGroup.key]).catch(() => {});
    }
  }, [form, formGroup.key, requiredMessage]);

  const handleChange = useMemoizedFn((groupKey: string, itemKey: string, value: unknown) => {
    session.publish();

    if (!itemKey.endsWith("group")) {
      form.setFieldValue(groupKey, value);
      form.validateFields([groupKey]);
    } else {
      // 切换剪贴画组+子级取消选中相关问题处理
      const formItem = formGroup.children.find((item) => item.key.endsWith("clipart"));
      if (!form.getFieldValue(groupKey) && formItem?.value) {
        form.setFieldValue(groupKey, formItem?.value);
        form.validateFields([groupKey]);
      }
    }

    startTransition(onChange);
  });

  emitter.useSubscription(({ layerId, formKey, value }) => {
    if (layerId === formGroup.layerId) {
      handleChange(formGroup.key, formKey, value);
    }
  });

  return (
    <div
      data-native-form-field={formGroup.key}
      tabIndex={-1}
      role="group"
      aria-labelledby={`form-item_${formGroup.key}`}
    >
      <Form.Item
        label={<FormItemLabel formGroup={view} direction={direction} />}
        name={formGroup.key}
        required={false}
        rules={[
          {
            required: view.required,
            message: requiredMessage,
          },
        ]}
      >
        <Space direction={"vertical"} style={{ width: "100%" }}>
          {view.children.map((formItem) => (
            <PreviewFormItem
              key={formItem.key}
              formItem={formItem}
              formGroup={formGroup}
              session={session}
              direction={direction}
              onChange={handleChange}
            />
          ))}
        </Space>
      </Form.Item>
    </div>
  );
});

export const FormItemLabel = function ({
  formGroup,
  direction,
}: {
  formGroup: IFormGroup;
  direction?: string;
}) {
  return (
    <div className={styles.FormItemLabel} id={`form-item_${formGroup.key}`}>
      <span className={styles.label}>{formGroup.label}</span>
      {!!formGroup.extra && <span>{formGroup.extra}</span>}
      <ParagraphLinesDisplay formGroup={formGroup} />
      {formGroup.required && (
        <span
          className={styles.requiredMask}
          style={{
            color: "red",
            marginLeft: direction === "rtl" ? undefined : "4px",
            marginRight: direction === "rtl" ? "4px" : undefined,
          }}
        >
          *
        </span>
      )}
    </div>
  );
};

export default FormGroup;
