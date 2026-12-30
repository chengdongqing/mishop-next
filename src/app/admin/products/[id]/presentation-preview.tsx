"use client";

import {
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Button, ConfigProvider, Empty, Radio, Tooltip } from "antd";
import { ComputerDesktopIcon, DevicePhoneMobileIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useLocale } from "next-intl";
import { LocalizedEditingLanguageContext } from "@/components/admin/localized-text-input";
import AdminAntdProvider from "@/components/admin/antd-provider";
import { Bar } from "@/components/admin/admin-skeleton";
import { EditorDialog } from "@pod/components/EditorWorkspace/EditorDialog";
import { useAdminT } from "@/i18n/admin/client";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { localizedContent } from "@/i18n/localized-content";
import { localeDirection } from "@/i18n/locales";
import type { Locale } from "@/types/common";
import type { DynamicProductTab, ProductDetailItem } from "@/types/product";
import Image from "next/image";
import { dynamicPreviewDocument } from "@/modules/admin/dynamic-page/preview";
import { readSessionDynamicPage } from "@/modules/admin/dynamic-page/drafts";
import { readDynamicPageDraft } from "./dynamic-page-actions";
import DynamicPreviewViewport from "./dynamic-preview-viewport";
import PreviewButton from "./preview-button";
import SegmentedControl from "@/components/ui/segmented-control";

function safeImage(value: string) {
  const trimmed = value.trim();
  if (/^\/(?![/\\])/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password)
      return trimmed;
  } catch {}
  return "";
}

function PreviewSkeleton({ mobile, headerHeight }: { mobile: boolean; headerHeight: number }) {
  return (
    <div
      aria-busy="true"
      data-presentation-preview-skeleton=""
      style={{ paddingTop: headerHeight }}
      className={
        "absolute inset-0 z-10 flex items-center justify-center" +
        (mobile ? " p-4" : " bg-[var(--admin-surface)]")
      }
    >
      <div
        className={
          "flex h-full w-full flex-col gap-5 overflow-hidden p-5" +
          (mobile
            ? " max-w-[390px] rounded-lg border border-[var(--admin-border)] bg-[var(--admin-surface)]"
            : "")
        }
      >
        <div className="mx-auto grid w-full max-w-xl justify-items-center gap-3 pt-6">
          <Bar width="42%" height={30} />
          <Bar width="65%" height={16} />
        </div>
        <div className="min-h-0 flex-1 rounded-xl bg-[var(--admin-subtle)] animate-pulse" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Bar width="100%" height={84} />
          <Bar width="100%" height={84} />
        </div>
      </div>
    </div>
  );
}

// Never run uploaded source or its built JS in the administrator document.
// The normal admin preview's double opaque sandbox and CSP handle all code.
function DynamicStory({
  pageId,
  mobile,
  session,
  runtime,
  runtimeFailed,
  onClose,
  headerHeight,
}: {
  pageId: number;
  mobile: boolean;
  session: boolean;
  runtime?: string;
  runtimeFailed: boolean;
  onClose: () => void;
  headerHeight: number;
}) {
  const t = useAdminT();
  const theme = useResolvedAdminAppearance();
  const frame = useRef<HTMLIFrameElement>(null);
  const [frameReady, setFrameReady] = useState(false);
  const [scale, setScale] = useState(1);
  const inset = Math.min(1000, Math.ceil(headerHeight / (scale || 1)));
  const [rendered, setRendered] = useState(false);
  const [renderFailed, setRenderFailed] = useState(false);
  const token = useId();
  const [payload, setPayload] = useState<
    | { format: "tsx" | "jsx" | "html"; artifact: { js: string; css: string; html: string } }
    | null
    | undefined
  >();
  useEffect(() => {
    let alive = true;
    if (!pageId) return;
    const load = async () => {
      try {
        const page = session
          ? readSessionDynamicPage(sessionStorage, pageId)
          : await readDynamicPageDraft(pageId).then((result) =>
              result.ok ? result.data : undefined,
            );
        if (alive)
          setPayload(page?.artifact ? { format: page.format, artifact: page.artifact } : null);
      } catch {
        if (alive) setPayload(null);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [pageId, session]);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const data = event.data;
      if (data?.type === "mishop-dynamic-preview-escape") onClose();
      if (
        data?.token === token &&
        (data.type === "mishop-dynamic-rendered" || data.type === "mishop-dynamic-preview-ready")
      )
        setRendered(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [token, onClose]);
  const sendDocument = useEffectEvent(() => {
    if (payload && runtime && frameReady) {
      const preview = frame.current?.closest("[data-presentation-preview]");
      const style = preview ? getComputedStyle(preview) : undefined;
      const gradient = style?.getPropertyValue("--glass-canvas-gradient").trim();
      const color = style?.getPropertyValue("--glass-canvas").trim();
      const background = gradient && color ? gradient + ", " + color : undefined;
      frame.current?.contentWindow?.postMessage(
        {
          type: "mishop-dynamic-preview",
          document: dynamicPreviewDocument(
            runtime,
            payload.artifact,
            payload.format,
            token,
            false,
            inset,
            theme,
            background && CSS.supports("background", background) ? background : undefined,
          ),
        },
        "*",
      );
    }
  });
  useEffect(() => {
    sendDocument();
  }, [payload, runtime, frameReady, token]);
  useEffect(() => {
    if (frameReady)
      frame.current?.contentWindow?.postMessage(
        { type: "mishop-dynamic-preview-inset", inset },
        "*",
      );
  }, [frameReady, inset, rendered]);
  useEffect(() => {
    if (!payload || !runtime || rendered) return;
    const timeout = window.setTimeout(() => setRenderFailed(true), 15000);
    return () => window.clearTimeout(timeout);
  }, [payload, runtime, rendered]);

  if (!pageId) return <Empty className="m-auto" description={t("catalog.dynamicDraft")} />;
  if (payload === null || runtimeFailed || renderFailed)
    return <Empty className="m-auto" description={t("catalog.dynamicLoadError")} />;
  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      {payload && runtime && (
        <DynamicPreviewViewport
          mobile={mobile}
          frame={frame}
          title={t("catalog.dynamicPreview")}
          onLoad={() => setFrameReady(true)}
          fillHeight
          canvasTheme={theme}
          onScale={setScale}
        />
      )}
      {!rendered && <PreviewSkeleton mobile={mobile} headerHeight={headerHeight} />}
    </div>
  );
}

function DynamicContent({
  pageId,
  session,
  onClose,
  mobile,
  headerHeight,
}: {
  pageId: number;
  session: boolean;
  onClose: () => void;
  mobile: boolean;
  headerHeight: number;
}) {
  const [runtime, setRuntime] = useState<string>();
  const [runtimeFailed, setRuntimeFailed] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    void fetch("/api/admin/dynamic-page/assets", { cache: "no-store", signal: ac.signal })
      .then(async (response) => {
        if (!response.ok) throw Error("unavailable");
        const assets = await response.json();
        if (typeof assets.runtime !== "string") throw Error("unavailable");
        if (!ac.signal.aborted) setRuntime(assets.runtime);
      })
      .catch(() => {
        if (!ac.signal.aborted) setRuntimeFailed(true);
      });
    return () => ac.abort();
  }, []);
  return (
    <DynamicStory
      key={pageId}
      pageId={pageId}
      mobile={mobile}
      session={session}
      runtime={runtime}
      runtimeFailed={runtimeFailed}
      onClose={onClose}
      headerHeight={headerHeight}
    />
  );
}

// Match the storefront's existing floating glass controls.
const previewGlass: CSSProperties = {
  background: "var(--glass-control, var(--admin-surface))",
  border: "1px solid var(--glass-hairline, var(--admin-border))",
  boxShadow: "var(--glass-highlight), var(--glass-elevation)",
  backdropFilter: "blur(22px) saturate(155%)",
  WebkitBackdropFilter: "blur(22px) saturate(155%)",
};

function PreviewDeviceControls({
  mobile,
  setMobile,
  close,
}: {
  mobile: boolean;
  setMobile: (mobile: boolean) => void;
  close: () => void;
}) {
  const t = useAdminT();
  return (
    <>
      <SegmentedControl
        as={Radio.Group}
        optionType="button"
        buttonStyle="solid"
        value={mobile ? "mobile" : "desktop"}
        onChange={(event) => setMobile(event.target.value === "mobile")}
        style={{ "--segment-item-height": "30px", "--segment-padding": "2px" } as CSSProperties}
      >
        <Tooltip title={t("catalog.dynamicDesktop")}>
          <Radio.Button
            value="desktop"
            aria-label={t("catalog.dynamicDesktop")}
            className="w-8! px-0!"
          >
            <ComputerDesktopIcon className="size-4 shrink-0" aria-hidden="true" />
          </Radio.Button>
        </Tooltip>
        <Tooltip title={t("catalog.dynamicMobile")}>
          <Radio.Button
            value="mobile"
            aria-label={t("catalog.dynamicMobile")}
            className="w-8! px-0!"
          >
            <DevicePhoneMobileIcon className="size-4 shrink-0" aria-hidden="true" />
          </Radio.Button>
        </Tooltip>
      </SegmentedControl>
      <Tooltip title={t("catalog.detailPreviewClose")}>
        <Button
          htmlType="button"
          type="text"
          className="h-[30px]! w-8! shrink-0 rounded-full! p-0! transition-colors! duration-150! text-[var(--glass-muted)]! hover:bg-[var(--segment-track)]! hover:text-[var(--glass-ink)]!"
          icon={<XMarkIcon className="size-5 shrink-0" aria-hidden="true" />}
          aria-label={t("catalog.detailPreviewClose")}
          onClick={close}
        />
      </Tooltip>
    </>
  );
}

function PreviewContent({
  dynamic,
  tabs,
  dynamicTabs,
  session,
  productName,
  locale,
  mobile,
  setMobile,
  close,
}: {
  dynamic: boolean;
  tabs: ProductDetailItem[];
  dynamicTabs: DynamicProductTab[];
  session: boolean;
  productName: string;
  locale: Locale;
  mobile: boolean;
  setMobile: (mobile: boolean) => void;
  close: () => void;
}) {
  const t = useAdminT();
  const [current, setCurrent] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(79);
  const header = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = header.current;
    if (!element) return;
    const measure = () =>
      setHeaderHeight(Math.ceil(element.offsetTop + element.getBoundingClientRect().height));
    measure();
    const observer =
      typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [mobile]);
  const labels = dynamic
    ? dynamicTabs.map(
        (tab) =>
          localizedContent(tab.label, tab.translations, "label", locale).trim() ||
          t("catalog.dynamicTabDefault"),
      )
    : tabs.map(
        (tab) =>
          localizedContent(tab.name, tab.translations, "name", locale).trim() ||
          t("catalog.defaultDetailGroup"),
      );
  return (
    <div
      className="storefront relative flex h-full min-h-0 min-w-0 w-full flex-col overflow-hidden"
      style={
        {
          // The entire modal canvas, not the floating nav, uses the same
          // material background as the homepage. Authored content remains
          // inside its own unchanged image area or sandboxed viewport.
          background: "var(--glass-canvas-gradient), var(--glass-canvas, var(--admin-workspace))",
          minHeight: 0,
          "--width-primary": "min(100%, 1226px)",
        } as CSSProperties
      }
      dir={localeDirection(locale)}
      data-presentation-preview=""
    >
      <h1 className="sr-only">{t("catalog.detailPreview")}</h1>
      {/* A single fixed glass bar overlays the actual scrolling preview.
          The iframe gets only a normal document inset, so after scrolling
          its contents pass underneath this same bar, not a separate panel. */}
      <div
        data-shop-product-header=""
        ref={header}
        className={mobile ? "top-0 max-[620px]:top-12!" : "top-0"}
        style={{ position: "absolute", insetInline: 0, zIndex: 35, pointerEvents: "none" }}
      >
        <div
          className={
            "w-primary pointer-events-auto flex min-h-[65px] items-center gap-2 py-2" +
            (mobile ? " max-w-[390px]" : "")
          }
          data-presentation-preview-nav=""
          style={{
            ...previewGlass,
            borderRadius: 22,
            ...(mobile ? { width: "min(calc(100% - 24px), 366px)", paddingInline: 12 } : {}),
          }}
        >
          <h2
            className="min-w-0 flex-1 truncate font-semibold text-[var(--color-text-primary)] text-lg"
            title={productName}
          >
            {productName}
          </h2>
          <div className="flex min-w-0 max-w-[55%] shrink items-center gap-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none]">
            {labels.map((label, index) => (
              <button
                key={index}
                type="button"
                aria-current={index === current ? "page" : undefined}
                className={
                  "shop-option shrink-0 px-3 py-2 font-medium hover:bg-[var(--shop-surface-soft)] hover:text-primary cursor-pointer " +
                  (index === current
                    ? "bg-[var(--shop-surface-soft)] text-primary"
                    : "text-[var(--color-text-secondary)]")
                }
                onClick={() => setCurrent(index)}
              >
                {label}
              </button>
            ))}
          </div>
          {!mobile && (
            <div className="ms-2 flex shrink-0 items-center gap-1">
              <PreviewDeviceControls mobile={mobile} setMobile={setMobile} close={close} />
            </div>
          )}
        </div>
      </div>
      {mobile && (
        <div
          className="absolute right-3 top-2 z-40 flex shrink-0 items-center gap-1 rounded-full border border-[var(--glass-border)] p-1"
          style={previewGlass}
        >
          <PreviewDeviceControls mobile={mobile} setMobile={setMobile} close={close} />
        </div>
      )}
      {dynamic ? (
        dynamicTabs.length ? (
          <div className="absolute inset-0 flex min-h-0 min-w-0 flex-col overflow-hidden">
            <DynamicContent
              pageId={dynamicTabs[current]?.pageId ?? 0}
              session={session}
              onClose={close}
              mobile={mobile}
              headerHeight={headerHeight}
            />
          </div>
        ) : (
          <Empty className="m-auto" />
        )
      ) : (
        <div
          className={
            "absolute inset-y-0 left-1/2 w-full -translate-x-1/2 overflow-y-auto" +
            (mobile ? " max-w-[390px]" : "")
          }
          style={{ paddingTop: headerHeight }}
        >
          {tabs.length ? (
            <div className="w-primary">
              {(tabs[current]?.children ?? [])
                .map(safeImage)
                .filter(Boolean)
                .map((src, index) => (
                  <Image
                    key={index + ":" + src}
                    src={src}
                    alt=""
                    width={1000}
                    height={1000}
                    unoptimized
                    draggable={false}
                    className="w-full"
                  />
                ))}
            </div>
          ) : (
            <Empty className="mx-auto mt-10" />
          )}
        </div>
      )}
    </div>
  );
}
export default function PresentationPreview({
  dynamic,
  tabs,
  dynamicTabs,
  session,
  productName = "",
}: {
  dynamic: boolean;
  tabs: ProductDetailItem[];
  dynamicTabs: DynamicProductTab[];
  session: boolean;
  productName?: string;
}) {
  const t = useAdminT();
  const adminLocale = useLocale() as Locale;
  const editing = useContext(LocalizedEditingLanguageContext);
  const locale = editing?.locale ?? adminLocale;
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <AdminAntdProvider>
      <PreviewButton onClick={() => setOpen(true)} />
      <ConfigProvider
        getPopupContainer={() => document.body}
        theme={{ token: { zIndexPopupBase: 1200 } }}
      >
        <EditorDialog open={open} title={t("catalog.detailPreview")} onClose={close}>
          {open && (
            <PreviewContent
              dynamic={dynamic}
              tabs={tabs}
              dynamicTabs={dynamicTabs}
              session={session}
              productName={productName}
              locale={locale}
              mobile={mobile}
              setMobile={setMobile}
              close={close}
            />
          )}
        </EditorDialog>
      </ConfigProvider>
    </AdminAntdProvider>
  );
}
