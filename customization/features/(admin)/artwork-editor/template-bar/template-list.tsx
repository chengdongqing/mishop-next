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
import { restrictToVerticalAxis, restrictToWindowEdges } from "@dnd-kit/modifiers";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "antd";
import classNames from "classnames";
import { CSSProperties, HTMLAttributes } from "react";
import styles from "./styles.module.css";

export default function TemplateList(props: { onDragEnd: (e: DragEndEvent) => void }) {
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
    <div className={styles.TemplateList}>
      <DndContext
        sensors={sensors}
        onDragEnd={props.onDragEnd}
        modifiers={[restrictToVerticalAxis, restrictToWindowEdges]}
      >
        <SortableContext items={templates} strategy={verticalListSortingStrategy}>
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
    </div>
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

const TemplateItem = ({ handleProps, ...props }: TemplateItemProps) => {
  return (
    <div
      ref={handleProps.setNodeRef}
      style={props.style}
      {...handleProps.listeners}
      onPointerDown={(e) => {
        props.onClick();
        handleProps.listeners?.onPointerDown?.(e);
      }}
    >
      <Button
        type={"text"}
        aria-pressed={props.isActive}
        onClick={props.onClick}
        className={classNames(styles.TemplateItem, props.isActive && styles.active)}
      >
        <HolderOutlined className={styles.draggable_icon} />
        <span>{props.template.name}</span>
      </Button>
    </div>
  );
};
