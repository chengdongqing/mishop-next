"use client";
import { useOptimistic, useTransition, useRef, useState, type ReactNode } from "react";
import {
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  MeasuringStrategy,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { EditorSortableList } from "@pod/components/EditorWorkspace/EditorSortableList";

import { useAdminT } from "@/i18n/admin/client";
import { updateContent } from "../home/actions";
import { videoError } from "./query";

type Item = { id: number; title?: string };
export function SortableVideos<T extends Item>({
  videos,
  visible,
  grid,
  resource,
  onSave,
  onSortStart,
  onSortFinish,
  children,
}: {
  videos: T[];
  visible: T[];
  grid?: boolean;
  resource?: "banner" | "nav" | "hero" | "brick" | "tab" | "quickLink";
  onSave?: (
    before: number[],
    after: number[],
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onSortStart?: (id: number) => void;
  onSortFinish?: (dropped: boolean) => void;
  children: (rows: T[], disabled: boolean) => ReactNode;
}) {
  const t = useAdminT();
  const [rows, setRows] = useOptimistic(visible);
  const [pending, start] = useTransition();
  const saving = useRef(false);
  const [error, setError] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return (
    <>
      {error && (
        <p role="alert" className="p-2 text-sm text-red-600">
          {error}
        </p>
      )}
      <EditorSortableList
        items={rows}
        sensors={sensors}
        collisionDetection={closestCenter}
        strategy={grid ? rectSortingStrategy : undefined}
        modifiers={grid ? undefined : [restrictToVerticalAxis]}
        measuring={onSortStart ? { droppable: { strategy: MeasuringStrategy.Always } } : undefined}
        onDragPending={({ id, offset }) => {
          if (!offset) onSortStart?.(Number(id));
        }}
        onDragAbort={() => onSortFinish?.(false)}
        onDragStart={({ active }) => onSortStart?.(Number(active.id))}
        onDragCancel={() => onSortFinish?.(false)}
        onDragEnd={({ active, over }) => {
          if (!over || active.id === over.id || pending || saving.current) {
            onSortFinish?.(false);
            return;
          }
          const from = visible.findIndex((v) => v.id === active.id),
            to = visible.findIndex((v) => v.id === over.id);
          if (from < 0 || to < 0) {
            onSortFinish?.(false);
            return;
          }
          onSortFinish?.(true);
          const moved = arrayMove(visible, from, to);
          const before = videos.map((v) => v.id);
          // Only replace slots belonging to the filtered page.
          const slots = new Set(visible.map((v) => v.id));
          let index = 0;
          const after = before.map((id) => (slots.has(id) ? moved[index++].id : id));
          saving.current = true;
          setError("");
          start(async () => {
            setRows(moved);
            try {
              const result = onSave
                ? await onSave(before, after)
                : await updateContent(
                    resource && resource !== "banner"
                      ? { kind: "layoutOrder", resource, action: "reorder", before, after }
                      : {
                          kind: resource === "banner" ? "banner" : "video",
                          action: "reorder",
                          before,
                          after,
                        },
                  );
              if (!result.ok)
                setError(
                  resource === "banner" && result.error === "内容已变更，请刷新"
                    ? t("home.adChanged")
                    : resource
                      ? result.error
                      : videoError(t, result.error),
                );
            } catch {
              setError(t("ops.save.unconfirmed"));
            } finally {
              saving.current = false;
            }
          });
        }}
      >
        {children(rows, pending || rows.length < 2)}
      </EditorSortableList>
    </>
  );
}

export function useVideoHandle(
  item: Item,
  disabled: boolean,
  dragLabel?: string,
  fixedSize = false,
) {
  const t = useAdminT();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled });
  return {
    ref: setNodeRef,
    style: {
      position: "relative" as const,
      transform: fixedSize ? CSS.Translate.toString(transform) : CSS.Transform.toString(transform),
      transition,
      zIndex: isDragging ? 1 : undefined,
    },
    handle: (
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        disabled={disabled}
        title={dragLabel ?? t("ops.video.drag")}
        aria-label={(dragLabel ?? t("ops.video.drag")) + " " + (item.title ?? item.id)}
        className="flex size-9 shrink-0 touch-none cursor-grab items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-500/10 active:cursor-grabbing disabled:cursor-default"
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
    ),
  };
}
