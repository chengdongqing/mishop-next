import { CheckIcon } from "@/components/icons/customization/common";
import { ISelectOption } from "@pod/types/common";
import { Tooltip } from "antd";
import classNames from "classnames";
import { memo } from "react";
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
    <div className="mt-2.5 flex flex-wrap">
      {options.map((item) => (
        <Tooltip open={showTooltip ? undefined : false} title={item.name} key={item.id}>
          <div
            className={classNames(
              "mb-2.5 me-2.5 size-[50px] cursor-pointer overflow-hidden rounded-[3px] border border-transparent p-[3px] shadow-[0_0_3px_rgba(0,0,0,0.2)]",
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
            <div
              data-native-color-swatch=""
              className="size-full"
              style={{ backgroundColor: item.color }}
            />
            <div className={choiceStyles.checkmark}>
              <CheckIcon />
            </div>
          </div>
        </Tooltip>
      ))}
    </div>
  );
});
