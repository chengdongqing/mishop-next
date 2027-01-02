import { useFormContext } from "@pod/contexts/front/FormContext";
import { ISelectOption } from "@pod/types/common";
import { findResourceOption } from "@pod/utils/resource-selection";
import { Select } from "antd";
import { memo, useContext } from "react";
import { InlineNativePurchaseContext } from "@pod/features/native-product-preview/InlineNativePurchaseContext";
import { AdminCampaignPreviewContext } from "@pod/features/native-product-preview/AdminCampaignPreviewContext";
import buyerStyles from "@pod/features/(front)/styles.module.css";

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
  const buyer = useContext(InlineNativePurchaseContext);
  const admin = useContext(AdminCampaignPreviewContext);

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
          root: [
            direction === "rtl" ? "[direction:rtl]!" : "",
            buyer || admin ? buyerStyles.BuyerDropdown : "",
          ]
            .filter(Boolean)
            .join(" "),
        },
      }}
    />
  );
});
