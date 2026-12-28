"use client";
import { useState, useRef, type ReactNode } from "react";
import { PencilSquareIcon } from "@heroicons/react/24/outline";
import { AdminRowAction } from "@/components/admin/row-actions";
const focusInlineInput = (input: HTMLInputElement | null) => {
  input?.focus();
  input?.select();
};
/** Renaming is a local draft edit; the input never calls a server action. */
export default function InlineName({
  value,
  label,
  disabled = false,
  selected,
  onSelect,
  onRename,
  details,
  fill = false,
}: {
  value: string;
  label: string;
  disabled?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  onRename: (name: string) => void;
  details?: ReactNode;
  fill?: boolean;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const display = useRef<HTMLButtonElement>(null);
  const restoreFocus = () => requestAnimationFrame(() => display.current?.focus());
  function commit() {
    const next = editing?.trim();
    if (next && next !== value) onRename(next);
    setEditing(null);
  }
  const editor =
    editing !== null ? (
      <input
        ref={focusInlineInput}
        aria-label={label}
        value={editing}
        maxLength={100}
        size={Math.max(6, Math.min(16, editing.length))}
        className={
          "min-w-0 max-w-44 rounded-md border border-[var(--admin-accent,#be4900)] bg-[var(--admin-surface,#fff)] px-2 py-1 text-sm font-medium outline-none " +
          (fill ? "w-full" : "")
        }
        onChange={(event) => setEditing(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
            restoreFocus();
          } else if (event.key === "Escape") {
            event.preventDefault();
            setEditing(null);
            restoreFocus();
          }
        }}
      />
    ) : null;
  if (editor)
    return fill ? (
      <span className="min-w-0 flex-1 py-2">
        {editor}
        {details}
      </span>
    ) : (
      editor
    );
  return (
    <span
      className={"group/name inline-flex min-w-0 items-center gap-0.5 " + (fill ? "flex-1" : "")}
    >
      <button
        type="button"
        ref={display}
        disabled={disabled}
        aria-pressed={selected}
        onClick={onSelect}
        onDoubleClick={() => setEditing(value)}
        className={
          "cursor-pointer text-inherit font-medium focus-visible:outline-2 " +
          (fill ? "min-w-0 flex-1 py-3 text-start" : "whitespace-nowrap py-1.5")
        }
      >
        {fill ? <span className="block truncate text-sm">{value}</span> : value}
        {details}
      </button>
      <span className="flex items-center [@media(hover:hover)]:opacity-0 group-hover/name:opacity-100 group-focus-within/name:opacity-100">
        <AdminRowAction
          label={label}
          disabled={disabled}
          icon={<PencilSquareIcon className="size-3.5" />}
          onClick={() => {
            onSelect?.();
            setEditing(value);
          }}
        />
      </span>
    </span>
  );
}
