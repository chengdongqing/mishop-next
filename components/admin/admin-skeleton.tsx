import type { CSSProperties } from "react";
import { coreMessages } from "@/i18n/admin/core";
import styles from "./admin-skeleton.module.css";

const spacerClass = "flex-1";
const previewClass = "aspect-[4/3] w-full";
const fieldClass = "grid gap-[8px] py-[3px]";
const tinyThumbClass = "size-[34px]";
const fontPreviewClass = "h-[84px] w-full";
import {
  campaignListSurfaceClass,
  campaignSearchClass,
} from "@/app/admin/customization/customized-products/list-layout";
import { AdminPageHeaderFrame, adminWorkspacePageClass } from "@/components/admin/page-header";

export type AdminSkeletonVariant =
  | "dashboard"
  | "table"
  | "grid"
  | "detail"
  | "resources"
  | "editor"
  | "layer"
  | "flash"
  | "launch"
  | "document"
  | "campaign"
  | "campaign-list"
  | "campaign-select"
  | "library"
  | "fonts"
  | "content"
  | "taxonomy"
  | "form"
  | "import"
  | "product"
  | "order"
  | "customer"
  | "roles"
  | "audit";
function Bar({ width = "60%", height = 14 }: { width?: string; height?: number }) {
  return <span className={styles.block} style={{ inlineSize: width, blockSize: height }} />;
}
function Rows({ count = 7, avatar = false }: { count?: number; avatar?: boolean }) {
  return (
    <div>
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
      <span className={spacerClass} />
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
            <div className={`${styles.block} ${previewClass}`} />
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
          <div className={fieldClass} key={i}>
            <Bar width="24%" />
            <Bar width="100%" height={38} />
          </div>
        ))}
      </div>
      <div className={styles.card}>
        <Bar width="62%" height={20} />
        <div className={`${styles.block} ${previewClass}`} />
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
        <div className="grid grid-cols-3 gap-[12px]">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={`${styles.block} ${previewClass}`} />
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
function Metrics({ count = 4 }: { count?: number }) {
  return (
    <div className={styles.statGrid} style={{ "--sk-count": count } as CSSProperties}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`${styles.card} ${styles.stat}`}>
          <span className={`${styles.block} ${styles.statIcon}`} />
          <div>
            <Bar width="80%" />
            <Bar width="48%" height={28} />
          </div>
        </div>
      ))}
    </div>
  );
}
function Toolbar({ tabs = 0 }: { tabs?: number }) {
  return (
    <div className={styles.filters}>
      {Array.from({ length: tabs }, (_, i) => (
        <Bar key={i} width="90px" height={34} />
      ))}
      <span className={spacerClass} />
      <Bar width="130px" height={34} />
      <Bar width="190px" height={34} />
    </div>
  );
}
function Promotion({ flash }: { flash: boolean }) {
  return (
    <>
      <Metrics />
      <section className={styles.card} data-skeleton-region="activity-list">
        <Toolbar />
        {!flash && (
          <div className={styles.tableHead}>
            <Bar />
            <Bar />
            <Bar />
            <Bar />
          </div>
        )}
        {Array.from({ length: flash ? 3 : 5 }, (_, i) => (
          <div key={i} className={flash ? styles.eventRow : styles.launchRow}>
            <div className={styles.identity}>
              <span className={`${styles.block} ${styles.thumbnail}`} />
              <div>
                <Bar width="85%" height={18} />
                <Bar width="64%" />
              </div>
            </div>
            <div>
              {flash && (
                <div className={styles.thumbStrip}>
                  {[0, 1, 2].map((j) => (
                    <span key={j} className={`${styles.block} ${tinyThumbClass}`} />
                  ))}
                </div>
              )}
              <Bar width="80%" />
              <Bar width="56%" />
            </div>
            <div>
              <Bar width="65%" />
              <Bar width="45%" />
            </div>
            <Bar width="100px" height={34} />
          </div>
        ))}
      </section>
    </>
  );
}
function Document() {
  return (
    <div className={styles.card}>
      <Toolbar tabs={3} />
      <div className={styles.filters}>
        <Bar width="160px" height={32} />
        <Bar width="72px" />
        <span className={spacerClass} />
        <Bar width="112px" height={32} />
      </div>
      <div className={styles.equalCols}>
        <section className={fieldClass}>
          <Bar width="35%" height={20} />
          <Bar width="50%" height={12} />
          <span className={`${styles.block} ${styles.documentPane}`} />
        </section>
        <section className={fieldClass}>
          <Bar width="30%" height={20} />
          <div className={styles.paper}>
            {[90, 100, 97, 75, 94, 83, 100, 90, 60, 96, 90, 100].map((w, i) => (
              <Bar key={i} width={w + "%"} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
function Campaign() {
  return (
    <>
      <div className={styles.card}>
        <Bar width="30%" height={22} />
        <div className={fieldClass}>
          <Bar width="18%" />
          <Bar width="min(100%,480px)" height={36} />
        </div>
        <div className={styles.identity}>
          <span className={`${styles.block} ${styles.thumbnail}`} />
          <div>
            <Bar width="90%" />
            <Bar width="70%" />
          </div>
        </div>
        <Bar width="28%" />
        <div className={fieldClass}>
          {[0, 1].map((i) => (
            <div key={i} className={styles.identity}>
              <span className={`${styles.block} ${styles.thumbnail}`} />
              <div>
                <Bar width="100%" />
                <Bar width="65%" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className={styles.card}>
        <Bar width="24%" height={22} />
        <div className={styles.equalCols} data-skeleton-region="composition">
          <div className={fieldClass}>
            <div className={`${styles.block} ${previewClass}`} />
            <div className={styles.thumbStrip}>
              {[0, 1, 2].map((i) => (
                <span key={i} className={`${styles.block} ${styles.thumbnail}`} />
              ))}
            </div>
          </div>
          <div className={fieldClass}>
            <Bar width="70%" height={24} />
            <Bar width="25%" height={22} />
            <Toolbar tabs={2} />
            <Fields count={3} />
            <Bar width="100%" height={40} />
          </div>
        </div>
      </div>
    </>
  );
}
function Fields({ count = 6 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div className={fieldClass} key={i}>
          <Bar width="28%" />
          <Bar width="100%" height={36} />
        </div>
      ))}
    </>
  );
}
function Form({ kind }: { kind: "form" | "import" | "roles" | "product" }) {
  return (
    <div className={styles.card}>
      {kind === "product" && (
        <div className={styles.equalCols}>
          <div className={`${styles.block} ${previewClass}`} />
          <div className={fieldClass}>
            <Fields count={4} />
          </div>
        </div>
      )}
      {kind === "import" ? (
        <>
          <Bar width="44%" height={24} />
          <Bar width="75%" />
          <Bar width="100%" height={170} />
          <Toolbar />
        </>
      ) : kind === "roles" ? (
        <>
          <Bar width="38%" height={22} />
          <Fields count={2} />
          <div className={styles.equalCols}>
            {[0, 1, 2, 3].map((i) => (
              <section key={i} className={styles.card}>
                <Bar width="65%" height={18} />
                {[0, 1, 2].map((j) => (
                  <Bar key={j} width="80%" />
                ))}
              </section>
            ))}
          </div>
        </>
      ) : (
        <div className={styles.equalCols}>
          <Fields count={kind === "product" ? 4 : 6} />
        </div>
      )}
      <div className={styles.filters}>
        <span className={spacerClass} />
        <Bar width="100px" height={36} />
        <Bar width="126px" height={36} />
      </div>
    </div>
  );
}
function Records({ customer = false }: { customer?: boolean }) {
  return (
    <>
      <div className={styles.equalCols} data-skeleton-region="record-details">
        {[0, 1].map((i) => (
          <section className={styles.card} key={i}>
            <Bar width="46%" height={20} />
            {!customer && i === 0 && <Bar width="32%" height={30} />}
            <Pairs count={4} />
          </section>
        ))}
      </div>
      <section className={styles.card}>
        <Bar width="30%" height={22} />
        <Rows avatar count={3} />
      </section>
    </>
  );
}
function Pairs({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex justify-between gap-[12px] py-[5px]">
          <Bar width="32%" />
          <Bar width="40%" />
        </div>
      ))}
    </>
  );
}
function Tabbed({ count = 4 }: { count?: number }) {
  return (
    <>
      <div className={styles.filters}>
        {Array.from({ length: count }, (_, i) => (
          <Bar key={i} width="96px" height={34} />
        ))}
      </div>
      <div className={styles.card}>
        <Toolbar />
        <div className={styles.tableHead}>
          <Bar />
          <Bar />
          <Bar />
          <Bar />
        </div>
        <Rows avatar />
      </div>
    </>
  );
}
/** Same page frame, card tabs, search and table column geometry as ProductBindingTable. */
function CampaignList({ selecting }: { selecting: boolean }) {
  const columns = selecting
    ? ["190px", undefined, undefined, "120px"]
    : ["190px", undefined, "120px", "166px", "105px", "156px"];
  return (
    <div className={adminWorkspacePageClass} data-skeleton-region="campaign-list">
      <AdminPageHeaderFrame
        variant="workspace"
        data-skeleton-region="campaign-header"
        heading={
          <>
            <Bar width={selecting ? "210px" : "180px"} height={28} />
            <div className={styles.campaignDescription}>
              <Bar width="420px" height={14} />
            </div>
          </>
        }
        actions={
          <div className={styles.campaignActions}>
            <Bar width="84px" height={32} />
            {!selecting && <Bar width="132px" height={40} />}
          </div>
        }
      />
      {!selecting && (
        <div className={styles.campaignTabs} data-skeleton-region="campaign-tabs">
          {[64, 76, 76, 88].map((width, index) => (
            <div className={styles.campaignTab} key={index} data-skeleton-tab>
              <Bar width={width / 2 + "px"} height={14} />
            </div>
          ))}
        </div>
      )}
      <div className={campaignListSurfaceClass(selecting)}>
        <div className={campaignSearchClass}>
          <Bar width="100%" height={40} />
        </div>
        <div className={styles.campaignTableViewport}>
          <table
            className={styles.campaignTable}
            style={{ minWidth: selecting ? 600 : 830 }}
            data-skeleton-region="campaign-table"
          >
            <colgroup>
              {columns.map((width, index) => (
                <col key={index} style={{ width }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {columns.map((_, index) => (
                  <th key={index}>
                    <Bar width={index === 3 ? "82px" : "60px"} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 5 }, (_, index) => (
                <tr key={index} data-skeleton-row>
                  <td aria-hidden="true">
                    <div className={styles.campaignImages}>
                      <span
                        className={`${styles.block} ${styles.campaignImage}`}
                        data-skeleton-thumbnail
                      />
                      <span
                        className={`${styles.block} ${styles.campaignImage}`}
                        data-skeleton-thumbnail
                      />
                    </div>
                  </td>
                  <td>
                    <Bar width="75%" />
                  </td>
                  {selecting ? (
                    <td>
                      <Bar width="64px" height={22} />
                    </td>
                  ) : (
                    <>
                      <td>
                        <Bar width="62px" height={22} />
                      </td>
                      <td>
                        <Bar width="116px" height={14} />
                      </td>
                      <td aria-hidden="true">
                        <span className={`${styles.block} ${styles.campaignSwitch}`} />
                      </td>
                    </>
                  )}
                  <td>
                    <div className={styles.campaignRowActions}>
                      {selecting ? (
                        <Bar width="66px" />
                      ) : (
                        [0, 1, 2].map((item) => <Bar key={item} width="28px" height={28} />)
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={styles.campaignPagination}>
          {[0, 1, 2].map((item) => (
            <Bar key={item} width="32px" height={32} />
          ))}
        </div>
      </div>
    </div>
  );
}
function Library({ fonts = false }: { fonts?: boolean }) {
  return (
    <div className={fonts ? fieldClass : styles.resources}>
      {!fonts && (
        <aside className={styles.card}>
          <Bar width="100%" height={36} />
          {[84, 70, 92, 78, 68, 85].map((w, i) => (
            <Bar key={i} width={w + "%"} height={20} />
          ))}
        </aside>
      )}
      <div>
        <Filters />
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
function Editor() {
  return (
    <div className={styles.editor}>
      <div className={styles.editorHeader}>
        <Bar width="112px" height={24} />
        <Bar width="136px" height={18} />
        <span className={spacerClass} />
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
          <div className={`${styles.block} ${previewClass}`} />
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
        {!contentOnly &&
          !["editor", "layer", "campaign-list", "campaign-select"].includes(variant) && (
            <div className={styles.header}>
              <div className="grid min-w-0 gap-[10px]">
                <Bar width="180px" height={25} />
                <Bar width="240px" height={12} />
              </div>
              <Bar width="110px" height={34} />
            </div>
          )}
        {variant === "flash" ? (
          <Promotion flash />
        ) : variant === "launch" ? (
          <Promotion flash={false} />
        ) : variant === "document" ? (
          <Document />
        ) : variant === "campaign" ? (
          <Campaign />
        ) : variant === "campaign-list" || variant === "campaign-select" ? (
          <CampaignList selecting={variant === "campaign-select"} />
        ) : variant === "library" ? (
          <Library />
        ) : variant === "fonts" ? (
          <Library fonts />
        ) : variant === "content" || variant === "taxonomy" ? (
          <>
            <Metrics count={variant === "content" ? 5 : 3} />
            <Tabbed count={variant === "content" ? 2 : 2} />
          </>
        ) : variant === "form" ||
          variant === "import" ||
          variant === "roles" ||
          variant === "product" ? (
          <Form kind={variant} />
        ) : variant === "order" || variant === "customer" ? (
          <Records customer={variant === "customer"} />
        ) : variant === "audit" ? (
          <>
            <Table />
            <div className={styles.card}>
              <Bar width="40%" height={20} />
              <Rows count={4} />
            </div>
          </>
        ) : variant === "dashboard" ? (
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
