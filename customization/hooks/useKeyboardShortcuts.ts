import { hasInputFocused } from "@pod/utils/document";
import { useLatest } from "ahooks";
import { useEffect } from "react";

function useKeyboardEvent(
  key: string,
  onKeyAction: () => void,
  modifierKeys = false,
  checkInputFocused = true,
) {
  const onKeyActionRef = useLatest(onKeyAction);

  useEffect(() => {
    function onKeydown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || (checkInputFocused && hasInputFocused())) return;

      if (key === "Escape" && document.activeElement?.closest("[role=dialog]")) return;
      const pressed = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (
        pressed === key &&
        (modifierKeys ? e.metaKey || e.ctrlKey : !e.metaKey && !e.ctrlKey) &&
        !e.altKey
      ) {
        e.preventDefault();
        onKeyActionRef.current();
      }
    }

    window.addEventListener("keydown", onKeydown);

    return () => {
      window.removeEventListener("keydown", onKeydown);
    };
  }, [key, modifierKeys, checkInputFocused, onKeyActionRef]);
}

export function useKeyboardDelete(onDelete: () => void) {
  useKeyboardEvent("Delete", onDelete);
}

export function useKeyboardSelectAll(onSelectAll: () => void) {
  useKeyboardEvent("a", onSelectAll, true);
}

export function useKeyboardSave(onSave: () => void) {
  useKeyboardEvent("s", onSave, true, false);
}

export function useKeyboardEscape(onEscape: () => void) {
  useKeyboardEvent("Escape", onEscape);
}
