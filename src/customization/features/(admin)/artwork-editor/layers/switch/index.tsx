import { QuestionCircleOutlined } from "@ant-design/icons";
import { Space, Switch as AntdSwitch, Tooltip } from "antd";
import { HTMLAttributes, ReactNode, useId } from "react";

interface SwitchProps extends Omit<HTMLAttributes<HTMLDivElement>, "onChange"> {
  checked?: boolean;
  label?: ReactNode;
  tooltip?: ReactNode;

  onChange(checked: boolean): void;
}

export default function Switch({ checked, label, tooltip, onChange, ...props }: SwitchProps) {
  const labelId = useId();
  return (
    <div {...props}>
      <Space>
        <AntdSwitch
          aria-labelledby={label ? labelId : undefined}
          aria-label={label ? undefined : props["aria-label"]}
          checked={!!checked}
          onChange={onChange}
        />
        {label && (
          <div id={labelId} style={{ paddingTop: "4px" }}>
            {label}
          </div>
        )}
        {tooltip && (
          <Tooltip title={tooltip}>
            <QuestionCircleOutlined className="opacity-60 cursor-pointer hover:opacity-80" />
          </Tooltip>
        )}
      </Space>
    </div>
  );
}
