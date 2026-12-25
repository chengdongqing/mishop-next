import Icon from "@ant-design/icons";
import { CustomIconComponentProps } from "@ant-design/icons/es/components/Icon";
import { SVGProps } from "react";

function PlaySvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} width="14" height="14" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M7.28615 3.40689C6.28674 2.79187 5 3.51089 5 4.68437V15.3157C5 16.4892 6.28674 17.2082 7.28615 16.5932L16.2009 11.1072C17.0258 10.5996 17.0258 9.4005 16.2009 8.89287L7.28615 3.40689Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function PlayIcon(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={PlaySvg} />;
}
