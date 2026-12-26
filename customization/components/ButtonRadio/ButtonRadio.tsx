import { CheckIcon } from "@/components/icons/customization/common";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { ISelectOption } from "@pod/types/common";
import classNames from "classnames";
import { memo } from "react";
import styles from "./ButtonRadio.module.css";
import choiceStyles from "@pod/styles/personalization-choice.module.css";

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
            choiceStyles.choice,
            choiceStyles.textChoice,
            item.id === value && choiceStyles.selected,
            "text-ellipsis",
          )}
          style={{
            maxWidth: "100%",
            padding: "0 10px",
            marginLeft: direction === "rtl" ? "10px" : undefined,
            marginRight: direction === "rtl" ? 0 : "10px",
          }}
          aria-pressed={item.id === value}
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
          <div className={choiceStyles.checkmark}>
            <CheckIcon />
          </div>
        </div>
      ))}
    </div>
  );
});
