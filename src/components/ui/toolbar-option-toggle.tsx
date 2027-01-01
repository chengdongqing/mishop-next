"use client";

import { useState } from "react";
import { Button, Dropdown, Tooltip } from "antd";

// Match Heroicons 24/outline Cog6Tooth and Check without creating SVG DOM
// nodes when the Canvas editor changes engines. These are static UI icons.
const iconMask = (paths: string[]) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
      paths.map((path) => '<path d="' + path + '"/>').join("") +
      "</svg>",
  )}")`;
const masks = {
  gear: iconMask([
    "M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z",
    "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  ]),
  check: iconMask(["m4.5 12.75 6 6 9-13.5"]),
};
function OptionIcon({ name, checked = true }: { name: keyof typeof masks; checked?: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-toolbar-option-icon={name}
      className="inline-block shrink-0"
      style={{
        width: 16,
        height: 16,
        backgroundColor: "currentColor",
        visibility: checked ? "visible" : "hidden",
        mask: masks[name] + " center / contain no-repeat",
      }}
    />
  );
}

/** One toolbar settings button with a persistent checked menu option. */
export default function ToolbarOptionToggle({
  label,
  buttonLabel,
  tooltip,
  checked,
  onChange,
  additionalOptions = [],
}: {
  label: string;
  buttonLabel: string;
  tooltip?: string | false;
  checked: boolean;
  onChange: (checked: boolean) => void;
  additionalOptions?: readonly {
    key: string;
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
  }[];
}) {
  const [open, setOpen] = useState(false);
  const options = [{ key: "toggle", label, checked, onChange }, ...additionalOptions];
  const button = (
    <Button
      htmlType="button"
      type="text"
      className="size-8! shrink-0 rounded-full! transition-colors! duration-150!"
      aria-label={buttonLabel}
      aria-haspopup="menu"
      aria-pressed={checked}
      icon={<OptionIcon name="gear" />}
    />
  );
  return (
    <Dropdown
      trigger={["click"]}
      open={open}
      onOpenChange={setOpen}
      menu={{
        selectable: true,
        multiple: true,
        selectedKeys: options.filter((option) => option.checked).map((option) => option.key),
        items: options.map((option) => ({
          key: option.key,
          label: (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <OptionIcon name="check" checked={option.checked} />
              <span data-toolbar-option-label>{option.label}</span>
            </span>
          ),
        })),
        onClick: ({ key }) => {
          const option = options.find((item) => item.key === key);
          setOpen(false);
          option?.onChange(!option.checked);
        },
      }}
    >
      {tooltip === false ? (
        button
      ) : (
        <Tooltip
          title={tooltip ?? buttonLabel}
          open={open ? false : undefined}
          styles={{ root: { pointerEvents: "none" } }}
        >
          {button}
        </Tooltip>
      )}
    </Dropdown>
  );
}
