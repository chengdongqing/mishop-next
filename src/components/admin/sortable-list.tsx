"use client";
import { useId, useRef, useState, type ReactNode } from "react";
import {
  DndContext,
  closestCenter,
  pointerWithin,
  type CollisionDetection,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import AdminSortHandle from "./sort-handle";

type Tracked<T> = { items: T[]; ids: string[]; next: number };

// Keep identity with the underlying item, not its current slot. Match retained
// values first (including duplicate URLs), then preserve the slot identity of
// an edited item; allocate a fresh ID only for newly created rows.
function reconcile<T>(previous: Tracked<T>, items: T[], prefix: string): Tracked<T> {
  const ids: (string | undefined)[] = Array.from({ length: items.length });
  const free = new Set(previous.ids);
  const byValue = new Map<T, string[]>();
  previous.items.forEach((item, i) => {
    const queue = byValue.get(item) ?? [];
    queue.push(previous.ids[i]);
    byValue.set(item, queue);
  });
  items.forEach((item, i) => {
    const id = byValue.get(item)?.shift();
    if (id !== undefined) {
      ids[i] = id;
      free.delete(id);
    }
  });
  let next = previous.next;
  const resolved = ids.map((id, i) => {
    if (id) return id;
    const old = previous.ids[i];
    if (items.length === previous.items.length && old && free.delete(old)) return old;
    return prefix + ":" + next++;
  });
  return { items, ids: resolved, next };
}

// Pointer drops outside this list are cancellations; keyboard movement uses
// its normal sortable coordinates.
const listCollision: CollisionDetection = (args) =>
  args.pointerCoordinates ? pointerWithin(args) : closestCenter(args);

const verticalModifiers = [restrictToVerticalAxis];
// The modifier constrains the transform, not the raw pointer. Use only Y
// for vertical targets and keep the nearest row across gaps. Drop above or
// below the list (or press Escape) to cancel.
const verticalCollision: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) return closestCenter(args);
  const { y } = args.pointerCoordinates;
  let top = Infinity,
    bottom = -Infinity,
    distance = Infinity;
  let nearest: (typeof args.droppableContainers)[number] | undefined;
  for (const row of args.droppableContainers) {
    const rect = args.droppableRects.get(row.id);
    if (!rect) continue;
    top = Math.min(top, rect.top);
    bottom = Math.max(bottom, rect.bottom);
    const delta = Math.max(0, rect.top - y, y - rect.bottom);
    if (delta < distance) {
      nearest = row;
      distance = delta;
    }
  }
  return nearest && y >= top && y <= bottom ? [{ id: nearest.id }] : [];
};
export function AdminSortableList<T>({
  items,
  disabled,
  onChange,
  verticalOnly = false,
  onSortPrepare,
  onSortFinish,
  children,
}: {
  items: T[];
  disabled?: boolean;
  onChange: (items: T[]) => void;
  verticalOnly?: boolean;
  onSortPrepare?: (activeId: string) => boolean | void;
  onSortFinish?: (moved: boolean) => void;
  children: (ids: string[]) => ReactNode;
}) {
  const id = useId();
  const [stored, setStored] = useState<Tracked<T>>(() =>
    reconcile({ items: [], ids: [], next: 0 }, items, id),
  );
  // Controlled parents may add/remove/edit entries. Synchronize in the render
  // where props change, not a post-paint effect that briefly moves identities.
  const tracked = stored.items === items ? stored : reconcile(stored, items, id);
  if (tracked !== stored) setStored(tracked);
  const prepared = useRef<{ id: string; allowed: boolean } | null>(null);
  function prepare(activeId: string) {
    if (!onSortPrepare || prepared.current?.id === activeId) return;
    prepared.current = { id: activeId, allowed: onSortPrepare(activeId) !== false };
  }
  function finish(moved: boolean) {
    prepared.current = null;
    onSortFinish?.(moved);
  }
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return (
    <DndContext
      id={id}
      sensors={sensors}
      modifiers={verticalOnly ? verticalModifiers : undefined}
      collisionDetection={verticalOnly ? verticalCollision : listCollision}
      measuring={onSortPrepare ? { droppable: { strategy: MeasuringStrategy.Always } } : undefined}
      onDragPending={({ id, offset }) => {
        if (!offset) prepare(String(id));
      }}
      onDragStart={({ active }) => prepare(String(active.id))}
      onDragAbort={() => finish(false)}
      onDragCancel={() => finish(false)}
      onDragEnd={({ active, over }) => {
        if (disabled || prepared.current?.allowed === false || !over || active.id === over.id) {
          finish(false);
          return;
        }
        const from = tracked.ids.indexOf(String(active.id)),
          to = tracked.ids.indexOf(String(over.id));
        if (from < 0 || to < 0) {
          finish(false);
          return;
        }
        const next = arrayMove(items, from, to);
        // Move the stable identities in the same transition as the parent
        // updates the draft, so the existing FLIP animation has the real order.
        setStored({ ...tracked, items: next, ids: arrayMove(tracked.ids, from, to) });
        onChange(next);
        finish(true);
      }}
    >
      <SortableContext items={tracked.ids} strategy={verticalListSortingStrategy}>
        {children(tracked.ids)}
      </SortableContext>
    </DndContext>
  );
}
export function AdminSortableItem({
  id,
  disabled,
  label,
  translateOnly = false,
  className,
  children,
}: {
  id: string;
  disabled?: boolean;
  label: string;
  translateOnly?: boolean;
  className?: string;
  children: (handle: ReactNode) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      data-admin-sortable-id={id}
      className={className}
      style={{
        transform: translateOnly
          ? CSS.Translate.toString(transform)
          : CSS.Transform.toString(transform),
        transition,
        position: isDragging ? "relative" : undefined,
        zIndex: isDragging ? 20 : undefined,
        opacity: isDragging ? (translateOnly ? 1 : 0.85) : undefined,
        willChange: translateOnly && transform ? "transform" : undefined,
      }}
    >
      {children(
        <AdminSortHandle
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          disabled={disabled}
          aria-label={label}
          title={label}
          onClick={(e) => e.preventDefault()}
        />,
      )}
    </div>
  );
}
