import { CaretDownFilled } from "@ant-design/icons";
import { Button, Popover } from "antd";
import { TooltipPlacement } from "antd/lib/tooltip";
import { ReactNode, useState } from "react";
import styles from "./DropdownButton.module.css";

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
    <div>
      <Button
        size={"large"}
        type={"primary"}
        className={styles.primaryButton}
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
            className={styles.moreActionArrow}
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
