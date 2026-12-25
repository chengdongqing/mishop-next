import { useFormContext } from "@pod/contexts/front/FormContext";
import { ISelectOption } from "@pod/types/common";
import { findResourceOption } from "@pod/utils/resource-selection";
import { Select } from "antd";
import { memo } from "react";
import styles from "../ImageSelect/ImageSelect.module.css";

interface PureSelectProps<T extends ISelectOption> {
  options: T[];
  value?: number | null;
  placeholder?: string;

  onChange?(option: T): void;
}

export const PureSelect = memo(function PureSelect<T extends ISelectOption>({
  options,
  value,
  onChange,
  placeholder,
}: PureSelectProps<T>) {
  const { direction } = useFormContext();

  return (
    <Select
      aria-label={placeholder || "选择资源"}
      value={findResourceOption(options, value)?.id}
      onChange={(_, item) => {
        onChange?.(item as T);
      }}
      placeholder={placeholder}
      options={options}
      fieldNames={{ label: "name", value: "id" }}
      virtual={false}
      classNames={{
        popup: {
          root: direction === "rtl" ? styles.rtl_select : "",
        },
      }}
    />
  );
});
