import { useEditor, useEditorActions } from "@pod/contexts/artwork/ArtworkEditorContext";
import { useTemplateSummaries, type TemplateSummary } from "./use-template-summaries";
import { HolderOutlined } from "@ant-design/icons";
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { restrictToHorizontalAxis, restrictToWindowEdges } from "@dnd-kit/modifiers";
import { horizontalListSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Row } from "antd";
import classNames from "classnames";
import { CSSProperties, HTMLAttributes } from "react";

export default function TemplateRow(props: { onDragEnd: (e: DragEndEvent) => void }) {
  const currentTemplateId = useEditor((state) => state.currentTemplateId);
  const { setTemplate } = useEditorActions();
  const templates = useTemplateSummaries();
  // Clicking a template is selection, not a drag. Without a distance
  // threshold DnD suppresses the following click for 50ms and can swallow
  // an immediate edit/settings action.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  return (
    <Row className="overflow-x-auto overflow-y-hidden" wrap={false}>
      <DndContext
        sensors={sensors}
        onDragEnd={props.onDragEnd}
        modifiers={[restrictToHorizontalAxis, restrictToWindowEdges]}
      >
        <SortableContext items={templates} strategy={horizontalListSortingStrategy}>
          {templates.map((item) => (
            <SortableTemplateItem
              key={item.id}
              template={item}
              isActive={item.id === currentTemplateId}
              onClick={() => {
                setTemplate(item.id);
              }}
            />
          ))}
        </SortableContext>
      </DndContext>
    </Row>
  );
}

interface SortableTemplateItemProps {
  template: TemplateSummary;
  isActive: boolean;
  onClick: () => void;
}

const SortableTemplateItem = (props: SortableTemplateItemProps) => {
  const { listeners, setNodeRef, transform, transition, active } = useSortable({
    id: props.template.id,
  });
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    zIndex: props.template.id === active?.id ? 1 : 0,
  };

  return <TemplateItem handleProps={{ listeners, setNodeRef }} style={style} {...props} />;
};

type TemplateItemProps = SortableTemplateItemProps &
  HTMLAttributes<HTMLDivElement> & {
    handleProps: Pick<ReturnType<typeof useSortable>, "listeners" | "setNodeRef">;
  };

export const TemplateItem = ({ handleProps, ...props }: TemplateItemProps) => {
  return (
    <div
      className={classNames(
        "flex items-center h-[40px] shrink-0 p-[8px] shadow-[inset_-1px_0_var(--editor-border)] cursor-pointer",
        props.isActive
          ? "opacity-100 bg-[var(--editor-active)] text-[color:var(--editor-action)]"
          : "opacity-[0.85]",
      )}
      style={props.style}
      {...handleProps.listeners}
      ref={handleProps.setNodeRef}
      role="button"
      tabIndex={0}
      aria-pressed={props.isActive}
      aria-label={props.template.name}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          props.onClick();
        }
      }}
      onPointerDown={(e) => {
        props.onClick();
        handleProps.listeners?.onPointerDown?.(e);
      }}
    >
      <HolderOutlined />
      <span className="ms-[8px]">{props.template.name}</span>
    </div>
  );
};
