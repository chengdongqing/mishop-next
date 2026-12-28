"use client";

import { Bars3Icon, XMarkIcon } from "@heroicons/react/24/outline";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

const narrowViewport = "(max-width: 900px)";
const interactive =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const adminLayoutTokens = {
  maxWidth: 1226,
  headerHeight: 64,
  sidebarWidth: 200,
  mainPaddingInline: 28,
  mainPaddingBlock: 32,
  footerPaddingBlock: 20,
} as const;

export function AdminHeader({ children, inert }: { children: ReactNode; inert?: boolean }) {
  return (
    <header
      className="sticky top-0 z-[45] box-border w-full shrink-0 grow-0 basis-auto border-b border-[#e5e5e5] bg-white"
      data-admin-header
      inert={inert}
    >
      <div
        className="mx-auto box-border flex min-h-[var(--admin-ui-header-height,64px)] w-full max-w-[var(--admin-ui-max-width,1226px)] items-center justify-between gap-[16px] px-[24px]"
        data-admin-header-inner
      >
        {children}
      </div>
    </header>
  );
}

export function AdminFooter({ details, inert }: { details: ReactNode; inert?: boolean }) {
  return (
    <footer
      className="box-border w-full shrink-0 grow-0 basis-auto border-bs border-[var(--admin-border,var(--pod-admin-border,#e5e5e5))] bg-[var(--admin-surface,var(--pod-admin-surface,#fff))] text-[12px] leading-[20px] text-[var(--admin-secondary,var(--pod-admin-secondary,#737373))]"
      data-admin-footer
      inert={inert}
    >
      <div className="mx-auto box-border flex min-h-[64px] w-full max-w-[var(--admin-ui-max-width,1226px)] items-center justify-end px-[24px] py-[20px] [@media(max-width:480px)]:px-[16px]">
        <p className="m-0 text-end text-[12px] leading-[20px] text-[var(--admin-secondary,var(--pod-admin-secondary,#737373))] tabular-nums">
          {details}
        </p>
      </div>
    </footer>
  );
}

export function AdminLayout({
  header,
  navigation,
  footerDetails,
  mainId = "admin-main",
  lang = "zh-CN",
  dir = "ltr",
  skipLabel = "跳到主要内容",
  navigationLabel = "后台模块",
  closeNavigationLabel = "关闭导航",
  className,
  children,
}: {
  header: ReactNode;
  navigation: ReactNode;
  footerDetails: ReactNode;
  mainId?: string;
  lang?: string;
  dir?: "ltr" | "rtl";
  skipLabel?: string;
  navigationLabel?: string;
  closeNavigationLabel?: string;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [previousPath, setPreviousPath] = useState(pathname);
  const drawerId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDivElement>(null);
  if (previousPath !== pathname) {
    setPreviousPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    const media = window.matchMedia(narrowViewport);
    const onResize = () => {
      if (!media.matches) setOpen(false);
    };
    media.addEventListener("change", onResize);
    return () => media.removeEventListener("change", onResize);
  }, []);
  useEffect(() => {
    if (!open) return;
    const originalOverflow = document.body.style.overflow;
    const triggerElement = trigger.current;
    const drawerElement = drawer.current;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      } else if (event.key === "Tab") {
        const controls = Array.from(
          drawer.current?.querySelectorAll<HTMLElement>(interactive) ?? [],
        ).filter(
          (element) => element.getClientRects().length && !element.closest("[hidden], [inert]"),
        );
        if (!controls.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (
          event.shiftKey &&
          (document.activeElement === first || !drawer.current?.contains(document.activeElement))
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          (document.activeElement === last || !drawer.current?.contains(document.activeElement))
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    const onNavigation = (event: MouseEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest("a[href]") &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey
      )
        setOpen(false);
    };
    drawerElement?.addEventListener("click", onNavigation);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", onKeyDown);
      drawerElement?.removeEventListener("click", onNavigation);
      if (window.matchMedia(narrowViewport).matches) triggerElement?.focus();
    };
  }, [open]);
  return (
    <div
      lang={lang}
      dir={dir}
      className={[
        "[--admin-ui-max-width:1226px] [--admin-ui-header-height:64px] [--admin-ui-sidebar-width:200px] [--admin-ui-pad-inline:28px] [--admin-ui-pad-block:32px] box-border flex min-h-screen w-full flex-col bg-[#f6f7f9] text-[#333] supports-[height:100dvh]:min-h-dvh",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      data-admin-layout
    >
      <a
        href={"#" + mainId}
        inert={open}
        className="fixed start-[12px] top-[12px] z-[999] -translate-y-[160%] bg-white px-[18px] py-[10px] text-[#ae4200] focus:translate-y-0 focus:outline-2 focus:outline-offset-[3px] focus:outline-[#b54700]"
      >
        {skipLabel}
      </a>
      <AdminHeader inert={open}>
        <button
          type="button"
          data-admin-nav-trigger
          ref={trigger}
          aria-label={navigationLabel}
          aria-expanded={open}
          aria-controls={drawerId}
          onClick={() => setOpen(true)}
        >
          <Bars3Icon className="size-6" aria-hidden />
        </button>
        {header}
      </AdminHeader>
      <div
        className="mx-auto box-border grid w-full min-w-0 max-w-[var(--admin-ui-max-width,1226px)] flex-[1_0_auto] grid-cols-[var(--admin-ui-sidebar-width,200px)_minmax(0,1fr)] items-stretch"
        data-admin-frame
      >
        {open && <div data-admin-nav-backdrop aria-hidden="true" onClick={() => setOpen(false)} />}
        <div
          id={drawerId}
          ref={drawer}
          data-admin-nav-drawer
          data-open={open}
          role={open ? "dialog" : undefined}
          aria-modal={open ? true : undefined}
          aria-label={open ? navigationLabel : undefined}
        >
          <button
            type="button"
            data-admin-nav-close
            ref={closeButton}
            aria-label={closeNavigationLabel}
            onClick={() => setOpen(false)}
          >
            <XMarkIcon className="size-6" aria-hidden />
          </button>
          {navigation}
        </div>
        <main
          id={mainId}
          tabIndex={-1}
          inert={open}
          className="box-border min-w-0 overflow-x-clip px-[var(--admin-ui-pad-inline,28px)] py-[var(--admin-ui-pad-block,32px)]"
          data-admin-main
        >
          {children}
        </main>
      </div>
      <AdminFooter details={footerDetails} inert={open} />
    </div>
  );
}
