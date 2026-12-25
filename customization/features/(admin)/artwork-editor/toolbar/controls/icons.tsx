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

function ShadowSvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} width="20" height="20" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
      <path
        fill="currentColor"
        d="M484.5 302.8c2 2 4.6 3 7.2 3 2.6 0 5.2-1 7.2-3l3.2-3.2c1.9-1.9 3-4.5 3-7.2s-1-5.2-3-7.2l-74.3-74.3c-.2-.2-.5-.5-.9-.7v-65l57.6 57.6c3.2 3.2 8.4 4.1 13 1.2l5.8-5.8c2.7-4.6 2-9.8-1.2-13l-74.3-74.3c-.2-.2-.5-.5-.9-.7V45.3l59.4 59.4c1.5 1.5 3.3 2.2 5.2 2.2s3.8-.7 5.2-2.2l7.1-7.1c2.8-2.8 2.8-7.6 0-10.5l-78-78c-1.2-1.2-2.8-2-4.5-2.1-1.2-.6-2.7-1-4.3-1H15.8C10.3 6 6 10.5 6 15.8v401.3c0 4.5 3 8.3 7.2 9.4.4.6.9 1.2 1.5 1.9L89 502.6c1.9 1.9 4.5 3 7.2 3s5.2-1 7.2-3l3.2-3.2c4-4 4-10.4 0-14.2L48.4 427h61.3c.4.5.7 1 1.2 1.5l74.3 74.3c1.9 1.9 4.5 3 7.2 3s5.2-1 7.2-3l3.2-3.2c4-4 4-10.4 0-14.2l-58.2-58.2h65c.4.5.7 1 1.2 1.5l74.3 74.3c1.9 1.9 4.5 3 7.2 3s5.2-1 7.2-3l3.2-3.2c4-4 4-10.4 0-14.2l-58.2-58.2h65c.4.5.7 1 1.2 1.5l74.3 74.3c1.9 1.9 4.5 3 7.2 3s5.2-1 7.2-3l3.2-3.2c1.9-1.9 3-4.5 3-7.2s-1-5.2-3-7.2l-58.2-58.2H409c.4.5.7 1 1.2 1.5l74.3 74.3c2 2 4.6 3 7.2 3 2.6 0 5.2-1 7.2-3l3.2-3.2c4-4 4-10.4 0-14.2l-74.3-74.3c-.2-.2-.5-.5-.9-.7v-65l57.6 57.6c2 2 4.6 3 7.2 3 2.6 0 5.2-1 7.2-3l3.2-3.2c4-4 4-10.4 0-14.2l-74.3-74.3c-.2-.2-.5-.5-.9-.7v-65l57.6 56.8zm-90.6 81.7c0 5.1-4.2 9.3-9.3 9.3h-336c-5.1 0-9.3-4.2-9.3-9.3v-336c0-5.1 4.2-9.3 9.3-9.3h336c5.1 0 9.3 4.2 9.3 9.3v336z"
      />
    </svg>
  );
}

export function ShadowIcon(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={ShadowSvg} />;
}

function TextCurveSvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} width="20" height="20" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M2 28.1c3.9-3 8.7-4.7 14-4.7 5.3 0 10.1 1.8 14 4.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.641"
        strokeMiterlimit="10"
      />
      <path
        fill="currentColor"
        d="M9.4 17c-.1-.1-.3-.4-.5-.7-.4.8-1 1.3-1.9 1.6-.8.3-1.6.3-2.3-.1-.7-.3-1.1-.8-1.4-1.5-.3-.9-.2-1.7.3-2.3.5-.7 1.4-1.2 2.6-1.6l1.1-.4-.2-.5c-.1-.4-.4-.7-.7-.9-.3-.2-.7-.2-1.2 0-.4.1-.7.4-.9.7-.2.3-.2.6-.1.9l-1.9.6c-.1-.5-.1-.9 0-1.4.4-.5.7-1 1.2-1.4.4-.4 1-.7 1.6-.9 1-.3 1.8-.3 2.5 0s1.2.9 1.5 1.8l1.2 3.7c.2.7.5 1.3.9 1.7v.1l-1.8.6zm-2.5-.7c.4-.1.7-.3.9-.6.3-.3.4-.6.5-1l-.5-1.6-1 .3c-.7.2-1.2.5-1.4.9-.3.3-.3.7-.2 1.2.1.4.3.6.6.7.4.3.7.3 1.1.1zM20.2 11.9c0 1.3-.3 2.4-.9 3.2-.6.8-1.4 1.2-2.5 1.2-1 0-1.8-.4-2.4-1.1l-.1.9h-1.8V3.9h1.9v4.5c.6-.7 1.3-1 2.3-1 1.1 0 1.9.4 2.5 1.2.6.8.9 1.9.9 3.3zm-2-.1c0-.9-.2-1.6-.5-2.1s-.8-.7-1.4-.7c-.8 0-1.4.4-1.8 1.1v3.6c.3.8.9 1.1 1.8 1.1.6 0 1.1-.2 1.4-.7.3-.5.5-1.1.5-2.1v-.2zM24.8 16.3c.5.2.9.1 1.3 0 .4-.2.7-.5.8-.8l1.7.6c-.2.5-.5.9-.9 1.3-.4.3-1 .6-1.6.7-.6.1-1.2 0-1.8-.2-1.2-.4-1.9-1-2.4-2-.4-1-.4-2.1 0-3.4l.1-.2c.4-1.3 1.1-2.1 2-2.7.9-.5 2-.6 3.1-.2 1 .3 1.7.9 2.1 1.6.4.8.5 1.6.2 2.6l-1.7-.6c.1-.5.1-.9-.1-1.3s-.5-.7-1-.8c-.6-.3-1.1-.3-1.6.1-.5.3-.8.9-1.1 1.8l-.1.3c-.3.9-.3 1.6-.2 2.2.2.5.6.9 1.2 1z"
      />
    </svg>
  );
}

export function TextCurveIcon(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={TextCurveSvg} />;
}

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
