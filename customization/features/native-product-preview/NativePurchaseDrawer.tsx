"use client";
import { Drawer } from "antd";
import type { CSSProperties, ReactNode } from "react";
import styles from "./NativePurchaseDrawer.module.css";

export interface NativePurchaseDrawerProps {
  open: boolean;
  onClose(): void;
  title: ReactNode;
  preview: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  previewAspect?: number;
  forceRender?: boolean;
}
/** One native preview/form shell for admin draft simulation and customer purchase.
 * Keep the image centered within the visible viewport; the form owns its scroll. */
export default function NativePurchaseDrawer({
  open,
  onClose,
  title,
  preview,
  children,
  footer,
  previewAspect,
  forceRender = true,
}: NativePurchaseDrawerProps) {
  const aspect =
    previewAspect && Number.isFinite(previewAspect) && previewAspect > 0 ? previewAspect : 1;
  return (
    <Drawer
      title={title}
      width="min(1060px, 100vw)"
      open={open}
      forceRender={forceRender}
      maskClosable={false}
      onClose={onClose}
      styles={{ body: { padding: 0, overflow: "hidden" } }}
    >
      <div className={styles.layout} data-native-drawer-layout>
        <section
          className={styles.preview}
          data-native-drawer-preview
          style={{ "--native-drawer-preview-aspect": aspect } as CSSProperties}
        >
          {preview}
        </section>
        <div className={styles.form} data-native-drawer-form>
          <div className={styles.fields} data-native-drawer-fields>
            {children}
          </div>
          {footer !== undefined && (
            <div className={styles.footer} data-native-drawer-footer>
              {footer}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
