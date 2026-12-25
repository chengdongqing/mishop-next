import Icon from "@ant-design/icons";
import { CustomIconComponentProps } from "@ant-design/icons/es/components/Icon";
import { SVGProps } from "react";

function CheckSvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      viewBox="0 0 1024 1024"
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
    >
      <path
        d="M585.056 268.544a32 32 0 0 1 42.24-2.656l3.008 2.656 119.808 119.808c19.296 19.264 7.04 51.648-18.976 54.4l-3.648 0.224h-448a32 32 0 0 1-3.744-63.808l3.744-0.192 370.72-0.032-65.152-65.152a32 32 0 0 1-2.656-42.24l2.656-3.008zM421.984 732.256a32 32 0 0 1-42.24 2.656l-3.008-2.656-119.808-119.808c-19.296-19.264-7.04-51.648 18.976-54.4l3.648-0.224h448a32 32 0 0 1 3.744 63.808l-3.744 0.192H356.8l65.152 65.184a32 32 0 0 1 2.656 42.24l-2.656 3.008z"
        fill="currentColor"
      ></path>
    </svg>
  );
}

export function ReplaceIcon(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={CheckSvg} />;
}
