"use client";

import { Input, type InputProps } from "antd";
import { forwardRef, type InputHTMLAttributes } from "react";

/** AntD styling with the real HTML input ref used by existing form and search code. */
export const FormInput = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, "prefix"> & Pick<InputProps, "variant" | "status">
>(function FormInput({ size, ...props }, ref) {
  return (
    <Input
      {...props}
      htmlSize={size}
      ref={(value) => {
        if (typeof ref === "function") ref(value?.input ?? null);
        else if (ref) ref.current = value?.input ?? null;
      }}
    />
  );
});

export const FormTextarea = Input.TextArea;
