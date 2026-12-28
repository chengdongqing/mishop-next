import { CaretDownFilled } from "@ant-design/icons";
import { Button, Popover } from "antd";
import { TooltipPlacement } from "antd/lib/tooltip";
import { ReactNode, useState } from "react";

interface DropdownButtonProps {
  text: string;
  icon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  dropdownClassName?: string;
  dropdownContent?: ReactNode;
  dropdownPlacement?: TooltipPlacement;
}

export function DropdownButton(props: DropdownButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <div data-pod-save-action className="relative">
      <Button
        size={"large"}
        type={"primary"}
        data-pod-save-main
        icon={props.icon}
        loading={props.loading}
        disabled={props.disabled}
        onClick={props.onClick}
      >
        {props.text}
      </Button>
      {props.dropdownContent && (
        <Popover
          arrow={false}
          trigger="click"
          open={open}
          onOpenChange={setOpen}
          styles={{
            container: { padding: 0 },
          }}
          placement={props.dropdownPlacement}
          classNames={{
            root: props.dropdownClassName,
          }}
          content={props.dropdownContent}
        >
          <button
            type="button"
            aria-label={props.text + " 更多操作"}
            aria-expanded={open}
            data-pod-save-more
            className="absolute! end-0 top-0 bottom-0 text-white border-s border-[#808080] px-[2px] py-0 flex items-center justify-center cursor-pointer transition-all duration-[200ms] hover:opacity-70"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setOpen(false);
                e.stopPropagation();
              }
            }}
          >
            <CaretDownFilled aria-hidden="true" style={{ fontSize: 12 }} />
          </button>
        </Popover>
      )}
    </div>
  );
}
