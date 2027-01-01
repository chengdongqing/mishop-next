"use client";

import { ConfigProvider, Form, type FormProps } from "antd";
import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "./category-form.module.css";

const textColor = "var(--pod-admin-text,var(--admin-text,var(--glass-ink,#333)))";
const theme = {
  components: {
    Form: {
      labelColor: textColor,
      verticalLabelPadding: "0 0 var(--resource-category-label-gap, 6px)",
      itemMarginBottom: 16,
    },
    Radio: { colorText: textColor },
  },
};

/** One field layout for the persistent resource workspace and the design
 * editor's resource dialogs. All field behavior and values remain in the
 * original Form instance supplied by its caller. */
export function ResourceCategoryForm<Values>({
  className,
  ...props
}: Omit<FormProps<Values>, "children"> & { children?: ReactNode }) {
  return (
    <ConfigProvider theme={theme}>
      <Form<Values> {...props} className={clsx(styles.categoryForm, className)} />
    </ConfigProvider>
  );
}
