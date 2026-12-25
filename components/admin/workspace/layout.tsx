import type { ReactNode } from "react";
import styles from "./layout.module.css";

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
    <header className={styles.header} data-admin-header>
      <div className={styles.headerInner} data-admin-header-inner>
        {children}
      </div>
    </header>
  );
}

export function AdminFooter({ title, details }: { title: ReactNode; details: ReactNode }) {
  return (
    <footer className={styles.footer} data-admin-footer>
      <div className={styles.footerInner}>
        <p className={styles.footerTitle}>{title}</p>
        <p>{details}</p>
      </div>
    </footer>
  );
}

export function AdminLayout({
  header,
  navigation,
  footerTitle,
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
  footerTitle: ReactNode;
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
      className={[styles.shell, className].filter(Boolean).join(" ")}
      data-admin-layout
    >
      <a href={"#" + mainId} className={styles.skipLink}>
        {skipLabel}
      </a>
      <AdminHeader>{header}</AdminHeader>
      <div className={styles.frame} data-admin-frame>
        {navigation}
        <main id={mainId} tabIndex={-1} className={styles.main} data-admin-main>
          {children}
        </main>
      </div>
      <AdminFooter title={footerTitle} details={footerDetails} />
    </div>
  );
}
