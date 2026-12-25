import Icon from "@ant-design/icons";
import { CustomIconComponentProps } from "@ant-design/icons/es/components/Icon";
import { SVGProps } from "react";

function BlackGlueSvg(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      fill="none"
      width="114"
      height="114"
      viewBox="0 0 84 84"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="42" cy="42" r="42" fill="#161616"></circle>
      <circle cx="42" cy="42" r="41.5" stroke="#000" strokeOpacity="0.4"></circle>
      <mask
        id="icon-spotify_svg__b"
        width="84"
        height="84"
        x="0"
        y="0"
        maskUnits="userSpaceOnUse"
        style={{ maskType: "alpha" }}
      >
        <circle cx="42" cy="42" r="42" fill="url(#icon-spotify_svg__a)"></circle>
        <circle cx="42" cy="42" r="41.5" stroke="#000" strokeOpacity="0.4"></circle>
      </mask>
      <g mask="url(#icon-spotify_svg__b)">
        <g filter="url(#icon-spotify_svg__c)">
          <path
            fill="url(#icon-spotify_svg__d)"
            d="M-1.99-15.26 45.75 42l-47.74 67.26V-15.26Z"
          ></path>
        </g>
        <g filter="url(#icon-spotify_svg__e)">
          <path
            fill="url(#icon-spotify_svg__f)"
            d="M84.01-15.26 36.27 42l47.74 67.26V-15.26Z"
          ></path>
        </g>
        <path
          fill="url(#icon-spotify_svg__g)"
          d="M-1.99 14.74 45.75 42-1.99 69.26V14.74Z"
          opacity="0.4"
        ></path>
        <path
          fill="url(#icon-spotify_svg__h)"
          d="M89.74 14.74 42 42l47.74 27.26V14.74Z"
          opacity="0.4"
        ></path>
        <circle cx="42" cy="42" r="30.75" stroke="#000" strokeWidth="0.5" opacity="0.15"></circle>
        <circle cx="42" cy="42" r="32.75" stroke="#000" strokeWidth="0.5" opacity="0.15"></circle>
        <circle cx="42" cy="42" r="34.75" stroke="#000" strokeWidth="0.5" opacity="0.15"></circle>
        <circle cx="42" cy="42" r="36.75" stroke="#000" strokeWidth="0.5" opacity="0.15"></circle>
        <circle cx="42" cy="42" r="38.75" stroke="#000" strokeWidth="0.5" opacity="0.15"></circle>
        <circle cx="42" cy="42" r="41.5" stroke="#000" strokeOpacity="0.4"></circle>
      </g>
      <circle cx="42" cy="42" r="30" fill="#0E0E0E"></circle>
      <defs>
        <linearGradient
          id="icon-spotify_svg__d"
          x1="7"
          x2="10"
          y1="11"
          y2="70.5"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#454545" stopOpacity="0"></stop>
          <stop offset="0.496" stopColor="#454545"></stop>
          <stop offset="1" stopColor="#454545" stopOpacity="0"></stop>
        </linearGradient>
        <linearGradient
          id="icon-spotify_svg__f"
          x1="75.019"
          x2="72.019"
          y1="11"
          y2="70.5"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#454545" stopOpacity="0"></stop>
          <stop offset="0.496" stopColor="#454545"></stop>
          <stop offset="1" stopColor="#454545" stopOpacity="0"></stop>
        </linearGradient>
        <linearGradient
          id="icon-spotify_svg__g"
          x1="8.715"
          x2="9.219"
          y1="29.529"
          y2="56.232"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#fff" stopOpacity="0"></stop>
          <stop offset="0.496" stopColor="#fff" stopOpacity="0.504"></stop>
          <stop offset="1" stopColor="#fff" stopOpacity="0"></stop>
        </linearGradient>
        <linearGradient
          id="icon-spotify_svg__h"
          x1="79.035"
          x2="78.531"
          y1="29.529"
          y2="56.232"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#fff" stopOpacity="0"></stop>
          <stop offset="0.496" stopColor="#fff" stopOpacity="0.504"></stop>
          <stop offset="1" stopColor="#fff" stopOpacity="0"></stop>
        </linearGradient>
        <filter
          id="icon-spotify_svg__c"
          width="53.74"
          height="130.52"
          x="-4.99"
          y="-18.26"
          colorInterpolationFilters="sRGB"
          filterUnits="userSpaceOnUse"
        >
          <feFlood floodOpacity="0" result="BackgroundImageFix"></feFlood>
          <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape"></feBlend>
          <feGaussianBlur
            result="effect1_foregroundBlur_48369_19476"
            stdDeviation="1.5"
          ></feGaussianBlur>
        </filter>
        <filter
          id="icon-spotify_svg__e"
          width="53.74"
          height="130.52"
          x="33.27"
          y="-18.26"
          colorInterpolationFilters="sRGB"
          filterUnits="userSpaceOnUse"
        >
          <feFlood floodOpacity="0" result="BackgroundImageFix"></feFlood>
          <feBlend in="SourceGraphic" in2="BackgroundImageFix" result="shape"></feBlend>
          <feGaussianBlur
            result="effect1_foregroundBlur_48369_19476"
            stdDeviation="1.5"
          ></feGaussianBlur>
        </filter>
        <radialGradient
          id="icon-spotify_svg__a"
          cx="0"
          cy="0"
          r="1"
          gradientTransform="matrix(0 42 -42 0 42 42)"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#161616"></stop>
          <stop offset="0.25" stopColor="#454545"></stop>
          <stop offset="0.5" stopColor="#161616"></stop>
          <stop offset="0.75" stopColor="#454545"></stop>
          <stop offset="1" stopColor="#161616"></stop>
        </radialGradient>
      </defs>
    </svg>
  );
}

export function BlackGlue(props: Partial<CustomIconComponentProps>) {
  return <Icon {...props} component={BlackGlueSvg} />;
}
