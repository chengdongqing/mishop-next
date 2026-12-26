import type { SVGProps } from "react";

/** Half-lit circle: automatic appearance without a device-specific icon. */
export default function SystemAppearanceIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" {...props}>
      <path d="M12 3a9 9 0 0 0 0 18V3Z" fill="currentColor" />
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}
