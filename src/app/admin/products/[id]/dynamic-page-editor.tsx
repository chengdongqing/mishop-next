"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  Alert,
  App,
  Button,
  ConfigProvider,
  Dropdown,
  Input,
  Popover,
  Radio,
  Select,
  Space,
  Tabs,
  Tooltip,
} from "antd";
import {
  CodeBracketIcon,
  ArrowDownLeftIcon,
  ArrowsPointingOutIcon,
  ArrowsPointingInIcon,
  WrenchScrewdriverIcon,
  Cog6ToothIcon,
  MagnifyingGlassPlusIcon,
  CheckIcon,
  Bars3BottomLeftIcon,
  SunIcon,
  MoonIcon,
  MinusIcon,
  PlusIcon,
  ArrowPathIcon,
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  ComputerDesktopIcon,
  DevicePhoneMobileIcon,
} from "@heroicons/react/24/outline";
import { LatestBuildQueue, shouldAutoBuild } from "@/modules/admin/dynamic-page/build-queue";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { useAdminT } from "@/i18n/admin/client";
import { formatDynamicPage } from "./dynamic-page-format";
import { MIN_CODE_FONT_SIZE, MAX_CODE_FONT_SIZE } from "./dynamic-code-preferences";
import { useDynamicCodePreferences } from "./use-dynamic-code-preferences";
import CodeEditor, {
  findCssSelectorTargets,
  findMarkupReferences,
  type SelectorKind,
  referenceLocation,
  type CodeRange,
} from "@/components/ui/code-editor";
import AdminAntdProvider from "@/components/admin/antd-provider";
import SegmentedControl from "@/components/ui/segmented-control";
import { EditorHeader } from "@pod/components/EditorWorkspace/EditorHeader";
import { dynamicEditorChrome as layout } from "./dynamic-editor-chrome";
import { editorChromeClasses as chrome } from "@pod/components/EditorWorkspace/editor-chrome-classes";
import { artworkEditorTheme, darkArtworkEditorTheme } from "@pod/features/standalone/admin-theme";
import ExamplePicker from "./example-picker";
import DynamicPreviewViewport from "./dynamic-preview-viewport";

import {
  createDynamicCodeWorkspace,
  updateDynamicCodeWorkspace,
  moveDynamicCodeWorkspace,
  type DynamicCodeTab,
} from "@/modules/admin/dynamic-page/code-history";
import type { CodeEditMetadata } from "@/components/ui/code-editor/history";
import type { DynamicPageDraft, DynamicSourceFormat } from "@/modules/admin/dynamic-page/drafts";
import {
  buildDynamicPreview,
  dynamicPreviewDocument,
  type DynamicBuild,
  type DynamicCompilerAssets,
} from "@/modules/admin/dynamic-page/preview";

type Props = {
  embedded?: boolean;
  adminUserId?: number;
  initial?: DynamicPageDraft;
  references?: number;
  onClose: () => void;
  onSaved: (draft: DynamicPageDraft) => void | Promise<void>;
};
const initialSource =
  'export default function Story() {\n  return <section className="p-10 text-center">\n    <h1 className="text-4xl font-bold">Product story</h1>\n    <p>Describe your product here.</p>\n  </section>;\n}';
const initialHtml =
  '<section class="p-10 text-center">\n  <h1 class="text-4xl font-bold">Product story</h1>\n  <p>Describe your product here.</p>\n</section>';
const icon = "size-4 shrink-0";
const panel = layout.pane;
function sameContent(a: DynamicPageDraft, b: DynamicPageDraft) {
  return (
    a.format === b.format &&
    a.source === b.source &&
    a.customCss === b.customCss &&
    a.tailwind === b.tailwind
  );
}
async function readAssets(signal: AbortSignal): Promise<DynamicCompilerAssets> {
  const res = await fetch("/api/admin/dynamic-page/assets", { cache: "no-store", signal });
  if (!res.ok) throw Error("Compiler unavailable");
  const assets = await res.json();
  if (
    !assets ||
    ["watch", "speaker", "fragrance", "xiaomi", "iphone", "yu7"].some(
      (key) => typeof assets.samples?.[key] !== "string" || !assets.samples[key].trim(),
    ) ||
    ["compiler", "runtime", "theme"].some((key) => typeof assets[key] !== "string")
  )
    throw Error("Invalid compiler assets");
  return assets;
}
/** One workspace hosted by the standalone route or the shared EditorDialog. */
export default function DynamicPageEditor(props: Props) {
  const appearance = useResolvedAdminAppearance();
  const theme = appearance === "dark" ? darkArtworkEditorTheme : artworkEditorTheme;
  useEffect(() => {
    if (props.embedded) return;
    const outside = Array.from(
      document.querySelectorAll<HTMLElement>(
        "[data-admin-header],[data-admin-footer],[data-admin-navigation]",
      ),
    );
    const previous = outside.map((element) => element.inert);
    outside.forEach((element) => {
      element.inert = true;
    });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      outside.forEach((element, index) => {
        element.inert = previous[index];
      });
      document.body.style.overflow = overflow;
    };
  }, [props.embedded]);
  const content = (
    <ConfigProvider
      getPopupContainer={() => document.body}
      theme={{ ...theme, token: { ...theme.token, zIndexPopupBase: 1200 } }}
    >
      <App className="pod-native h-full">
        <Workspace {...props} />
      </App>
    </ConfigProvider>
  );
  if (props.embedded)
    return (
      <div className="h-full w-full overflow-hidden" data-dynamic-editor-embedded="">
        {content}
      </div>
    );
  return (
    <AdminAntdProvider>
      <div className="pod-native-editor-frame" data-dynamic-editor-route="">
        {content}
      </div>
    </AdminAntdProvider>
  );
}
function Workspace({ adminUserId, initial, references = 0, onSaved, onClose }: Props) {
  const t = useAdminT();
  const { modal } = App.useApp();
  const [codeWorkspace, setCodeWorkspace] = useState(() =>
    createDynamicCodeWorkspace(
      initial
        ? { ...initial, tailwind: true }
        : {
            name: "",
            format: "tsx",
            source: initialSource,
            customCss: "",
            tailwind: true,
          },
    ),
  );
  const draft = codeWorkspace.draft;
  const [startingDraft] = useState(draft);
  const [assets, setAssets] = useState<DynamicCompilerAssets>();
  const [assetError, setAssetError] = useState(false);
  const [result, setResult] = useState<
    { build: DynamicBuild; source: DynamicPageDraft; token?: string } | undefined
  >(() => (initial?.artifact ? { build: initial.artifact, source: initial } : undefined));
  const [building, setBuilding] = useState(false);
  const [buildQueue] = useState(() => new LatestBuildQueue());
  const [saving, setSaving] = useState(false);
  const [saveRequested, setSaveRequested] = useState<DynamicPageDraft>();
  const [picking, setPicking] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [formatting, setFormatting] = useState(false);
  const adminAppearance = useResolvedAdminAppearance();
  const { preferences: codePreferences, update: updateCodePreferences } =
    useDynamicCodePreferences(adminUserId);
  const autoBuild = codePreferences.autoBuild !== false;
  const codeFontSize = codePreferences.fontSize;
  const [showFontSize, setShowFontSize] = useState(false);
  const fontHintTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      if (fontHintTimer.current) clearTimeout(fontHintTimer.current);
    },
    [],
  );
  function showKeyboardFontSize() {
    setShowFontSize(true);
    if (fontHintTimer.current) clearTimeout(fontHintTimer.current);
    fontHintTimer.current = setTimeout(() => setShowFontSize(false), 1500);
  }
  const setCodeFontSize = (next: number | ((size: number) => number)) =>
    updateCodePreferences({ fontSize: typeof next === "function" ? next(codeFontSize) : next });
  const codeAppearance = codePreferences.appearance ?? adminAppearance;
  const [expanded, setExpanded] = useState(false);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [cssReveal, setCssReveal] = useState<CodeRange>();
  const [sourceReveal, setSourceReveal] = useState<CodeRange>();
  const [referenceMenu, setReferenceMenu] = useState<{
    name: string;
    items: (CodeRange & { selector?: string })[];
    target: "css" | "source";
    x: number;
    y: number;
  }>();
  const classReferences = useMemo(() => {
    const cache = new Map<string, CodeRange[]>();
    return (name: string, kind: SelectorKind = "class") => {
      const key = kind + ":" + name;
      const existing = cache.get(key);
      if (existing) return existing;
      const items = findMarkupReferences(draft.source, name, draft.format, kind);
      cache.set(key, items);
      return items;
    };
  }, [draft.source, draft.format]);
  const cssTargets = useMemo(() => {
    const cache = new Map<string, ReturnType<typeof findCssSelectorTargets>>();
    return (name: string, kind: SelectorKind = "class") => {
      const key = kind + ":" + name;
      const previous = cache.get(key);
      if (previous) return previous;
      const items = findCssSelectorTargets(draft.customCss, name, kind);
      cache.set(key, items);
      return items;
    };
  }, [draft.customCss]);
  const jumpToCss = (range: CodeRange) => {
    setReferenceMenu(undefined);
    setSourceReveal(undefined);
    setCssReveal(range);
    setCodeTab("css");
  };
  const jumpToSource = (range: CodeRange) => {
    setReferenceMenu(undefined);
    setCssReveal(undefined);
    setSourceReveal(range);
    setCodeTab("source");
  };
  const [codeTab, setCodeTab] = useState<"source" | "css">("source");
  useEffect(() => {
    if (!expanded && !previewExpanded) return;
    const exit = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setExpanded(false);
        setPreviewExpanded(false);
      }
    };
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [expanded, previewExpanded]);
  const [message, setMessage] = useState("");
  const [nameError, setNameError] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [frameReady, setFrameReady] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const ac = new AbortController();
    void readAssets(ac.signal)
      .then((value) => {
        if (!ac.signal.aborted) setAssets(value);
      })
      .catch(() => {
        if (!ac.signal.aborted) setAssetError(true);
      });
    return () => {
      alive.current = false;
      ac.abort();
      buildQueue.cancel();
    };
  }, [buildQueue]);
  const change = (
    patch: Partial<DynamicPageDraft>,
    edit?: CodeEditMetadata & { tab: DynamicCodeTab },
  ) => {
    setReferenceMenu(undefined);
    if (saving) return;
    setSaveRequested(undefined);
    if (
      patch.source !== undefined ||
      patch.customCss !== undefined ||
      patch.format !== undefined ||
      patch.tailwind !== undefined
    ) {
      buildQueue.cancel();
      setBuilding(false);
    }
    setCodeWorkspace((value) => updateDynamicCodeWorkspace(value, patch, edit));
    setMessage("");
  };
  function undoRedo(direction: "undo" | "redo") {
    if (
      saving ||
      (direction === "undo" ? codeWorkspace[codeTab].past : codeWorkspace[codeTab].future)
        .length === 0
    )
      return;
    setSaveRequested(undefined);
    setReferenceMenu(undefined);
    setSourceReveal(undefined);
    setCssReveal(undefined);
    buildQueue.cancel();
    setBuilding(false);
    setMessage("");
    setCodeWorkspace((previous) => moveDynamicCodeWorkspace(previous, codeTab, direction));
  }
  const activeHistory = codeWorkspace[codeTab];
  const currentBuild = result && sameContent(result.source, draft);
  const capturing = !!(currentBuild && result?.token);
  useEffect(() => {
    if (!result?.token) return;
    const token = result.token;
    const timeout = setTimeout(
      () =>
        setResult((previous) =>
          previous?.token === token ? { ...previous, token: undefined } : previous,
        ),
      8000,
    );
    return () => clearTimeout(timeout);
  }, [result?.token]);
  const dirty = draft.name !== startingDraft.name || !sameContent(startingDraft, draft);
  const leaving = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      if (leaving.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  function leave() {
    leaving.current = true;
    onClose();
  }

  const preview =
    result && assets
      ? dynamicPreviewDocument(assets.runtime, result.build, result.source.format, result.token)
      : undefined;
  useEffect(() => {
    if (preview && frameReady)
      frame.current?.contentWindow?.postMessage(
        { type: "mishop-dynamic-preview", document: preview },
        "*",
      );
  }, [preview, frameReady]);
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      const data = event.data;
      if (
        event.source === frame.current?.contentWindow &&
        data?.type === "mishop-dynamic-preview-escape"
      ) {
        setPreviewExpanded(false);
        return;
      }
      if (
        event.source !== frame.current?.contentWindow ||
        !data ||
        data.type !== "mishop-dynamic-rendered" ||
        typeof data.token !== "string" ||
        typeof data.html !== "string" ||
        data.html.length > 100000
      )
        return;
      setResult((previous) =>
        previous && previous.token === data.token
          ? { ...previous, token: undefined, build: { ...previous.build, html: data.html } }
          : previous,
      );
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, []);
  function close() {
    if (saving) return;
    setSaveRequested(undefined);
    if (!dirty) return leave();
    modal.confirm({
      title: t("catalog.dynamicDiscard"),
      okText: t("catalog.dynamicDiscardOk"),
      cancelText: t("catalog.dynamicKeepEditing"),
      onOk: leave,
    });
  }
  function compile(delay = 0) {
    if (!assets || saving || !draft.source.trim()) return;
    const snapshot = draft;
    buildQueue.submit(
      (signal) => buildDynamicPreview(assets, snapshot, signal),
      {
        start: () => {
          if (alive.current) {
            setBuilding(true);
            setMessage("");
          }
        },
        success: (build) => {
          if (alive.current)
            setResult({
              build,
              source: snapshot,
              token: snapshot.format === "html" ? undefined : crypto.randomUUID(),
            });
        },
        failure: (error) => {
          if (alive.current) {
            setSaveRequested(undefined);
            setMessage(t("catalog.dynamicBuildError") + " · " + String(error));
          }
        },
        finish: () => {
          if (alive.current) setBuilding(false);
        },
      },
      delay,
    );
  }
  const scheduleAutomatic = useEffectEvent(() => {
    if (
      shouldAutoBuild({
        enabled: autoBuild,
        fullscreen: expanded,
        ready: !!assets,
        saving,
        currentBuild: !!currentBuild,
        hasSource: !!draft.source.trim(),
        manualActive: buildQueue.manualActive,
      })
    )
      compile(600);
  });
  useEffect(() => {
    if (autoBuild && !expanded) scheduleAutomatic();
    return () => {
      if (buildQueue.cancelAutomatic() && alive.current) setBuilding(false);
    };
  }, [
    autoBuild,
    expanded,
    assets,
    draft.source,
    draft.customCss,
    draft.format,
    draft.tailwind,
    saving,
    buildQueue,
  ]);
  async function formatCode() {
    if (formatting || saving) return;
    setSaveRequested(undefined);
    const field = codeTab === "source" ? "source" : "customCss";
    const source = draft[field],
      language = codeTab === "source" ? draft.format : "css";
    setFormatting(true);
    setMessage("");
    try {
      const formatted = await formatDynamicPage(language, source);
      if (!alive.current) return;
      if (!formatted.ok) {
        setMessage(t("catalog.dynamicFormatError") + " · " + formatted.error);
        return;
      }
      setCodeWorkspace((previous) =>
        previous.draft[field] === source &&
        (field === "customCss" || previous.draft.format === language)
          ? updateDynamicCodeWorkspace(previous, { [field]: formatted.code })
          : previous,
      );
    } catch {
      if (alive.current) setMessage(t("catalog.dynamicFormatError"));
    } finally {
      if (alive.current) setFormatting(false);
    }
  }
  async function commitSave(snapshot: DynamicPageDraft, artifact: DynamicBuild) {
    setSaveRequested(undefined);
    setSaving(true);
    try {
      await onSaved({ ...snapshot, name: snapshot.name.trim(), artifact });
      if (alive.current) leave();
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (alive.current)
        setMessage(
          t(
            code === "conflict"
              ? "catalog.dynamicConflict"
              : code === "limit"
                ? "catalog.dynamicLimit"
                : code === "invalid"
                  ? "catalog.dynamicSaveBuildRequired"
                  : "catalog.dynamicSaveError",
          ),
        );
    } finally {
      if (alive.current) setSaving(false);
    }
  }
  function save() {
    if (!draft.name.trim()) {
      setNameError(true);
      return;
    }
    if (!draft.source.trim() || saving || building || capturing) return;
    // Never write an unbuilt source. In manual mode Save itself starts the
    // same verified build pipeline rather than requiring an extra click.
    if (currentBuild && result?.build.html.trim()) {
      void commitSave(draft, result.build);
      return;
    }
    if (!assets) {
      setMessage(t("catalog.dynamicLoadError"));
      return;
    }
    setSaveRequested(draft);
    compile();
  }
  const continueSave = useEffectEvent(() => {
    if (!saveRequested || building || capturing || saving || !currentBuild) return;
    if (saveRequested.name !== draft.name || !sameContent(saveRequested, draft)) {
      setSaveRequested(undefined);
      return;
    }
    if (!result?.build.html.trim()) {
      setSaveRequested(undefined);
      setMessage(t("catalog.dynamicSaveBuildRequired"));
      return;
    }
    void commitSave(saveRequested, result.build);
  });
  useEffect(() => {
    continueSave();
  }, [saveRequested, building, capturing, saving, result, draft]);
  return (
    <main
      data-dynamic-page-editor=""
      data-editor-shell="dynamic"
      style={expanded || previewExpanded ? { paddingBlock: 0, gap: 0 } : undefined}
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[var(--editor-workspace)] text-[var(--editor-text)]"
      // Events from a portal bubble through the enclosing product React form.
      onChange={(event) => event.stopPropagation()}
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <header
        className="shrink-0"
        style={{ display: expanded || previewExpanded ? "none" : undefined }}
      >
        <EditorHeader>
          <Space size={8}>
            <CodeBracketIcon className="size-4 text-[var(--editor-muted)]" aria-hidden="true" />
            <h1 className={chrome.heading}>{t("catalog.dynamicPageEditor")}</h1>
            {references > 0 && (
              <Tooltip title={t("catalog.dynamicSharedWarning", { n: references })}>
                <span className="rounded bg-[var(--editor-workspace)] px-2 py-1 text-xs text-[var(--editor-muted)]">
                  {t("catalog.dynamicReferences", { n: references })}
                </span>
              </Tooltip>
            )}
          </Space>
          <Space size={8}>
            <Button htmlType="button" type="text" disabled={saving} onClick={close}>
              {t("catalog.dynamicClose")}
            </Button>
            <Button
              htmlType="button"
              type="primary"
              disabled={!draft.source.trim() || building || capturing}
              loading={saving || !!saveRequested}
              onClick={save}
            >
              {t("catalog.dynamicSaveDraft")}
            </Button>
          </Space>
        </EditorHeader>
      </header>
      <div data-editor-workspace="" className={layout.workspace}>
        <section
          data-editor-pane=""
          data-dynamic-source-panel=""
          data-code-expanded={expanded}
          style={{
            display: previewExpanded ? "none" : undefined,
            ...(expanded ? { borderRadius: 0 } : {}),
          }}
          className={
            panel +
            (expanded
              ? " absolute inset-0 z-10 min-h-0 rounded-none border-0"
              : " min-h-[460px] lg:min-h-0")
          }
        >
          <div style={{ display: expanded ? "none" : undefined }} className={layout.metadata}>
            <div className="flex flex-wrap items-start gap-4">
              <label className="min-w-[160px] flex-1">
                <span className="mb-1 block text-sm font-medium">{t("catalog.dynamicName")}</span>
                <Input
                  aria-label={t("catalog.dynamicName")}
                  maxLength={80}
                  value={draft.name}
                  status={nameError ? "error" : undefined}
                  placeholder={t("catalog.dynamicName")}
                  onChange={(event) => {
                    setNameError(false);
                    change({ name: event.target.value });
                  }}
                />
                <span className="mt-1 block min-h-[16px] text-xs text-red-600" aria-live="polite">
                  {nameError ? t("catalog.dynamicNameRequired") : null}
                </span>
              </label>
              <div className="min-w-[110px]">
                <span className="mb-1 block text-sm font-medium">{t("catalog.dynamicFormat")}</span>
                <Select<DynamicSourceFormat>
                  aria-label={t("catalog.dynamicFormat")}
                  className="w-full"
                  value={draft.format}
                  options={["tsx", "jsx", "html"].map((value) => ({
                    value: value as DynamicSourceFormat,
                    label: value.toUpperCase(),
                  }))}
                  onChange={(format) =>
                    change({
                      format,
                      source:
                        draft.source === initialSource || draft.source === initialHtml
                          ? format === "html"
                            ? initialHtml
                            : initialSource
                          : draft.source,
                    })
                  }
                />
              </div>
            </div>
          </div>
          <div style={{ display: expanded ? "none" : undefined }} className={layout.sourceTools}>
            <input
              ref={file}
              type="file"
              hidden
              multiple
              accept=".tsx,.jsx,.html,.htm,.css"
              onChange={async (event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = "";
                if (!files.length) return;
                const suffix = (f: File) => f.name.toLowerCase().split(".").at(-1) ?? "";
                const sources = files.filter((f) =>
                  ["tsx", "jsx", "html", "htm"].includes(suffix(f)),
                );
                const styles = files.filter((f) => suffix(f) === "css");
                if (
                  files.length > 2 ||
                  files.some((f) => f.size > 100000) ||
                  sources.length > 1 ||
                  styles.length > 1 ||
                  sources.length + styles.length !== files.length
                ) {
                  setMessage(t("catalog.dynamicFileError"));
                  return;
                }
                try {
                  const [source, css] = await Promise.all([sources[0]?.text(), styles[0]?.text()]);
                  const patch: Partial<DynamicPageDraft> = {};
                  if (sources[0] && source !== undefined) {
                    const ext = suffix(sources[0]);
                    patch.source = source;
                    patch.format = (ext === "htm" ? "html" : ext) as DynamicSourceFormat;
                    patch.name = draft.name || sources[0].name.replace(/\.[^.]+$/, "").slice(0, 80);
                  }
                  if (css !== undefined) patch.customCss = css;
                  change(patch);
                  setCodeTab(sources.length ? "source" : "css");
                } catch {
                  setMessage(t("catalog.dynamicFileError"));
                }
              }}
            />
            {picking && assets && (
              <ExamplePicker
                assets={assets}
                onCancel={() => setPicking(false)}
                onImport={(name, source) => {
                  setPicking(false);
                  if (saving || building) return;
                  const apply = () => {
                    change({
                      name: draft.name || name,
                      format: "tsx",
                      source,
                      customCss: "",
                      tailwind: true,
                    });
                    setCodeTab("source");
                  };
                  if (
                    draft.customCss.trim() ||
                    (draft.source.trim() &&
                      draft.source !== initialSource &&
                      draft.source !== initialHtml)
                  ) {
                    modal.confirm({
                      title: t("catalog.dynamicReplaceExample"),
                      okText: t("catalog.dynamicTemplateExample"),
                      cancelText: t("common.cancel"),
                      onOk: apply,
                    });
                  } else apply();
                }}
              />
            )}
            <Dropdown
              trigger={["hover", "click"]}
              mouseEnterDelay={0.08}
              mouseLeaveDelay={0.18}
              placement="bottomLeft"
              autoFocus
              menu={{
                items: [
                  {
                    key: "local",
                    label: t("catalog.dynamicLocalImport"),
                    title: t("catalog.dynamicImportFormats"),
                  },
                  { key: "sample", label: t("catalog.dynamicTemplateExample"), disabled: !assets },
                ],
                onClick: ({ key }) => {
                  if (key === "local") {
                    file.current?.click();
                    return;
                  }
                  if (!assets || saving || building) return;
                  setPicking(true);
                },
              }}
            >
              <Button
                htmlType="button"
                aria-haspopup="menu"
                icon={<ArrowDownLeftIcon className={icon} />}
                disabled={saving || building}
              >
                {t("catalog.dynamicImport")}
              </Button>
            </Dropdown>
            <Button
              htmlType="button"
              icon={<WrenchScrewdriverIcon className={icon} />}
              disabled={!assets}
              loading={building}
              onClick={() => compile()}
            >
              {t("catalog.dynamicBuild")}
            </Button>
            <Dropdown
              trigger={["click"]}
              menu={{
                selectable: true,
                selectedKeys: autoBuild ? ["auto"] : [],
                items: [
                  {
                    key: "auto",
                    label: t("catalog.dynamicAutoBuild"),
                    icon: autoBuild ? (
                      <CheckIcon className="size-4" />
                    ) : (
                      <span className="inline-block size-4" />
                    ),
                  },
                ],
                onClick: () => updateCodePreferences({ autoBuild: !autoBuild }),
              }}
            >
              <Tooltip title={t("catalog.dynamicBuildOptions")}>
                <Button
                  htmlType="button"
                  type="text"
                  className="size-8! shrink-0 rounded-full! transition-colors! duration-150!"
                  aria-label={t("catalog.dynamicBuildOptions")}
                  icon={<Cog6ToothIcon className={icon} />}
                />
              </Tooltip>
            </Dropdown>
          </div>
          <Tabs
            className="shrink-0"
            activeKey={codeTab}
            onChange={(key) => {
              setReferenceMenu(undefined);
              setCssReveal(undefined);
              setSourceReveal(undefined);
              setCodeTab(key === "css" ? "css" : "source");
            }}
            tabBarStyle={{ paddingInline: 16, marginBottom: 0 }}
            tabBarExtraContent={
              <div className="flex items-center gap-1">
                <Tooltip
                  title={t("catalog.variantUndo") + " · ⌘Z / Ctrl+Z"}
                  trigger={["hover"]}
                  mouseLeaveDelay={0}
                  styles={{ root: { pointerEvents: "none" } }}
                >
                  <Button
                    htmlType="button"
                    type="text"
                    className="size-8! shrink-0 transition-colors! duration-150!"
                    aria-label={t("catalog.variantUndo")}
                    icon={<ArrowUturnLeftIcon className={icon} />}
                    disabled={saving || activeHistory.past.length === 0}
                    onClick={() => undoRedo("undo")}
                  />
                </Tooltip>
                <Tooltip
                  title={t("catalog.variantRedo") + " · ⌘⇧Z / Ctrl+Shift+Z"}
                  trigger={["hover"]}
                  mouseLeaveDelay={0}
                  styles={{ root: { pointerEvents: "none" } }}
                >
                  <Button
                    htmlType="button"
                    type="text"
                    className="size-8! shrink-0 transition-colors! duration-150!"
                    aria-label={t("catalog.variantRedo")}
                    icon={<ArrowUturnRightIcon className={icon} />}
                    disabled={saving || activeHistory.future.length === 0}
                    onClick={() => undoRedo("redo")}
                  />
                </Tooltip>
                <Tooltip
                  trigger={["hover"]}
                  mouseLeaveDelay={0}
                  styles={{ root: { pointerEvents: "none" } }}
                  title={t("catalog.dynamicFormatCode") + " · ⌘K / Ctrl+K"}
                >
                  <Button
                    htmlType="button"
                    type="text"
                    className="size-8! shrink-0 transition-colors! duration-150!"
                    aria-label={t("catalog.dynamicFormatCode")}
                    icon={<Bars3BottomLeftIcon className={icon} />}
                    loading={formatting}
                    disabled={saving}
                    onClick={formatCode}
                  />
                </Tooltip>
                <Tooltip
                  trigger={["hover"]}
                  mouseLeaveDelay={0}
                  styles={{ root: { pointerEvents: "none" } }}
                  title={t(
                    codeAppearance === "dark"
                      ? "catalog.dynamicCodeLight"
                      : "catalog.dynamicCodeDark",
                  )}
                >
                  <Button
                    type="text"
                    htmlType="button"
                    className="size-8! shrink-0 transition-colors! duration-150!"
                    aria-label={t(
                      codeAppearance === "dark"
                        ? "catalog.dynamicCodeLight"
                        : "catalog.dynamicCodeDark",
                    )}
                    icon={
                      codeAppearance === "dark" ? (
                        <SunIcon className={icon} />
                      ) : (
                        <MoonIcon className={icon} />
                      )
                    }
                    onClick={() =>
                      updateCodePreferences({
                        appearance: codeAppearance === "dark" ? "light" : "dark",
                      })
                    }
                  />
                </Tooltip>
                <Popover
                  trigger="click"
                  placement="bottomRight"
                  content={
                    <div className="flex items-center gap-2">
                      <Button
                        htmlType="button"
                        type="text"
                        size="small"
                        aria-label={t("catalog.dynamicFontSmaller")}
                        disabled={codeFontSize <= MIN_CODE_FONT_SIZE}
                        icon={<MinusIcon className={icon} />}
                        onClick={() =>
                          setCodeFontSize((size) => Math.max(MIN_CODE_FONT_SIZE, size - 1))
                        }
                      />
                      <span
                        className="min-w-12 text-center tabular-nums text-sm"
                        aria-live="polite"
                      >
                        {codeFontSize} px
                      </span>
                      <Button
                        htmlType="button"
                        type="text"
                        size="small"
                        aria-label={t("catalog.dynamicFontLarger")}
                        disabled={codeFontSize >= MAX_CODE_FONT_SIZE}
                        icon={<PlusIcon className={icon} />}
                        onClick={() =>
                          setCodeFontSize((size) => Math.min(MAX_CODE_FONT_SIZE, size + 1))
                        }
                      />
                      <Tooltip title={t("catalog.dynamicFontReset")}>
                        <Button
                          type="text"
                          htmlType="button"
                          size="small"
                          aria-label={t("catalog.dynamicFontReset")}
                          icon={<ArrowPathIcon className={icon} />}
                          disabled={codeFontSize === 14}
                          onClick={() => setCodeFontSize(14)}
                        />
                      </Tooltip>
                    </div>
                  }
                >
                  <Tooltip title={t("catalog.dynamicFontSize") + " · ⌘+/− / Ctrl+/−"}>
                    <Button
                      type="text"
                      htmlType="button"
                      className="h-8! w-10! shrink-0 rounded-full! px-0! text-xs tabular-nums transition-colors! duration-150!"
                      aria-label={t("catalog.dynamicFontSize")}
                    >
                      {showFontSize ? (
                        <span data-code-font-hint="" aria-live="polite">
                          {codeFontSize}px
                        </span>
                      ) : (
                        <MagnifyingGlassPlusIcon className={icon} />
                      )}
                    </Button>
                  </Tooltip>
                </Popover>
                <Tooltip
                  trigger={["hover"]}
                  mouseLeaveDelay={0}
                  styles={{ root: { pointerEvents: "none" } }}
                  title={t(expanded ? "catalog.dynamicCollapseCode" : "catalog.dynamicExpandCode")}
                >
                  <Button
                    type="text"
                    htmlType="button"
                    className="size-8! shrink-0 transition-colors! duration-150!"
                    aria-label={t(
                      expanded ? "catalog.dynamicCollapseCode" : "catalog.dynamicExpandCode",
                    )}
                    icon={
                      expanded ? (
                        <ArrowsPointingInIcon className={icon} />
                      ) : (
                        <ArrowsPointingOutIcon className={icon} />
                      )
                    }
                    onClick={() => setExpanded(!expanded)}
                  />
                </Tooltip>
              </div>
            }
            items={[
              {
                key: "source",
                label: draft.format.toUpperCase(),
              },
              { key: "css", label: "CSS" },
            ]}
          />
          {expanded && message && (
            <Alert type="error" title={message} className="mx-3 my-2 shrink-0" />
          )}
          <CodeEditor
            key={codeTab}
            instructions={t("catalog.dynamicTabHelp")}
            scrollLabels={{
              vertical: t("catalog.dynamicCodeScrollVertical"),
              horizontal: t("catalog.dynamicCodeScrollHorizontal"),
            }}
            searchLabels={{
              placeholder: t("catalog.dynamicCodeFind"),
              previous: t("catalog.dynamicCodePrevious"),
              next: t("catalog.dynamicCodeNext"),
              close: t("catalog.dynamicCodeCloseFind"),
              replacement: t("catalog.dynamicCodeReplacement"),
              replace: t("catalog.dynamicCodeReplace"),
              replaceAll: t("catalog.dynamicCodeReplaceAll"),
            }}
            appearance={codeAppearance}
            fontSize={codeFontSize}
            onFontSizeChange={(delta) => {
              setCodeFontSize((size) =>
                Math.max(MIN_CODE_FONT_SIZE, Math.min(MAX_CODE_FONT_SIZE, size + delta)),
              );
              showKeyboardFontSize();
            }}
            canClassJump={
              codeTab === "source"
                ? (name, kind) => cssTargets(name, kind).length > 0
                : (name, kind) => classReferences(name, kind).length > 0
            }
            label={t(codeTab === "source" ? "catalog.dynamicSource" : "catalog.dynamicCss")}
            language={codeTab === "source" ? draft.format : "css"}
            value={codeTab === "source" ? draft.source : draft.customCss}
            onFormat={() => void formatCode()}
            onUndo={() => undoRedo("undo")}
            onRedo={() => undoRedo("redo")}
            historySelection={
              codeWorkspace.selection?.tab === codeTab ? codeWorkspace.selection.range : undefined
            }
            reveal={codeTab === "css" ? cssReveal : sourceReveal}
            onClassClick={(name, point, kind) => {
              if (codeTab === "source") {
                const items = cssTargets(name, kind);
                if (items.length === 0) return false;
                if (items.length === 1) jumpToCss(items[0]);
                else
                  setReferenceMenu({
                    name: kind === "id" ? "#" + name : name,
                    items,
                    target: "css",
                    x: point?.x ?? window.innerWidth / 2,
                    y: point?.y ?? window.innerHeight / 2,
                  });
                return true;
              }
              const items = classReferences(name, kind);
              if (items.length === 0) return false;
              if (items.length === 1) jumpToSource(items[0]);
              else
                setReferenceMenu({
                  name: kind === "id" ? "#" + name : name,
                  items,
                  target: "source",
                  x: point?.x ?? window.innerWidth / 2,
                  y: point?.y ?? window.innerHeight / 2,
                });
              return true;
            }}
            onChange={(value, metadata) =>
              change(
                codeTab === "source" ? { source: value } : { customCss: value },
                metadata ? { ...metadata, tab: codeTab } : undefined,
              )
            }
          />
          {referenceMenu && (
            <Popover
              open
              trigger="click"
              placement="bottomLeft"
              onOpenChange={(open) => {
                if (!open) setReferenceMenu(undefined);
              }}
              title={t(
                referenceMenu.target === "css"
                  ? "catalog.dynamicClassDefinitions"
                  : "catalog.dynamicClassReferences",
                { name: referenceMenu.name },
              )}
              content={
                <div
                  className="grid max-h-64 min-w-64 max-w-[420px] gap-1 overflow-auto"
                  data-dynamic-reference-menu=""
                >
                  {referenceMenu.items.map((range) => {
                    const location = referenceLocation(
                      referenceMenu.target === "css" ? draft.customCss : draft.source,
                      range,
                    );
                    return (
                      <Button
                        key={range.from}
                        type="text"
                        htmlType="button"
                        className="flex! h-auto! min-w-0 justify-start! gap-2! px-2! py-1.5!"
                        onClick={() =>
                          referenceMenu.target === "css" ? jumpToCss(range) : jumpToSource(range)
                        }
                      >
                        <span className="shrink-0 font-mono text-xs text-[var(--admin-muted)]">
                          {location.line}:{location.column}
                        </span>
                        <span className="min-w-0 truncate font-mono text-xs">
                          {range.selector ?? location.snippet}
                        </span>
                      </Button>
                    );
                  })}
                </div>
              }
            >
              <span
                aria-hidden="true"
                className="pointer-events-none fixed"
                style={{ left: referenceMenu.x, top: referenceMenu.y, width: 1, height: 1 }}
              />
            </Popover>
          )}
          <div
            data-dynamic-source-footer=""
            style={{ display: expanded ? "none" : undefined }}
            className={layout.footer}
          >
            {(codeTab === "source" ? draft.source : draft.customCss).length.toLocaleString()} chars
          </div>
        </section>
        <section
          data-editor-pane=""
          data-dynamic-preview-panel=""
          data-preview-expanded={previewExpanded}
          style={{
            display: expanded ? "none" : undefined,
            ...(previewExpanded ? { borderRadius: 0 } : {}),
          }}
          className={
            panel +
            (previewExpanded ? " absolute inset-0 z-10 min-h-0" : " min-h-[460px] lg:min-h-0")
          }
        >
          <div className={layout.previewTools}>
            <h2 className="font-medium">{t("catalog.dynamicPreview")}</h2>
            <div data-dynamic-preview-controls="" className="flex shrink-0 items-center gap-2">
              <SegmentedControl
                as={Radio.Group}
                optionType="button"
                buttonStyle="solid"
                value={mobile ? "mobile" : "desktop"}
                onChange={(event) => setMobile(event.target.value === "mobile")}
                style={
                  { "--segment-item-height": "30px", "--segment-padding": "2px" } as CSSProperties
                }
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
              <Tooltip
                title={t(
                  previewExpanded ? "catalog.dynamicCollapseCode" : "catalog.dynamicExpandPreview",
                )}
              >
                <Button
                  htmlType="button"
                  type="text"
                  className={
                    "h-[30px]! w-8! shrink-0 rounded-full! p-0! transition-colors! duration-150! " +
                    (previewExpanded
                      ? "bg-[var(--segment-selected)]! text-[var(--action-text)]!"
                      : "text-[var(--glass-muted)]! hover:bg-[var(--segment-track)]! hover:text-[var(--glass-ink)]!")
                  }
                  aria-label={t(
                    previewExpanded
                      ? "catalog.dynamicCollapseCode"
                      : "catalog.dynamicExpandPreview",
                  )}
                  aria-pressed={previewExpanded}
                  icon={
                    previewExpanded ? (
                      <ArrowsPointingInIcon className="size-4 shrink-0" />
                    ) : (
                      <ArrowsPointingOutIcon className="size-4 shrink-0" />
                    )
                  }
                  onClick={() => setPreviewExpanded((value) => !value)}
                />
              </Tooltip>
            </div>
          </div>
          {(message || assetError) && (
            <Alert
              showIcon
              type="error"
              className="m-3 shrink-0"
              title={assetError ? t("catalog.dynamicLoadError") : message}
            />
          )}
          {result && !currentBuild && !autoBuild && (
            <Alert
              type="warning"
              showIcon
              className="m-3 shrink-0"
              title={t("catalog.dynamicStale")}
            />
          )}
          <div
            className={
              "flex min-h-0 flex-1 items-stretch justify-center overflow-auto bg-[var(--editor-workspace)]" +
              (mobile ? " p-3 sm:p-5" : "")
            }
          >
            {preview ? (
              <DynamicPreviewViewport
                mobile={mobile}
                title={t("catalog.dynamicPreview")}
                frame={frame}
                onLoad={() => setFrameReady(true)}
              />
            ) : (
              <div className="m-auto text-center text-sm text-[var(--admin-muted)]">
                <CodeBracketIcon className="mx-auto mb-3 size-12 opacity-40" />
                {assets
                  ? autoBuild
                    ? null
                    : t("catalog.dynamicBuildHint")
                  : assetError
                    ? t("catalog.dynamicLoadError")
                    : "…"}
              </div>
            )}
          </div>
          {currentBuild && (
            <div role="status" className={layout.footer}>
              {t("catalog.dynamicBuildSuccess")} · JS {result.build.js.length.toLocaleString()} B /
              CSS {result.build.css.length.toLocaleString()} B / HTML{" "}
              {result.build.html.length.toLocaleString()} B
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
