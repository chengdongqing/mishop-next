"use client";
import { useShopT } from "@/i18n/shop/client";
import Space from "@/components/ui/space";
import { StarIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";
import { ReactNode, useState } from "react";

interface RateProps {
  value?: number;
  defaultValue?: number;
  count?: number;
  disabled?: boolean;
  character?: ReactNode | ((value: number) => ReactNode);
  prefix?: ReactNode | ((value: number) => ReactNode);
  suffix?: ReactNode | ((value: number) => ReactNode);
  name?: string;

  onChange?(value: number): void;
}

export default function Rate({
  value: propValue,
  defaultValue = 5,
  count = 5,
  disabled,
  character = <StarIcon className={"w-6"} />,
  prefix,
  suffix,
  name,
  onChange,
}: RateProps) {
  const t = useShopT();
  const [innerValue, setInnerValue] = useState(propValue ?? defaultValue);
  const value = propValue ?? innerValue;

  const [currentValue, setCurrentValue] = useState<number>();
  const tempValue = currentValue || value || defaultValue;

  return (
    <>
      {!!name && <input name={name} key={value} type={"hidden"} defaultValue={value} />}
      <Space>
        {!!prefix && (
          <div className="mt-1 pe-4 text-[16px]">
            {typeof prefix === "function" ? prefix(tempValue) : prefix}
          </div>
        )}
        <Space
          onMouseLeave={() => {
            if (!disabled) {
              setCurrentValue(undefined);
            }
          }}
        >
          {Array(count)
            .fill(null)
            .map((_, index) => (
              <button
                key={index}
                type="button"
                aria-label={t("shopHome.rateStar", { n: index + 1 })}
                aria-pressed={value === index + 1}
                disabled={disabled}
                className={clsx(
                  "text-[20px]",
                  tempValue > index
                    ? "text-[var(--color-primary)]"
                    : "text-[rgba(0,0,0,0.06)] dark:text-[var(--color-border)]",
                  disabled ? "cursor-default" : "cursor-pointer",
                )}
                onMouseEnter={() => {
                  if (!disabled) {
                    setCurrentValue(index + 1);
                  }
                }}
                onClick={() => {
                  if (!disabled) {
                    const val = index + 1;
                    onChange?.(val);
                    setInnerValue(val);
                  }
                }}
              >
                {typeof character === "function" ? character(tempValue) : character}
              </button>
            ))}
        </Space>
        {!!suffix && (
          <div className="mt-1 ms-4 text-[14px] text-[#666] dark:text-[var(--color-text-secondary)]">
            {typeof suffix === "function" ? suffix(tempValue) : suffix}
          </div>
        )}
      </Space>
    </>
  );
}
