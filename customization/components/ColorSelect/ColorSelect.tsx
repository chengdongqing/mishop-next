import { CheckIcon } from "@/components/icons/customization/common";
import { ISelectOption } from "@pod/types/common";
import { Tooltip } from "antd";
import classNames from "classnames";
import { memo } from "react";
import styles from "./ColorSelect.module.css";
import choiceStyles from "@pod/styles/personalization-choice.module.css";

type BasicColorSelectOption = ISelectOption & {
  color: string;
};

interface ColorSelectProps<T extends BasicColorSelectOption> {
  options: T[];
  value: number;
  showTooltip?: boolean;

  onChange(option: T): void;
}

export const ColorSelect = memo(function ColorSelect<T extends BasicColorSelectOption>({
  options,
  value,
  showTooltip,
  onChange,
}: ColorSelectProps<T>) {
  return (
    <div className={styles.color_select}>
      {options.map((item) => (
        <Tooltip open={showTooltip ? undefined : false} title={item.name} key={item.id}>
          <div
            className={classNames(
              styles.color_item,
              choiceStyles.choice,
              item.id === value && choiceStyles.selected,
            )}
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
              onChange(item);
            }}
          >
            <div className={styles.inner} style={{ backgroundColor: item.color }} />
            <div className={choiceStyles.checkmark}>
              <CheckIcon />
            </div>
          </div>
        </Tooltip>
      ))}
    </div>
  );
});
