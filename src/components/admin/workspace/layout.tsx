import type { ReactNode } from "react";

export const adminLayoutTokens = {
  maxWidth: 1226,
  headerHeight: 64,
  sidebarWidth: 200,
  mainPaddingInline: 28,
  mainPaddingBlock: 32,
  footerPaddingBlock: 20,
} as const;

export function AdminHeader({ children }: { children: ReactNode }) {
  return (
    <header
      className="sticky top-0 z-[45] box-border w-full shrink-0 grow-0 basis-auto border-b border-[#e5e5e5] bg-white"
      data-admin-header
    >
      <div
        className="mx-auto box-border flex min-h-[var(--admin-ui-header-height,64px)] w-full max-w-[var(--admin-ui-max-width,1226px)] items-center justify-between gap-[16px] px-[24px] [@media(max-width:760px)]:flex-wrap [@media(max-width:760px)]:px-[16px] [@media(max-width:760px)]:py-[12px]"
        data-admin-header-inner
      >
        {children}
      </div>
    </header>
  );
}

export function AdminFooter({ details }: { details: ReactNode }) {
  return (
    <footer
      className="box-border w-full shrink-0 grow-0 basis-auto border-bs border-[var(--admin-border,var(--pod-admin-border,#e5e5e5))] bg-[var(--admin-surface,var(--pod-admin-surface,#fff))] text-[12px] leading-[20px] text-[var(--admin-secondary,var(--pod-admin-secondary,#737373))]"
      data-admin-footer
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
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      lang={lang}
      dir={dir}
      className={[
        "[--admin-ui-max-width:1226px] [--admin-ui-header-height:64px] [--admin-ui-sidebar-width:200px] [--admin-ui-pad-inline:28px] [--admin-ui-pad-block:32px] box-border flex min-h-screen w-full flex-col bg-[#f6f7f9] text-[#333] supports-[height:100dvh]:min-h-dvh [@media(max-width:760px)]:[--admin-ui-pad-inline:16px] [@media(max-width:760px)]:[--admin-ui-pad-block:24px]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      data-admin-layout
    >
      <a
        href={"#" + mainId}
        className="fixed start-[12px] top-[12px] z-[999] -translate-y-[160%] bg-white px-[18px] py-[10px] text-[#ae4200] focus:translate-y-0 focus:outline-2 focus:outline-offset-[3px] focus:outline-[#b54700]"
      >
        {skipLabel}
      </a>
      <AdminHeader>{header}</AdminHeader>
      <div
        className="mx-auto box-border grid w-full min-w-0 max-w-[var(--admin-ui-max-width,1226px)] flex-[1_0_auto] grid-cols-[var(--admin-ui-sidebar-width,200px)_minmax(0,1fr)] items-stretch [@media(max-width:760px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:760px)]:[&>aside]:w-full [@media(max-width:760px)]:[&>aside]:border-e-0 [@media(max-width:760px)]:[&>aside]:border-b [@media(max-width:760px)]:[&>aside]:border-[#e5e5e5] [@media(max-width:760px)]:[&>aside]:py-[16px]"
        data-admin-frame
      >
        {navigation}
        <main
          id={mainId}
          tabIndex={-1}
          className="box-border min-w-0 overflow-x-auto px-[var(--admin-ui-pad-inline,28px)] py-[var(--admin-ui-pad-block,32px)]"
          data-admin-main
        >
          {children}
        </main>
      </div>
      <AdminFooter details={footerDetails} />
    </div>
  );
}
