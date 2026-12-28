"use client";
import { Drawer } from "antd";
import type { CSSProperties, ReactNode } from "react";
import styles from "./NativePurchaseDrawer.module.css";
import nativeFormStyles from "@pod/features/(front)/styles.module.css";

export interface NativePurchaseDrawerProps {
  open: boolean;
  onClose(): void;
  title: ReactNode;
  preview: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  previewAspect?: number;
  forceRender?: boolean;
  buyerAppearance?: boolean;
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
  buyerAppearance = false,
}: NativePurchaseDrawerProps) {
  const aspect =
    previewAspect && Number.isFinite(previewAspect) && previewAspect > 0 ? previewAspect : 1;
  return (
    <Drawer
      title={title}
      size={"min(1060px, 100vw)"}
      open={open}
      forceRender={forceRender}
      mask={{ closable: false }}
      onClose={onClose}
      styles={{ body: { padding: 0, overflow: "hidden" } }}
    >
      <div
        className={
          styles.layout +
          (buyerAppearance ? " " + nativeFormStyles.BuyerDrawer : "") +
          " grid h-full min-h-0 grid-cols-[minmax(0,48%)_minmax(0,52%)] grid-rows-[minmax(0,1fr)] overflow-hidden"
        }
        data-native-drawer-layout
        data-native-buyer-drawer={buyerAppearance ? "" : undefined}
      >
        <section
          className={
            styles.preview +
            " flex min-h-0 min-w-0 flex-col items-center justify-center gap-3 overflow-hidden bg-transparent p-8"
          }
          data-native-drawer-preview
          style={{ "--native-drawer-preview-aspect": aspect } as CSSProperties}
        >
          {preview}
        </section>
        <div
          className={
            styles.form +
            " flex min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--pod-admin-surface,var(--color-bg,#fff))]"
          }
          data-native-drawer-form
        >
          <div
            className={
              styles.fields +
              " min-h-0 flex-[1_1_auto] overflow-y-auto overscroll-contain px-10 py-6"
            }
            data-native-drawer-fields
          >
            {children}
          </div>
          {footer !== undefined && (
            <div
              className={
                styles.footer +
                " z-2 flex-none border-t border-[var(--pod-admin-border,var(--color-border,#e5e7eb))] bg-[var(--pod-admin-surface,var(--color-bg,#fff))] px-10 py-6"
              }
              data-native-drawer-footer
            >
              {footer}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
