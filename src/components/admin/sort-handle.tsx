"use client";
import type { ComponentPropsWithRef } from "react";

/** Shared existing six-dot handle from the operations video/category lists.
 * The DnD caller still owns the ref, keyboard attributes and pointer listeners. */
export default function AdminSortHandle(
  props: Omit<ComponentPropsWithRef<"button">, "children" | "className" | "type">,
) {
  return (
    <button
      {...props}
      type="button"
      data-admin-sort-handle=""
      className="flex size-9 shrink-0 touch-none cursor-grab items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-500/10 focus-visible:outline-2 active:cursor-grabbing disabled:cursor-default"
    >
      <svg viewBox="0 0 20 20" className="size-5" fill="currentColor" aria-hidden="true">
        {[5, 10, 15].map((y) => (
          <g key={y}>
            <circle cx="7" cy={y} r="1.5" />
            <circle cx="13" cy={y} r="1.5" />
          </g>
        ))}
      </svg>
    </button>
  );
}
