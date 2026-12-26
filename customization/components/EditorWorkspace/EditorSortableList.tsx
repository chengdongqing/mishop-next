import { DndContext } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useId, type ComponentProps, type ReactNode } from "react";
type Props = Omit<ComponentProps<typeof DndContext>, "children"> & {
  items: ComponentProps<typeof SortableContext>["items"];
  strategy?: ComponentProps<typeof SortableContext>["strategy"];
  children: ReactNode;
};
export function EditorSortableList({
  items,
  strategy = verticalListSortingStrategy,
  children,
  ...props
}: Props) {
  const id = useId();
  return (
    <DndContext {...props} id={props.id ?? id}>
      <SortableContext items={items} strategy={strategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}
