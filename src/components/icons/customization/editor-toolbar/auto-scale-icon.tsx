import Icon from "@ant-design/icons";
import { CustomIconComponentProps } from "@ant-design/icons/es/components/Icon";
import { SVGProps } from "react";

function AutoScaleSvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} width="20" height="20" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <path d="M6.3 5.2v2.4h8.5v19.2h2.4V7.6h8.5V5.2zM30.3 11.1l-5.9 6 6 6 1.6-1.7-4.3-4.3 4.3-4.3zM1.7 22.4l5.9-6-6-5.9L0 12.1l4.3 4.3L0 20.8z" />
    </svg>
  );
}

export function AutoScaleIcon(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={AutoScaleSvg} />;
}
