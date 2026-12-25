import Icon from "@ant-design/icons";
import { CustomIconComponentProps } from "@ant-design/icons/es/components/Icon";
import { SVGProps } from "react";

function CheckSvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} width="20" height="20" viewBox="0 0 52 52" xmlns="http://www.w3.org/2000/svg">
      <path
        fill="none"
        stroke={"#fff"}
        strokeWidth={4}
        strokeMiterlimit={10}
        strokeLinecap={"round"}
        strokeLinejoin={"round"}
        d="M14.1 27.2l7.1 7.2 16.7-16.8"
      />
    </svg>
  );
}

export function CheckIcon(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={CheckSvg} />;
}
