"use client";
import { Button, Space } from "antd";
import { Bar } from "@/components/admin/admin-skeleton";
import { EditorHeader } from "@pod/components/EditorWorkspace/EditorHeader";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import { useAdminT } from "@/i18n/admin/client";
import { dynamicEditorChrome as layout } from "./dynamic-editor-chrome";
/** Same shell, tracks and controls as the loaded editor; no spinning overlay. */
export default function DynamicEditorLoading({
  standalone = false,
  onClose,
}: {
  standalone?: boolean;
  onClose?: () => void;
}) {
  const t = useAdminT();
  const content = (
    <main
      data-editor-shell="dynamic"
      data-dynamic-editor-loading=""
      aria-busy="true"
      aria-label={t("catalog.dynamicPageEditor")}
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--editor-workspace)] text-[var(--editor-text)]"
    >
      <header className="shrink-0">
        <EditorHeader>
          <h1 className={chrome.heading}>{t("catalog.dynamicPageEditor")}</h1>
          <Space size={8}>
            {onClose ? (
              <Button type="text" htmlType="button" onClick={onClose}>
                {t("catalog.dynamicClose")}
              </Button>
            ) : (
              <Bar width="48px" height={24} />
            )}
            <Bar width="64px" height={32} />
          </Space>
        </EditorHeader>
      </header>
      <div data-editor-workspace="" className={layout.workspace}>
        <section data-editor-pane="" className={layout.pane + " min-h-[460px] lg:min-h-0"}>
          <div className={layout.metadata}>
            <div className="flex flex-wrap items-start gap-4">
              <div className="min-w-[160px] flex-1">
                <Bar width="66px" />
                <div className="mt-2">
                  <Bar width="100%" height={32} />
                </div>
                <div className="h-5" />
              </div>
              <div className="min-w-[110px]">
                <Bar width="80px" />
                <div className="mt-2">
                  <Bar width="110px" height={32} />
                </div>
              </div>
            </div>
          </div>
          <div className={layout.sourceTools}>
            <div className="mr-auto">
              <Bar width="60px" height={24} />
            </div>
            <Bar width="68px" height={28} />
            <Bar width="70px" height={28} />
            <Bar width="32px" height={32} />
          </div>
          <div className="flex h-[46px] shrink-0 items-center gap-5 border-b border-[var(--editor-border)] px-4">
            <Bar width="30px" />
            <Bar width="30px" />
            <span className="flex-1" />
            {Array.from({ length: 4 }, (_, i) => (
              <Bar key={i} width="20px" height={20} />
            ))}
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
            {[32, 56, 43, 72, 38, 58, 26].map((width, i) => (
              <Bar key={i} width={width + "%"} height={14} />
            ))}
          </div>
          <div className={layout.footer}>
            <Bar width="54px" height={12} />
          </div>
        </section>
        <section data-editor-pane="" className={layout.pane + " min-h-[460px] lg:min-h-0"}>
          <div className={layout.previewTools}>
            <Bar width="75px" />
            <Space size={8}>
              <Bar width="71px" height={34} />
              <Bar width="32px" height={30} />
            </Space>
          </div>
          <div className="min-h-0 flex-1 bg-[var(--editor-surface)] p-4">
            <Bar width="100%" height={160} />
            <div className="mt-4">
              <Bar width="60%" height={24} />
            </div>
          </div>
          <div className={layout.footer}>
            <Bar width="55%" height={12} />
          </div>
        </section>
      </div>
    </main>
  );
  return standalone ? <div className="pod-native-editor-frame">{content}</div> : content;
}
