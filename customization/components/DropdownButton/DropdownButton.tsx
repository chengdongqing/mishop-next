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
    <div className="relative">
      <Button
        size={"large"}
        type={"primary"}
        className="rounded-[6px]!"
        icon={props.icon}
        loading={props.loading}
        disabled={props.disabled}
        style={{
          height: "37px",
          padding: props.dropdownContent ? "0 28px 0 20px" : "0 20px",
        }}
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
            body: { padding: 0 },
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
            className="absolute! right-0 top-0 bottom-0 text-white border-l border-[#808080] px-[2px] py-0 flex items-center cursor-pointer transition-all duration-[200ms] hover:opacity-70"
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
