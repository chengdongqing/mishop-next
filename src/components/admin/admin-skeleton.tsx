import { coreMessages } from "@/i18n/admin/core";
import { editorMessages } from "@/i18n/admin/editor";
import ArtworkWorkspaceFrame from "@pod/components/EditorWorkspace/ArtworkWorkspaceFrame";
import styles from "./admin-skeleton.module.css";

const spacerClass = "flex-1";
const previewClass = "aspect-[4/3] w-full";
const fieldClass = "grid gap-[8px] py-[3px]";

const fontPreviewClass = "h-[84px] w-full";
export type AdminSkeletonVariant = "editor" | "layer" | "library" | "fonts";
export function Bar({ width = "60%", height = 14 }: { width?: string; height?: number }) {
  return <span className={styles.block} style={{ inlineSize: width, blockSize: height }} />;
}
function Filters() {
  return (
    <div className={styles.filters}>
      <Bar width="164px" height={34} />
      <Bar width="110px" height={34} />
      <span className={spacerClass} />
      <Bar width="96px" height={34} />
    </div>
  );
}
function Library({ fonts = false }: { fonts?: boolean }) {
  return (
    <div className={fieldClass}>
      <div>
        {!fonts && <Filters />}
        <div className={fonts ? styles.fontGrid : styles.grid}>
          {Array.from({ length: 6 }, (_, i) => (
            <div className={styles.card} key={i}>
              <Bar width="65%" height={20} />
              <div className={`${styles.block} ${fonts ? fontPreviewClass : previewClass}`} />
              <Bar width="45%" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
function Layer() {
  return (
    <div className={styles.layer}>
      <Bar width="45%" height={20} />
      {Array.from({ length: 5 }, (_, i) => (
        <div className={fieldClass} key={i}>
          <Bar width="64%" />
          <Bar width="100%" height={32} />
        </div>
      ))}
    </div>
  );
}
function EditorSkeletonText({ values }: { values: readonly [string, string, string, string] }) {
  return (
    <span>
      <span className={styles.loadingZh} lang="zh-CN">
        {values[0]}
      </span>
      <span className={styles.loadingTw} lang="zh-TW">
        {values[1]}
      </span>
      <span className={styles.loadingEn} lang="en">
        {values[2]}
      </span>
      <span className={styles.loadingAr} lang="ar">
        {values[3]}
      </span>
    </span>
  );
}
function Editor({ previewOpen }: { previewOpen: boolean }) {
  return (
    <div className={styles.editor}>
      <div data-editor-header className={styles.editorHeader}>
        <span className={styles.editorLabel}>
          <EditorSkeletonText values={editorMessages["设计编辑器"]} />
        </span>
        <Bar width="104px" height={15} />
        <span className={spacerClass} />
        <span className={styles.editorAction}>
          <EditorSkeletonText values={editorMessages["取消"]} />
        </span>
        <span className={styles.editorAction}>
          <EditorSkeletonText values={editorMessages["保存&关闭"]} />
        </span>
      </div>
      <ArtworkWorkspaceFrame
        previewOpen={previewOpen}
        left={
          <aside data-editor-sidebar className={styles.editorSide}>
            <div className={styles.editorTemplate}>
              <Bar width="52%" height={19} />
              <Bar width="30px" height={25} />
            </div>
            {Array.from({ length: 6 }, (_, i) => (
              <div data-editor-layer-row className={styles.layerRow} key={i}>
                <span className={`${styles.block} ${styles.avatar}`} />
                <Bar width={i % 2 ? "50%" : "66%"} height={12} />
                <span className={spacerClass} />
                <Bar width="16px" height={16} />
              </div>
            ))}
          </aside>
        }
        center={
          <div className={styles.editorCenter}>
            <div data-editor-toolbar className={styles.editorToolbar}>
              {Array.from({ length: 9 }, (_, i) => (
                <Bar key={i} width={i === 3 || i === 7 ? "52px" : "26px"} height={24} />
              ))}
            </div>
            <div data-editor-viewport className={styles.canvas}>
              <span data-editor-canvas-surface className={styles.artboard} />
              <div className={styles.editorZoom}>
                <Bar width="24px" height={22} />
                <Bar width="45px" height={14} />
                <Bar width="24px" height={22} />
              </div>
            </div>
          </div>
        }
        right={
          <aside
            data-artwork-preview-panel
            className={`${styles.editorSide} ${styles.editorPreview}`}
          >
            <div className={styles.editorMode}>
              <span className={styles.editorLabel}>
                <EditorSkeletonText values={editorMessages["模式:"]} />
              </span>
              <div className={styles.editorModeSwitch}>
                <span className={styles.editorSelected}>
                  <EditorSkeletonText values={editorMessages["预览"]} />
                </span>
                <span>
                  <EditorSkeletonText values={editorMessages["排序"]} />
                </span>
              </div>
            </div>
            <div className={styles.previewActions}>
              <span className={styles.editorAction}>
                <EditorSkeletonText values={editorMessages["刷新表单"]} />
              </span>
              <span className={styles.editorAction}>
                <EditorSkeletonText values={editorMessages["预览效果"]} />
              </span>
            </div>
            <div className={`${styles.block} ${styles.editorPreviewImage}`} />
            <Layer />
          </aside>
        }
      />
    </div>
  );
}
/** Stable, semantically silent placeholders for initial loads, not a click-blocking overlay. */
export default function AdminSkeleton({
  variant,
  contentOnly = false,
  embedded = false,
  previewOpen = true,
}: {
  variant: AdminSkeletonVariant;
  contentOnly?: boolean;
  embedded?: boolean;
  previewOpen?: boolean;
}) {
  return (
    <div
      className={`${styles.skeleton} ${variant === "editor" ? styles.editorShell + (embedded ? " " + styles.editorEmbedded : "") : variant === "layer" ? styles.layerShell : ""}`}
      data-admin-skeleton={variant}
      data-editor-shell={variant === "editor" && !embedded ? "" : undefined}
      aria-busy="true"
      role="status"
    >
      <span className="sr-only">
        <span className={styles.loadingZh} lang="zh-CN">
          {coreMessages["common.loading"][0]}
        </span>
        <span className={styles.loadingTw} lang="zh-TW">
          {coreMessages["common.loading"][1]}
        </span>
        <span className={styles.loadingEn} lang="en">
          {coreMessages["common.loading"][2]}
        </span>
        <span className={styles.loadingAr} lang="ar">
          {coreMessages["common.loading"][3]}
        </span>
      </span>
      <div className={styles.content} aria-hidden="true">
        {!contentOnly && !["editor", "layer"].includes(variant) && (
          <div className={styles.header}>
            <div className="grid min-w-0 gap-[10px]">
              <Bar width="180px" height={25} />
              <Bar width="240px" height={12} />
            </div>
            <Bar width="110px" height={34} />
          </div>
        )}
        {variant === "library" ? (
          <Library />
        ) : variant === "fonts" ? (
          <Library fonts />
        ) : variant === "editor" ? (
          <Editor previewOpen={previewOpen} />
        ) : (
          <Layer />
        )}
      </div>
    </div>
  );
}
