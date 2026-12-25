import Icon from "@ant-design/icons";
import { CustomIconComponentProps } from "@ant-design/icons/es/components/Icon";
import { SVGProps } from "react";

function PaintBrushSvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      width="20"
      height="20"
      fill="currentColor"
      viewBox="0 0 446.7 446.7"
      xmlns="http://www.w3.org/2000/svg"
      filter={"drop-shadow(2px 2px 4px rgba(0, 0, 0, 0.5))"}
    >
      <path d="M417.6 33.7c-21.9-21.9-57.3-21.9-79.1 0L246.2 126 233 112.9c-7.3-7.3-19.1-7.3-26.4 0-7.3 7.3-7.3 19.1 0 26.4l105.5 105.5c7.3 7.3 19.1 7.3 26.4 0 7.3-7.3 7.3-19.1 0-26.4l-13.2-13.2 92.3-92.3c21.9-21.9 21.9-57.3 0-79.2zM259.4 218.3L131.8 345.9 79 372.3l26.4-52.7L233 192l-26.4-26.4L74.8 297.5 22 403l26.4 26.3 105.5-52.7 131.9-131.9z" />
    </svg>
  );
}

export function PaintBrushIcon(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={PaintBrushSvg} />;
}
