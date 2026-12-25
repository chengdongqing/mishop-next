"use client";
import { useShopT } from "@/i18n/shop/client";
import Space from "@/components/ui/space";
import { StarIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";
import { ReactNode, useState } from "react";
import styles from "./styles.module.css";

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
          <div className={styles.prefix}>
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
                  styles.item,
                  tempValue > index && styles.active,
                  disabled && styles.disabled,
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
          <div className={styles.suffix}>
            {typeof suffix === "function" ? suffix(tempValue) : suffix}
          </div>
        )}
      </Space>
    </>
  );
}
