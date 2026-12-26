import Icon from "@ant-design/icons";
import { CustomIconComponentProps } from "@ant-design/icons/es/components/Icon";
import { SVGProps } from "react";

function TextStrokeSvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} width="20" height="20" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M15 6L8 26h2l2.094-6h7.812L22 26h2L17 6zm1 2.844L19.188 18h-6.375z"
        fill="currentColor"
        stroke="#000"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ stroke: "#be4900" }}
      />
      <path
        d="M15 6L8 26h2l2.094-6h7.812L22 26h2L17 6zm1 2.844L19.188 18h-6.375z"
        fill="currentColor"
      />
    </svg>
  );
}

export function TextStrokeIcon(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={TextStrokeSvg} />;
}
