"use client";

import { useEventEmitter } from "ahooks";
import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
} from "react";
import { useStore } from "zustand";
import { readEditorSettings, persistEditorSettings } from "@pod/stores/artwork/editor-settings";
import { type IArtwork } from "@pod/types/artwork";
import {
  createEditorStore,
  type EditorState,
  type EditorStore,
  type LayerEvent,
} from "@pod/stores/artwork/editor-store";
import type { AlignTypes } from "@pod/enums/layer";

export {
  selectCurrentLayer,
  selectCurrentTemplate,
  selectLayers,
  selectTemplates,
  selectArtworkSize,
} from "@pod/stores/artwork/editor-store";
export type { EditorState, EditorActions } from "@pod/stores/artwork/editor-store";

const Context = createContext<EditorStore | null>(null);
export function useEditorApi(): Pick<EditorStore, "getState" | "getInitialState" | "subscribe"> {
  const store = useContext(Context);
  if (!store) throw new Error("Editor store requires ArtworkEditorContext");
  return store;
}
export function useEditor<T>(selector: (state: EditorState) => T): T {
  return useStore(useEditorApi(), selector);
}
export function useEditorActions() {
  return useEditor((state) => state.actions);
}
/** Shared standalone controls can use editor gestures when a provider is present. */
export function useOptionalEditorActions() {
  return useContext(Context)?.getState().actions;
}

export function ArtworkEditorContext({
  children,
  artwork,
  layerId,
}: PropsWithChildren<{ artwork: IArtwork | null; layerId?: string }>) {
  const updateEvent$ = useEventEmitter<void>();
  const alignEvent$ = useEventEmitter<AlignTypes>();
  const layerEvent$ = useEventEmitter<LayerEvent>();
  const [store] = useState(() =>
    createEditorStore(
      { updateEvent$, alignEvent$, layerEvent$ },
      readEditorSettings(),
      persistEditorSettings,
    ),
  );
  const gesture = useRef(false);
  const begin = () => {
    if (gesture.current) return;
    gesture.current = true;
    store.getState().actions.beginGesture();
  };
  useEffect(() => {
    const end = () => {
      if (!gesture.current) return;
      gesture.current = false;
      store.getState().actions.endGesture();
    };
    document.addEventListener("mouseup", end, true);
    document.addEventListener("touchend", end, true);
    document.addEventListener("touchcancel", end, true);
    window.addEventListener("blur", end);
    return () => {
      document.removeEventListener("mouseup", end, true);
      document.removeEventListener("touchend", end, true);
      document.removeEventListener("touchcancel", end, true);
      window.removeEventListener("blur", end);
      store.getState().actions.dispose();
    };
  }, [store]);
  useLayoutEffect(() => {
    store.getState().actions.reset(artwork, layerId);
    // Route layer changes do not reset history.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, artwork]);
  return (
    <Context.Provider value={store}>
      <div style={{ display: "contents" }} onMouseDownCapture={begin} onTouchStartCapture={begin}>
        {children}
      </div>
    </Context.Provider>
  );
}
