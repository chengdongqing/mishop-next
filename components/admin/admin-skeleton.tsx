import { coreMessages } from "@/i18n/admin/core";
import styles from "./admin-skeleton.module.css";

export type AdminSkeletonVariant =
  | "dashboard"
  | "table"
  | "grid"
  | "detail"
  | "resources"
  | "editor"
  | "layer";
function Bar({ width = "60%", height = 14 }: { width?: string; height?: number }) {
  return <span className={styles.block} style={{ inlineSize: width, blockSize: height }} />;
}
function Rows({ count = 7, avatar = false }: { count?: number; avatar?: boolean }) {
  return (
    <div className={styles.rows}>
      {Array.from({ length: count }, (_, i) => (
        <div className={styles.row} key={i}>
          {avatar && <span className={`${styles.block} ${styles.avatar}`} />}
          <Bar width="65%" />
          <Bar width="42%" />
          <Bar width="55%" />
          <Bar width="38%" />
        </div>
      ))}
    </div>
  );
}
function Filters() {
  return (
    <div className={styles.filters}>
      <Bar width="164px" height={34} />
      <Bar width="110px" height={34} />
      <span className={styles.spacer} />
      <Bar width="96px" height={34} />
    </div>
  );
}
function Table() {
  return (
    <div className={styles.card}>
      <Filters />
      <div className={styles.tableHead}>
        <Bar width="32%" />
        <Bar width="28%" />
        <Bar width="32%" />
        <Bar width="24%" />
      </div>
      <Rows avatar />
    </div>
  );
}
function Grid() {
  return (
    <div>
      <Filters />
      <div className={styles.grid}>
        {Array.from({ length: 8 }, (_, i) => (
          <div className={styles.card} key={i}>
            <div className={`${styles.block} ${styles.preview}`} />
            <Bar width="74%" />
            <Bar width="44%" />
          </div>
        ))}
      </div>
    </div>
  );
}
function Detail() {
  return (
    <div className={styles.detail}>
      <div className={styles.card}>
        <Bar width="32%" height={20} />
        {Array.from({ length: 6 }, (_, i) => (
          <div className={styles.field} key={i}>
            <Bar width="24%" />
            <Bar width="100%" height={38} />
          </div>
        ))}
      </div>
      <div className={styles.card}>
        <Bar width="62%" height={20} />
        <div className={`${styles.block} ${styles.preview}`} />
        <Bar width="88%" />
        <Bar width="62%" />
      </div>
    </div>
  );
}
function Resources() {
  return (
    <div className={styles.resources}>
      <div className={styles.card}>
        <Bar width="100%" height={34} />
        {Array.from({ length: 7 }, (_, i) => (
          <Bar key={i} width={i % 3 === 0 ? "95%" : "77%"} height={20} />
        ))}
      </div>
      <div className={styles.card}>
        <Bar width="34%" height={22} />
        <div className={styles.resourceGrid}>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={`${styles.block} ${styles.preview}`} />
          ))}
        </div>
        <Bar width="62%" />
      </div>
    </div>
  );
}
function Dashboard() {
  return (
    <>
      <div className={styles.metrics}>
        {Array.from({ length: 4 }, (_, i) => (
          <div className={styles.card} key={i}>
            <Bar width="64%" />
            <Bar width="42%" height={30} />
            <Bar width="78%" height={10} />
          </div>
        ))}
      </div>
      <div className={styles.detail}>
        <div className={styles.card}>
          <Bar width="35%" height={20} />
          <div className={styles.chart}>
            {[34, 54, 44, 76, 61, 86, 52, 72].map((h, i) => (
              <span key={i} className={styles.block} style={{ blockSize: h + "%" }} />
            ))}
          </div>
        </div>
        <div className={styles.card}>
          <Bar width="50%" height={20} />
          <Rows count={4} />
        </div>
      </div>
      <Table />
    </>
  );
}
function Layer() {
  return (
    <div className={styles.layer}>
      <Bar width="45%" height={20} />
      {Array.from({ length: 5 }, (_, i) => (
        <div className={styles.field} key={i}>
          <Bar width="64%" />
          <Bar width="100%" height={32} />
        </div>
      ))}
    </div>
  );
}
function Editor() {
  return (
    <div className={styles.editor}>
      <div className={styles.editorHeader}>
        <Bar width="112px" height={24} />
        <Bar width="136px" height={18} />
        <span className={styles.spacer} />
        <Bar width="80px" height={30} />
        <Bar width="72px" height={30} />
      </div>
      <div className={styles.editorBody}>
        <div className={styles.editorSide}>
          <Bar width="45%" height={22} />
          {Array.from({ length: 6 }, (_, i) => (
            <div className={styles.layerRow} key={i}>
              <span className={`${styles.block} ${styles.avatar}`} />
              <Bar width="72%" />
            </div>
          ))}
          <Layer />
        </div>
        <div className={styles.editorCenter}>
          <div className={styles.editorToolbar}>
            {Array.from({ length: 8 }, (_, i) => (
              <Bar key={i} width="30px" height={30} />
            ))}
          </div>
          <div className={styles.canvas}>
            <span className={styles.artboard} />
          </div>
        </div>
        <div className={styles.editorSide}>
          <Bar width="70%" height={24} />
          <div className={`${styles.block} ${styles.preview}`} />
          <Layer />
        </div>
      </div>
    </div>
  );
}
/** Stable, semantically silent placeholders for initial loads, not a click-blocking overlay. */
export default function AdminSkeleton({
  variant = "table",
  contentOnly = false,
}: {
  variant?: AdminSkeletonVariant;
  contentOnly?: boolean;
}) {
  return (
    <div
      className={`${styles.skeleton} ${variant === "editor" ? styles.editorShell : variant === "layer" ? styles.layerShell : ""}`}
      data-admin-skeleton={variant}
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
        {!contentOnly && variant !== "editor" && variant !== "layer" && (
          <div className={styles.header}>
            <div className={styles.heading}>
              <Bar width="180px" height={25} />
              <Bar width="240px" height={12} />
            </div>
            <Bar width="110px" height={34} />
          </div>
        )}
        {variant === "dashboard" ? (
          <Dashboard />
        ) : variant === "grid" ? (
          <Grid />
        ) : variant === "detail" ? (
          <Detail />
        ) : variant === "resources" ? (
          <Resources />
        ) : variant === "editor" ? (
          <Editor />
        ) : variant === "layer" ? (
          <Layer />
        ) : (
          <Table />
        )}
      </div>
    </div>
  );
}
