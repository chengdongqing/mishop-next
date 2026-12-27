// @vitest-environment jsdom
import { act, Profiler, type ReactNode, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { createStore } from "zustand/vanilla";
import { useStore } from "zustand";
import { expect, it, vi } from "vite-plus/test";
import type { EditorState } from "@pod/stores/artwork/editor-store";
import type { TreeLayer } from "./types";

const commits = vi.hoisted(() => new Map<number, number>());
const data = Array.from({ length: 60 }, (_, i) => ({
  id: i + 1,
  layer_id: i + 1,
  title: `Layer ${i + 1}`,
  pid: 0,
  type: "color",
  index_layer: i + 1,
  selectable: true,
  visible: true,
  tools: { left: i },
  property: {},
}));
const store = createStore<EditorState>(
  () =>
    ({
      artwork: { templates: [{ id: 1, layers: data }] },
      currentTemplateId: 1,
      currentLayerId: null,
      temporaryLayerGroup: [],
      actions: { editLayer: vi.fn(), editLayers: vi.fn() },
    }) as unknown as EditorState,
);
const manager = {
  select(layer: TreeLayer, multiple: boolean) {
    const state = store.getState();
    if (!multiple)
      store.setState({
        currentLayerId: state.currentLayerId === layer.id ? null : layer.id,
        temporaryLayerGroup: [],
      });
    else {
      const selected = new Set(
        state.currentLayerId == null
          ? state.temporaryLayerGroup
          : [state.currentLayerId, ...state.temporaryLayerGroup],
      );
      if (selected.has(layer.id)) selected.delete(layer.id);
      else selected.add(layer.id);
      store.setState({ currentLayerId: null, temporaryLayerGroup: [...selected] });
    }
  },
  toDetailPage: vi.fn(),
  clone: vi.fn(),
  remove: vi.fn(),
  toggleLocked: vi.fn(),
  toggleVisible: vi.fn(),
  replaceImage: vi.fn(),
};
vi.mock("@pod/contexts/artwork/ArtworkEditorContext", async (importOriginal) => {
  const real = await importOriginal<typeof import("@pod/contexts/artwork/ArtworkEditorContext")>();
  return {
    ...real,
    useEditor: <T,>(selector: (s: EditorState) => T) => useStore(store, selector),
    useEditorApi: () => store,
    useEditorActions: () => store.getState().actions,
  };
});
vi.mock("@pod/hooks/artwork/useLayerManager", () => ({ default: () => manager }));
vi.mock("@pod/components", () => ({
  ImagePicker: () => null,
  LazyContainer: ({ children, open }: { children: ReactNode; open: boolean }) =>
    open ? children : null,
}));
vi.mock("@pod/utils/artwork/normalizeArtwork", () => ({ reorderLayers: vi.fn() }));
vi.mock("@/i18n/admin/editor-client", () => ({ useEditorT: () => (value: string) => value }));
// No pointer geometry in jsdom. Use DnD's stable inactive state and lightweight
// visual controls; actual LayerTree/SortableLayer React logic and Zustand run.
vi.mock("@dnd-kit/core", () => ({
  closestCenter: vi.fn(),
  defaultDropAnimation: { duration: 100, easing: "ease" },
  DndContext: ({ children }: { children: ReactNode }) => children,
  DragOverlay: () => null,
  MeasuringStrategy: { Always: 1 },
}));
vi.mock("@dnd-kit/sortable", () => ({
  arrayMove: vi.fn(),
  SortableContext: ({ children }: { children: ReactNode }) => children,
  verticalListSortingStrategy: vi.fn(),
  useSortable: () => ({
    attributes: {},
    listeners: {},
    isDragging: false,
    isSorting: false,
    setDraggableNodeRef: () => {},
    setDroppableNodeRef: () => {},
    setActivatorNodeRef: () => {},
    transform: null,
    transition: undefined,
  }),
}));
vi.mock("antd", () => ({
  App: { useApp: () => ({ notification: { warning: vi.fn() } }) },
  Row: ({ align: _align, ...props }: ComponentProps<"div"> & { align?: string }) => (
    <div {...props} />
  ),
}));
vi.mock("@ant-design/icons", () => ({ BgColorsOutlined: () => null }));
vi.mock("../icons", () =>
  Object.fromEntries(
    [
      "AdditionalIcon",
      "CalendarIcon",
      "ImageIcon",
      "LightIcon",
      "MusicIcon",
      "ParagraphIcon",
      "TextIcon",
    ].map((key) => [key, () => null]),
  ),
);
vi.mock("./components", () => ({
  ActionGroup: () => null,
  Collapse: () => null,
  Handle: () => null,
  Lock: () => null,
  Visible: () => null,
  LayerTitle: ({ layer }: { layer: TreeLayer }) => <span>{layer.title}</span>,
}));
vi.mock("./layer-tree-node", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./layer-tree-node")>();
  return {
    ...actual,
    SortableLayer: (props: ComponentProps<typeof actual.SortableLayer>) => (
      <Profiler
        id={String(props.layer.id)}
        onRender={() => commits.set(props.layer.id, (commits.get(props.layer.id) ?? 0) + 1)}
      >
        <actual.SortableLayer {...props} />
      </Profiler>
    ),
  };
});
import LayerTree from "./index";
it("commits just changed sortable rows on real Zustand selection updates", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<LayerTree />));
    expect(commits.size).toBe(60);
    const changed = async (action: () => void) => {
      commits.clear();
      await act(async () => action());
      return [...commits.keys()].sort((a, b) => a - b);
    };
    const click = (id: number, multiple = false) =>
      host
        .querySelector(`[aria-label="选择图层 Layer ${id}"]`)!
        .dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: multiple }));
    expect(
      await changed(() => {
        click(60);
      }),
    ).toEqual([60]);
    expect(
      await changed(() => {
        click(59);
      }),
    ).toEqual([59, 60]);
    expect(
      await changed(() => {
        click(58, true);
      }),
    ).toEqual([58]);
    expect(
      await changed(() => {
        click(58, true);
      }),
    ).toEqual([58]);
    expect(
      await changed(() => {
        store.setState({ currentLayerId: null, temporaryLayerGroup: [] });
      }),
    ).toEqual([59]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
