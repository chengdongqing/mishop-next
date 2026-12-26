import { CheckIcon } from "@/components/icons/customization/common";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { ISelectOption } from "@pod/types/common";
import classNames from "classnames";
import { memo } from "react";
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
    <div className="mt-2.5 flex flex-wrap" dir={direction}>
      {options.map((item) => (
        <div
          key={item.id}
          className={classNames(
            "mb-2.5 me-2.5 flex h-10 min-w-[60px] max-w-full cursor-pointer items-center justify-center rounded-[3px] border border-transparent bg-[var(--color-bg,#fff)] px-2.5 text-[var(--color-text-primary,#333)] shadow-[0_0_3px_rgba(0,0,0,0.2)]",
            choiceStyles.choice,
            choiceStyles.textChoice,
            item.id === value && choiceStyles.selected,
            "text-ellipsis",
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
