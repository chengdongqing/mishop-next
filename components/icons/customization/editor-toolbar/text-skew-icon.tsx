import Icon from "@ant-design/icons";
import { CustomIconComponentProps } from "@ant-design/icons/es/components/Icon";
import { SVGProps } from "react";

function TextSkewSvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      width="16"
      height="16"
      viewBox="0 0 18 18"
      xmlns="http://www.w3.org/2000/svg"
      color="currentColor"
    >
      <path
        fill="currentColor"
        d="M8.06 12.8h1.72l2.2-11.2h4.92L18 0H5.35l-1.1 1.6h6.02L8.06 12.8z"
      />
      <path
        fill="currentColor"
        d="M14.21 14.4H3.79v-2L0 15.2 3.79 18v-2h10.42v2L18 15.2l-3.79-2.8v2z"
      />
    </svg>
  );
}

export function TextSkewIcon(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={TextSkewSvg} />;
}
