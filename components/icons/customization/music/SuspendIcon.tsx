import Icon from "@ant-design/icons";
import { CustomIconComponentProps } from "@ant-design/icons/es/components/Icon";
import { SVGProps } from "react";

function SuspendSvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      fill="none"
      width="14"
      height="14"
      viewBox="0 0 20 20"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M5.79999 2.99998C5.35817 2.99996 5 3.35813 5 3.79996V16.2C5 16.6418 5.35817 17 5.8 17H7.2C7.64183 17 8 16.6418 8 16.2V3.80004C8 3.35816 7.64175 2.99997 7.19987 2.99999 6.73324 3.00001 6.26662 2.99999 5.79999 2.99998ZM12.8 2.99996C12.3582 2.99997 12 3.35814 12 3.79997V16.2C12 16.6418 12.3582 17 12.8 17H14.2C14.6418 17 15 16.6418 15 16.2V3.79994C15 3.35811 14.6418 2.99993 14.2 2.99994L12.8 2.99996Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function SuspendIcon(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={SuspendSvg} />;
}
