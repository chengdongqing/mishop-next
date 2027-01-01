import { QuestionCircleOutlined } from "@ant-design/icons";
import { Space, Tooltip } from "antd";
import { TooltipPlacement } from "antd/lib/tooltip";

export function ImageTooltip({
  src,
  tips,
  dark,
  placement = "bottom",
  iconClassName,
}: {
  src: string;
  tips?: string;
  dark?: boolean;
  placement?: TooltipPlacement;
  iconClassName?: string;
}) {
  return (
    <Tooltip
      styles={{
        container: {
          width: "330px",
          padding: "12px",
          backgroundColor: dark ? "#000" : "#fff",
        },
      }}
      arrow={false}
      title={
        <Space orientation={"vertical"}>
          <img style={{ width: "100%" }} src={src} alt={""} />
          {tips}
        </Space>
      }
      placement={placement}
    >
      <QuestionCircleOutlined className={iconClassName} />
    </Tooltip>
  );
}
