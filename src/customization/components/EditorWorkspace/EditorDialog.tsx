"use client";

import { Modal, type ModalProps } from "antd";
import { useLayoutEffect, useRef, type HTMLAttributes, type ReactNode } from "react";
import { hasInputFocused } from "@pod/utils/document";

const editorContainer = () => document.getElementById("modal-root") ?? document.body;

interface EditorDialogProps {
  open?: boolean;
  title: string;
  onClose?: () => void;
  className?: string;
  contentProps?: HTMLAttributes<HTMLDivElement> & {
    "data-artwork-editor-modal"?: string;
    "data-editor-shell"?: string;
  };
  children: ReactNode;
}

/** Ant Design owns the modal, mask, body scroll lock, focus trap and nested
 * dialog stack. The editor owns its existing toolbar/dirty close workflow.
 * The viewport surface must not add ordinary dialog padding or header/footer. */
export function EditorDialog({
  open,
  title,
  onClose,
  className,
  contentProps,
  children,
}: EditorDialogProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const surrounding = Array.from(
      document.querySelectorAll<HTMLElement>(
        "[data-admin-header], [data-admin-footer], [data-admin-frame] > aside",
      ),
    ).filter((element) => !element.contains(editorContainer()));
    const priorInert = surrounding.map((element) => element.inert);
    surrounding.forEach((element) => {
      element.inert = true;
    });
    return () => {
      surrounding.forEach((element, index) => {
        element.inert = priorInert[index];
      });
      // Parent can unmount the whole editor immediately on Save/Cancel. In
      // that path rc-dialog's animated after-close callback need not run.
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  const cancel: NonNullable<ModalProps["onCancel"]> = (event) => {
    // The only dialog dismissal here is Escape. Preserve native text input
    // handling and nested menu/dialog semantics; artwork save/cancel remains
    // solely the existing editor header's responsibility.
    const key: Event = "nativeEvent" in event ? event.nativeEvent : event;
    if (
      !onClose ||
      !(key instanceof KeyboardEvent) ||
      event.defaultPrevented ||
      key.isComposing ||
      key.altKey ||
      key.ctrlKey ||
      key.metaKey ||
      hasInputFocused()
    )
      return;
    const active = document.activeElement?.closest("[role=dialog]");
    const own = contentRef.current?.closest("[role=dialog]");
    if (active && own && active !== own) return;
    onClose();
  };
  return (
    <Modal
      open={!!open}
      title={title}
      footer={null}
      closable={false}
      mask={{ closable: false }}
      keyboard={!!onClose}
      onCancel={cancel}
      destroyOnHidden
      // The editor previously opened immediately; never scale its drag coordinates.
      transitionName=""
      maskTransitionName=""
      getContainer={editorContainer}
      zIndex={1100}
      width="100vw"
      style={{ top: 0, maxWidth: "100vw", margin: 0, paddingBottom: 0 }}
      classNames={{ container: "pod-editor-dialog-surface" }}
      styles={{
        wrapper: { overflow: "hidden" },
        container: {
          height: "100vh",
          padding: 0,
          borderRadius: 0,
          boxShadow: "none",
          overflow: "hidden",
          background: "var(--pod-admin-surface)",
        },
        header: { display: "none" },
        body: { height: "100%", padding: 0, overflow: "hidden" },
      }}
    >
      {open && (
        <div
          {...contentProps}
          ref={contentRef}
          className={["h-full w-full overflow-hidden", className, contentProps?.className]
            .filter(Boolean)
            .join(" ")}
          data-editor-dialog=""
        >
          {children}
        </div>
      )}
    </Modal>
  );
}
