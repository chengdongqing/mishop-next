import { PencilIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { Input } from "antd";
import { TextareaHTMLAttributes, useState } from "react";

interface TextareaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange"> {
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  showCount?: boolean;
  disabled?: boolean;
  readonly?: boolean;
  maxLength?: number;
  withPrefix?: boolean;
  gray?: boolean;
  error?: boolean;

  onChange?(value: string): void;
}

export default function Textarea({
  value: propValue,
  defaultValue,
  placeholder,
  showCount = true,
  disabled,
  readonly,
  maxLength = 500,
  withPrefix = false,
  gray = false,
  error,
  name,
  required,
  style,
  className,
  onChange,
  readOnly,
  ...rest
}: TextareaProps) {
  const [innerValue, setInnerValue] = useState(propValue ?? defaultValue ?? "");

  const value = propValue ?? innerValue;

  return (
    <div className={"relative flex"}>
      {withPrefix && (
        <PencilIcon className="pointer-events-none absolute start-[18px] top-[18px] z-1 w-4 text-[var(--color-text-muted)]" />
      )}
      <Input.TextArea
        {...rest}
        variant={gray ? "filled" : "outlined"}
        status={error ? "error" : undefined}
        aria-invalid={error || rest["aria-invalid"]}
        aria-label={rest["aria-label"] ?? (rest["aria-labelledby"] ? undefined : placeholder)}
        value={value}
        name={name}
        required={required}
        disabled={disabled}
        readOnly={readOnly ?? readonly}
        autoComplete={rest.autoComplete ?? "off"}
        placeholder={placeholder}
        maxLength={maxLength}
        className={clsx(
          "w-full min-h-20 resize-y border p-4 text-[16px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] focus-visible:outline-[length:var(--focus-width)] focus-visible:outline-[var(--color-focus)] focus-visible:outline-offset-1 disabled:text-[var(--control-disabled-text)]",
          showCount && "pb-9",
          withPrefix && "indent-[30px]",
          gray && "rounded-[var(--control-radius)]",
          error
            ? "border-[var(--color-error)] bg-[var(--color-field-error)]"
            : gray
              ? "border-transparent bg-[var(--color-field)]"
              : "border-[var(--color-border)] disabled:bg-[var(--control-disabled-bg)]",
          className,
        )}
        style={style}
        onChange={(e) => {
          const { value } = e.target;
          setInnerValue(value);
          onChange?.(value);
        }}
      />
      {showCount && (
        <div className="pointer-events-none absolute end-4 bottom-2 text-[14px] text-[var(--color-text-secondary)]">
          {[value?.length || 0, maxLength].join("/")}
        </div>
      )}
    </div>
  );
}
