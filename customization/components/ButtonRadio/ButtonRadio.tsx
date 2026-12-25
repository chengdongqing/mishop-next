import { CheckIcon } from "@pod/components/Icons";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { ISelectOption } from "@pod/types/common";
import classNames from "classnames";
import { memo } from "react";
import styles from "./ButtonRadio.module.css";

interface ButtonRadioProps<T extends ISelectOption> {
  options: T[];
  value: number | null;
  allowUnselect?: boolean;

  onChange(option: T | undefined): void;
}

export const ButtonRadio = memo(function ButtonRadio<T extends ISelectOption>({
  options,
  value,
  allowUnselect,
  onChange,
}: ButtonRadioProps<T>) {
  const { direction } = useFormContext();

  return (
    <div className={styles.button_radio}>
      {options.map((item) => (
        <div
          key={item.id}
          className={classNames(
            styles.color_item,
            item.id === value && styles.active,
            "text-ellipsis",
          )}
          style={{
            maxWidth: "100%",
            padding: "0 10px",
            marginLeft: direction === "rtl" ? "10px" : undefined,
            marginRight: direction === "rtl" ? 0 : "10px",
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.click();
            }
          }}
          onClick={() => {
            if (allowUnselect === false) {
              onChange(item);
            } else {
              onChange(item.id === value ? undefined : item);
            }
          }}
        >
          <span className={"text-ellipsis"}>{item.name}</span>
          <div className={styles.checkmark}>
            <CheckIcon />
          </div>
        </div>
      ))}
    </div>
  );
});
