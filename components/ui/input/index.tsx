"use client";

import { EyeIcon, EyeOffIcon } from "@/components/icons";
import useToggle from "@/hooks/useToggle";
import clsx from "clsx";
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
    <div style={style} className={clsx(className, styles.container, error && styles.error)}>
      {prefix}
      <input
        {...rest}
        name={name}
        id={inputId}
        aria-invalid={error || rest["aria-invalid"]}
        value={value}
        required={required}
        readOnly={readOnly}
        disabled={disabled}
        autoComplete={rest.autoComplete ?? "off"}
        type={isPwdType && showPwd ? undefined : type}
        className={clsx(styles.input, !!placeholder && styles.with_label, {
          "cursor-pointer": clickable,
        })}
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
            "rtl:right-5",
            styles.label,
            (String(value).length > 0 || (focused && !disabled && !readOnly)) && styles.active,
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
          className={styles.icon_eye}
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
