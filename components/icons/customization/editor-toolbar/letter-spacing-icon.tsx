import Icon from "@ant-design/icons";
import { CustomIconComponentProps } from "@ant-design/icons/es/components/Icon";
import { SVGProps } from "react";

function LetterSpacingSvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} width="20" height="20" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
      <path
        fill="currentColor"
        d="M42.7 464c-8.8 0-16-7.2-16-16V64c0-8.8 7.2-16 16-16s16 7.2 16 16v384c0 8.8-7.2 16-16 16zM453.3 64v384c0 8.8 7.2 16 16 16s16-7.2 16-16V64c0-8.8-7.2-16-16-16s-16 7.2-16 16zM336 305.1c-6.1 6.4-6 16.5.4 22.6 6.2 6 16 6 22.2 0l60.4-60.4c6-6.3 6-16.3 0-22.6l-60.4-60.3c-6.5-6-16.6-5.5-22.6 1-5.6 6.1-5.6 15.4 0 21.5l33.1 33.1H151.3l33-33.1c6.1-6.4 6-16.5-.4-22.6-6.2-6-16-6-22.2 0l-60.4 60.4c-6.2 6.2-6.3 16.3 0 22.6l60.4 60.3c6.5 6 16.6 5.5 22.6-1 5.6-6.1 5.6-15.4 0-21.5l-33-33.1h217.8L336 305.1z"
      />
    </svg>
  );
}

export function LetterSpacingIcon(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={LetterSpacingSvg} />;
}
