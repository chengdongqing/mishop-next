"use client";

import { Button, Tooltip } from "antd";
import { EyeIcon } from "@heroicons/react/24/outline";
import { useAdminT } from "@/i18n/admin/client";

type PreviewTrigger =
  | { onClick: () => void; href?: never }
  | { href: string; target?: string; rel?: string; onClick?: never };

/** All product previews share the same eye icon, background and hover style.
 * AntD renders an anchor for href, so external links remain native links. */
export default function PreviewButton(props: PreviewTrigger) {
  const t = useAdminT();
  const label = t("catalog.storePreview");
  return (
    <Tooltip title={label}>
      <Button
        htmlType="button"
        color="default"
        variant="filled"
        aria-label={label}
        className="bg-[var(--glass-soft)]! text-[var(--glass-ink)]! transition-colors! duration-150! hover:bg-[var(--segment-track)]!"
        icon={<EyeIcon className="size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />}
        {...props}
      >
        {props.href ? label : undefined}
      </Button>
    </Tooltip>
  );
}
