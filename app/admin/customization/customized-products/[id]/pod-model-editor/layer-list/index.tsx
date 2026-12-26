"use no memo";
import { useAdminT } from "@/i18n/admin/client";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { useKeyboardDelete } from "@pod/hooks/useKeyboardShortcuts";
import { DragEndEvent, PointerSensor, KeyboardSensor, useSensor, useSensors } from "@dnd-kit/core";
import { restrictToVerticalAxis, restrictToWindowEdges } from "@dnd-kit/modifiers";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { EditorSortableList } from "@pod/components/EditorWorkspace/EditorSortableList";
import LayerItem from "./layer-item";
import styles from "./styles.module.css";

export default function LayerList() {
  const t = useAdminT();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const { value: context, history } = useMockupEditorContext();
  const { layers, currentLayerId } = context;

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (over && active.id !== over?.id) {
      const fromIndex = layers.findIndex((item) => item.id === active.id);
      const toIndex = layers.findIndex((item) => item.id === over.id);
      if (fromIndex >= 0 && toIndex >= 0)
        history.edit(() => {
          context.layers = arrayMove(context.layers, fromIndex, toIndex);
        });
    }
  }

  function handleRemove(index: number, layerId: number) {
    if (index < 0) return;
    history.edit(() => {
      const liveIndex = context.layers.findIndex((item) => item.id === layerId);
      if (liveIndex < 0) return;
      context.layers.splice(liveIndex, 1);
      if (context.currentLayerId === layerId) context.currentLayerId = null;
    });
  }

  useKeyboardDelete(() => {
    if (currentLayerId !== null) {
      const index = layers.findIndex((item) => item.id === currentLayerId);
      handleRemove(index, currentLayerId);
    }
  });

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      {layers.length ? (
        <EditorSortableList
          items={layers}
          sensors={sensors}
          onDragEnd={handleDragEnd}
          modifiers={[restrictToVerticalAxis, restrictToWindowEdges]}
        >
          {layers.map((layer, index) => (
            <LayerItem
              key={layer.id}
              layer={layer}
              isActive={layer.id === currentLayerId}
              onSelect={() => {
                context.currentLayerId = layer.id;
              }}
              onRemove={() => {
                handleRemove(index, layer.id);
              }}
            />
          ))}
        </EditorSortableList>
      ) : (
        <div className={styles.placeholder}>{t("binding.noPrintLayers")}</div>
      )}
    </div>
  );
}
