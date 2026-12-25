import { hasInputFocused } from "@pod/utils/document";
import classNames from "classnames";
import { HTMLProps, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import styles from "./FullScreenModal.module.css";

interface FullScreenModalProps extends HTMLProps<HTMLDivElement> {
  open?: boolean;
  onClose?: () => void;
  closeOnEscapeFromInput?: boolean;
}

let openCount = 0;
let previousOverflow = "";

export function FullScreenModal({
  open,
  onClose,
  closeOnEscapeFromInput = false,
  ...props
}: FullScreenModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  /**
   * 隐藏滚动条
   */
  useEffect(() => {
    if (!open) return;
    if (openCount++ === 0) previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      if (--openCount === 0) document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  /**
   * 支持按ESC键退出
   */
  useEffect(() => {
    if (!open || !onClose) return;
    function handleEscape(e: KeyboardEvent) {
      if (
        e.key !== "Escape" ||
        e.isComposing ||
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (!closeOnEscapeFromInput && hasInputFocused())
      )
        return;
      const modal = modalRef.current;
      const openModals = document.querySelectorAll("[data-fullscreen-modal]");
      if (!modal || openModals[openModals.length - 1] !== modal) return;
      // Inputs in this modal can also dismiss it. Leave a separate nested
      // dialog alone, and never run a hidden modal's close callback.
      const activeDialog = document.activeElement?.closest("[role=dialog]");
      if (activeDialog && activeDialog !== modal) return;
      e.preventDefault();
      e.stopPropagation();
      onClose?.();
    }
    document.addEventListener("keydown", handleEscape, true);
    return () => document.removeEventListener("keydown", handleEscape, true);
  }, [open, onClose, closeOnEscapeFromInput]);

  if (!open) {
    return null;
  }

  return (
    <>
      {createPortal(
        <div
          {...props}
          ref={modalRef}
          data-fullscreen-modal=""
          className={classNames(styles.fullscreen_modal, props.className)}
        />,
        document.getElementById("modal-root")!,
      )}
    </>
  );
}
