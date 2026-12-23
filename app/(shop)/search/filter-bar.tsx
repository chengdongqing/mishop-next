"use client";

import useToggle from "@/hooks/useToggle";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";

interface Props {
  label: string;
  options: {
    id: number;
    name: string;
  }[];
  value: number | undefined;
  onChange?: (value: number | undefined) => void;
}

export default function FilterBar({ label, options, value, onChange }: Props) {
  const [expanded, toggleExpanded] = useToggle();

  const choices = [{ id: undefined, name: "全部" }, ...options];
  return (
    <div className="flex items-start">
      <div className="shrink-0 leading-[48px] text-[var(--color-text-muted)] w-[124px]">
        {label}
      </div>
      <ul aria-label={label} className="grid flex-1 grid-cols-7">
        {choices.map((item, i) => (
          <li key={item.id ?? "all"} className={clsx("shrink-0", !expanded && i >= 7 && "hidden")}>
            <button
              type="button"
              aria-pressed={value === item.id}
              className="h-12 cursor-pointer whitespace-nowrap hover:text-primary aria-pressed:text-[var(--color-primary)]"
              onClick={() => onChange?.(item.id)}
            >
              {item.name}
            </button>
          </li>
        ))}
      </ul>
      <div className="w-[60px]">
        {choices.length > 7 && (
          <button
            type="button"
            aria-expanded={expanded}
            className="flex h-12 cursor-pointer items-center text-[var(--color-text-muted)]"
            onClick={toggleExpanded}
          >
            {expanded ? "收起" : "更多"}
            <ChevronDownIcon className={clsx("ml-1 w-4", expanded && "rotate-180")} />
          </button>
        )}
      </div>
    </div>
  );
}
