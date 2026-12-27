"use client";

import { EyeIcon, EyeOffIcon } from "@/components/icons";
import useToggle from "@/hooks/useToggle";
import clsx from "clsx";
import { Input as AntdInput } from "antd";
import { InputHTMLAttributes, ReactNode, useId, useState } from "react";
import styles from "./styles.module.css";

export interface InputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "prefix"
> {
  error?: boolean;
  prefix?: ReactNode;
  suffix?: ReactNode;
  clickable?: boolean;
  onChange?: (value: string) => void;
}

export default function Input({
  name,
  value: propValue,
  defaultValue,
  placeholder,
  type,
  error,
  disabled,
  readOnly,
  prefix,
  suffix,
  style,
  className,
  required,
  clickable,
  onFocus,
  onBlur,
  onChange,
  size: htmlSize,
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = rest.id ?? generatedId;
  const [focused, setFocused] = useState(false);
  const [showPwd, toggleShowPwd] = useToggle();
  const [innerValue, setInnerValue] = useState(propValue ?? defaultValue ?? "");

  const value = propValue ?? innerValue;
  const isPwdType = type === "password";

  return (
    <div
      style={style}
      className={clsx(
        className,
        "relative flex h-[var(--control-height-xl)] items-center rounded-[var(--control-radius)] border border-transparent bg-[var(--color-field)] transition-all duration-300 ease-[cubic-bezier(0.645,0.045,0.355,1)]",
        styles.container,
        error && styles.error,
      )}
    >
      {prefix}
      <AntdInput
        {...rest}
        variant="borderless"
        htmlSize={htmlSize}
        name={name}
        id={inputId}
        aria-invalid={error || rest["aria-invalid"]}
        value={value}
        required={required}
        readOnly={readOnly}
        disabled={disabled}
        autoComplete={rest.autoComplete ?? "off"}
        type={isPwdType && showPwd ? undefined : type}
        className={clsx(
          styles.input,
          placeholder && styles.floatingInput,
          "h-full min-w-0 flex-1 border-0 bg-transparent px-5 text-[17px] text-[var(--color-text-primary)] outline-none [&[type=password]]:tracking-[10px]",
          placeholder ? "pt-[30px] pb-2.5" : "py-5",
          {
            "cursor-pointer": clickable,
          },
        )}
        onChange={(e) => {
          const { value } = e.target;
          setInnerValue(value);
          onChange?.(value);
        }}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
      />
      {!!placeholder && (
        <label
          htmlFor={inputId}
          className={clsx(
            "absolute start-5 cursor-text font-normal text-[var(--color-text-secondary)] transition-all duration-150 ease-[cubic-bezier(0.4,0,0.2,1)]",
            styles.label,
            String(value).length > 0 || (focused && !disabled && !readOnly)
              ? "top-1.5 text-[12px]"
              : "top-1/2 -translate-y-1/2 text-[17px]",
          )}
        >
          {placeholder}
        </label>
      )}
      {suffix}
      {isPwdType && (
        <button
          type="button"
          disabled={disabled}
          aria-label={showPwd ? "隐藏密码" : "显示密码"}
          aria-pressed={showPwd}
          className="flex h-full w-[52px] shrink-0 cursor-pointer items-center justify-center text-[18px] text-[var(--color-text-secondary)] transition-all duration-300 ease-[cubic-bezier(0.645,0.045,0.355,1)] hover:text-[var(--color-text-primary)]"
          onClick={() => {
            toggleShowPwd();
          }}
        >
          {showPwd ? <EyeIcon className={"w-5"} /> : <EyeOffIcon className={"w-5"} />}
        </button>
      )}
    </div>
  );
}
