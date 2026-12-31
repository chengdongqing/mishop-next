"use client";
import { FormInput } from "@/components/ui/form-fields";
import { createProductUrl } from "@/lib/utils";
import RequiredMark, { LocalizedRequiredMark } from "@/components/admin/required-mark";
import LocalizedTextInput, {
  LocalizedEditingLanguageContext,
} from "@/components/admin/localized-text-input";
import type { Locale } from "@/types/common";
import {
  getLocalizedFieldTranslations,
  localizedContent,
  setLocalizedFieldTranslations,
  type LocalizedTextTranslations,
} from "@/i18n/localized-content";
import type {
  ProductAttributeTranslations,
  ProductTranslations,
  VariantMedia,
} from "@/types/product";
import {
  activeVariantMedia,
  initializeVariantMedia,
  syncVariantMedia,
} from "@/modules/products/variant-media";
import { localizedAttributeName, localizedAttributeValue } from "@/modules/products/localization";
import VariantMediaEditor from "./variant-media-editor";
import { syncVariantNames } from "@/modules/products/variant-name";
import {
  attributeFieldTranslations,
  setAttributeFieldTranslations,
  pruneAttributeTranslations,
  renameAttributeAxis,
} from "@/modules/products/localization";
import AdminCategoryCascader from "@/components/admin/admin-category-cascader";
import { useAdminT } from "@/i18n/admin/client";
import { catalogError } from "@/i18n/admin/catalog-errors";
import {
  Activity,
  memo,
  useCallback,
  useMemo,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import MediaUpload from "@/components/admin/media-upload";
import PresentationEditor from "./presentation-editor";
import ProductThumbnail from "../thumbnail";
import PreviewButton from "./preview-button";
import AddGroupButton from "./add-group-button";
import { Button, Radio, Tooltip } from "antd";
import SegmentedControl from "@/components/ui/segmented-control";
import { flushSync } from "react-dom";
import {
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  MinusIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import AdminAntdProvider from "@/components/admin/antd-provider";
import Checkbox from "@/components/ui/checkbox";
import type { getEditor } from "@/modules/admin/editor";
import { validateCatalog } from "@/modules/products/maintenance";
import { importCatalogDraft, updateCatalog } from "../../actions";
import PublicationButton from "../../publication-button";
import styles from "./editor.module.css";

import ItemReport from "./item-report";
const MemoVariantMediaEditor = memo(VariantMediaEditor, (a, b) => {
  if (
    a.axes !== b.axes ||
    a.config !== b.config ||
    a.locale !== b.locale ||
    a.disabled !== b.disabled ||
    a.onAxisChange !== b.onAxisChange ||
    a.onGroupChange !== b.onGroupChange
  )
    return false;
  if (a.translations === b.translations) return true;
  // The shared section only displays axis names and the current grouping
  // axis's value labels. Unrelated translated capacity values are irrelevant.
  return (
    a.axes.every(
      (axis) =>
        localizedAttributeName(axis, a.translations, a.locale) ===
        localizedAttributeName(axis, b.translations, b.locale),
    ) &&
    (!a.config ||
      a.config.groups.every(
        (group) =>
          localizedAttributeValue(a.config!.axis, group.value, a.translations, a.locale) ===
          localizedAttributeValue(a.config!.axis, group.value, b.translations, b.locale),
      ))
  );
});
const MemoPresentationEditor = memo(PresentationEditor);
type AxisFieldProps = {
  index: number;
  label: string;
  placeholder: string;
  value: string;
  required: boolean;
  readOnly: boolean;
  disabled: boolean;
  translations: LocalizedTextTranslations;
  onChange: (index: number, value: string, localized: LocalizedTextTranslations) => void;
};
const AxisField = memo(
  function AxisField({
    index,
    label,
    placeholder,
    value,
    required,
    readOnly,
    disabled,
    translations,
    onChange,
  }: AxisFieldProps) {
    return (
      <label>
        {label}
        {required && <LocalizedRequiredMark />}
        <LocalizedTextInput
          historyField
          label={label}
          placeholder={placeholder}
          maxLength={32}
          translationMaxLength={100}
          value={value}
          required={required}
          baseReadOnly={readOnly}
          disabled={disabled}
          translations={translations}
          onChange={(next, localized) => onChange(index, next, localized)}
        />
      </label>
    );
  },
  (a, b) =>
    a.index === b.index &&
    a.label === b.label &&
    a.placeholder === b.placeholder &&
    a.value === b.value &&
    a.required === b.required &&
    a.readOnly === b.readOnly &&
    a.disabled === b.disabled &&
    a.onChange === b.onChange &&
    JSON.stringify(a.translations) === JSON.stringify(b.translations),
);

type ServerExisting = Awaited<ReturnType<typeof getEditor>>;
type SnapshotVariant = Omit<
  ServerExisting["snapshot"]["variants"][number],
  "translations" | "mediaOverride"
> & {
  mediaOverride?: boolean;
} & Partial<Pick<ServerExisting["snapshot"]["variants"][number], "translations">>;
type Snapshot = Omit<
  ServerExisting["snapshot"],
  "dynamicTabs" | "translations" | "attributeTranslations" | "variants" | "variantMedia"
> &
  Partial<
    Pick<ServerExisting["snapshot"], "dynamicTabs" | "translations" | "attributeTranslations">
  > & { variants: SnapshotVariant[]; variantMedia?: VariantMedia | null };
type Existing = Omit<ServerExisting, "snapshot" | "adminUserId"> & {
  snapshot: Snapshot;
  adminUserId?: number;
};
export type ImportModel = Pick<Existing, "categories" | "labels"> & {
  source: string;
  canEdit: true;
  canPublish: false;
  snapshot: Omit<Snapshot, "id" | "variants"> & {
    id?: never;
    variants: (Omit<Snapshot["variants"][number], "id" | "attributeRevision"> & { id?: never })[];
  };
  onCreated: (id: number) => void;
};
type Model = Existing | ImportModel;
import VariantRow, { type Row } from "./variant-row";
import VariantPreview from "./variant-preview";
import toast from "@/components/ui/toast";
function initialRows(model: Model): Row[] {
  return model.snapshot.variants.map((v, index) => ({
    key: v.id === undefined ? "import-" + index : String(v.id),
    pictureUrl: v.pictureUrl,
    gallery: v.gallery ?? [],
    mediaOverride: v.mediaOverride ?? false,
    id: v.id,
    name: v.name,
    translations: v.translations ?? undefined,
    values: v.attributes.map((a) => a.value),
    price: v.price,
    originalPrice: v.originalPrice ?? "",
    costPrice: v.costPrice ?? "",
    stocks: String(v.stocks),
    limits: v.limits?.toString() ?? "",
  }));
}
export default function Editor({
  model,
  audit,
  onPreserveDraft,
  onReleaseDraft,
}: {
  model: Model;
  audit?: ReactNode;
  onPreserveDraft?: () => void;
  onReleaseDraft?: () => void;
}) {
  const t = useAdminT();
  const [contentLocale, setContentLocale] = useState<Locale>("zh-CN");
  const { snapshot: item, canEdit, canPublish, categories, labels } = model;
  const importing = "source" in model;
  const editable = canEdit;
  const [panel, setPanel] = useState<"presentation" | "variants" | "stats">("presentation");
  const [visited, setVisited] = useState(false);
  // Hidden controls still take part in native constraint validation. Reveal the
  // first invalid panel synchronously before the browser tries to focus it.
  function revealInvalid(event: FormEvent<HTMLFormElement>) {
    const first = event.currentTarget.querySelector(
      "input:invalid,textarea:invalid,select:invalid",
    );
    if (importing || first !== event.target) return;
    const target = first.closest<HTMLElement>("[data-editor-panel]")?.dataset.editorPanel;
    if ((target === "presentation" || target === "variants") && target !== panel)
      flushSync(() => setPanel(target));
  }
  const structureEditable = editable;
  const editorForm = useRef<HTMLFormElement>(null);
  const saveBar = useRef<HTMLDivElement>(null);
  const saveSpace = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const bar = saveBar.current,
      space = saveSpace.current;
    if (!bar || !space) return;
    const resize = () => {
      space.style.blockSize = `${bar.offsetHeight + 12}px`;
    };
    resize();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(resize);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [editable]);
  const [saving, start] = useTransition();
  const [publicationPending, setPublicationPending] = useState(false);
  const pending = saving || publicationPending;
  // Retain the exact optimistic version the draft is based on. A successful
  // independent publication event returns its own new version explicitly.
  const [expectedVersion, setExpectedVersion] = useState(importing ? "" : model.version);
  const [published, setPublished] = useState(item.enabled);
  const [dirty, setDirty] = useState(importing);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [category, setCategory] = useState(item.categoryId);
  const [name, setName] = useState(item.name);
  const [description, setDescription] = useState(item.description ?? "");
  const [translations, setTranslations] = useState<ProductTranslations>(item.translations ?? {});
  type VariantDraft = {
    axes: string[];
    rows: Row[];
    attributeTranslations: ProductAttributeTranslations;
    variantMedia: VariantMedia | null;
    mediaAxisIndex: number | null;
  };
  const [variantHistory, setVariantHistory] = useState<{
    past: VariantDraft[];
    present: VariantDraft;
    future: VariantDraft[];
  }>(() => ({
    past: [],
    present: {
      axes: item.variants[0]?.attributes.map((a) => a.name) ?? [""],
      rows: initialRows(model),
      attributeTranslations: item.attributeTranslations ?? {},
      variantMedia: item.variantMedia ?? null,
      mediaAxisIndex: item.variantMedia
        ? (item.variants[0]?.attributes.findIndex(
            (attribute) => attribute.name === item.variantMedia?.axis,
          ) ?? -1)
        : null,
    },
    future: [],
  }));
  const { axes, rows, attributeTranslations } = variantHistory.present;
  const variantMedia = useMemo(
    () => activeVariantMedia(variantHistory.present.variantMedia, axes, rows),
    [variantHistory.present.variantMedia, axes, rows],
  );
  const languageScope = useMemo(
    () => ({ locale: contentLocale, setLocale: setContentLocale }),
    [contentLocale],
  );
  const [photo, setPhoto] = useState(item.pictureUrl ?? "");
  const [presentation, setPresentation] = useState({
    mode: item.detailMode,
    template: item.detailTemplate ?? "",
    tabs: item.staticDetails ?? [],
    dynamicTabs: item.dynamicTabs ?? [],
  });
  const options = useMemo(
    () => labels.filter((label) => label.categoryId === category),
    [labels, category],
  );
  const changed = useCallback(() => {
    setDirty(true);
    setError("");
    setSaved(false);
  }, []);
  // Specification edits are one local document, so an attribute change and its
  // matching SKU values are restored atomically. Saved changes are never undone.
  const editVariants = useCallback(
    (edit: (draft: VariantDraft) => VariantDraft) => {
      if (!editable || pending) return;
      changed();
      setVariantHistory((history) => {
        const previous = history.present;
        let next = edit(previous);
        const structureChanged =
          next.axes !== previous.axes ||
          next.rows.length !== previous.rows.length ||
          next.rows.some(
            (row, i) => row.key !== previous.rows[i].key || row.values !== previous.rows[i].values,
          );
        if (structureChanged || next.attributeTranslations !== previous.attributeTranslations)
          next = { ...next, rows: syncVariantNames(previous, next) };
        if (next.variantMedia && structureChanged) {
          const currentAxis =
            next.mediaAxisIndex === null ? "" : next.axes[next.mediaAxisIndex]?.trim();
          const config = syncVariantMedia(
            currentAxis && currentAxis !== next.variantMedia.axis
              ? { ...next.variantMedia, axis: currentAxis }
              : next.variantMedia,
            next.axes,
            next.rows,
            {
              axes: history.present.axes,
              rows: history.present.rows,
              config: history.present.variantMedia,
            },
          );
          next = { ...next, variantMedia: config };
        }
        const equal = (a: unknown, b: unknown) =>
          a === b || JSON.stringify(a) === JSON.stringify(b);
        const unchanged =
          next.mediaAxisIndex === previous.mediaAxisIndex &&
          equal(next.axes, previous.axes) &&
          equal(next.attributeTranslations, previous.attributeTranslations) &&
          equal(next.variantMedia, previous.variantMedia) &&
          (next.rows === previous.rows ||
            (next.rows.length === previous.rows.length &&
              next.rows.every((row, i) => equal(row, previous.rows[i]))));
        if (unchanged) return history;
        return {
          past: [...history.past, history.present].slice(-100),
          present: next,
          future: [],
        };
      });
    },
    [editable, pending, changed],
  );
  function restoreVariant(direction: "undo" | "redo") {
    if (!editable || pending || !variantHistory[direction === "undo" ? "past" : "future"].length)
      return;
    changed();
    setVariantHistory((history) => {
      if (direction === "undo") {
        const previous = history.past.at(-1);
        return previous
          ? {
              past: history.past.slice(0, -1),
              present: previous,
              future: [history.present, ...history.future],
            }
          : history;
      }
      const next = history.future[0];
      return next
        ? {
            past: [...history.past, history.present].slice(-100),
            present: next,
            future: history.future.slice(1),
          }
        : history;
    });
  }
  const handleVariantShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      !(event.ctrlKey || event.metaKey)
    )
      return;
    const key = event.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    const root = editorForm.current;
    const target = event.target;
    const focus = document.activeElement;
    if (!root || !root.isConnected) return;
    // The SKU document and its tracked input fields share one history. Keep
    // native text undo for transient inputs and for other editor panels.
    let trackedField = false;
    for (const element of [target, focus]) {
      if (!(element instanceof HTMLElement) || element === document.body) continue;
      if (!root.contains(element)) return;
      const input = element.closest(
        "input,textarea,select,[contenteditable]:not([contenteditable='false'])",
      );
      if (input) {
        if (
          !input.matches("[data-variant-history-field]") ||
          !input.closest('[data-editor-panel="variants"]')
        )
          return;
        trackedField = true;
      }
    }
    const redo = key === "y" || event.shiftKey;
    const available = redo ? variantHistory.future.length : variantHistory.past.length;
    // Prevent the browser from replaying an older native input history after the
    // specification's own history has run out.
    if (!available) {
      if (trackedField) event.preventDefault();
      return;
    }
    event.preventDefault();
    restoreVariant(redo ? "redo" : "undo");
  });
  useEffect(() => {
    if (!editable || pending || (!importing && panel !== "variants")) return;
    const handle = (event: KeyboardEvent) => handleVariantShortcut(event);
    document.addEventListener("keydown", handle);
    return () => document.removeEventListener("keydown", handle);
  }, [editable, pending, importing, panel]);
  function clearVariantHistory() {
    setVariantHistory((history) => ({
      past: [],
      present: {
        ...history.present,
        variantMedia: activeVariantMedia(
          history.present.variantMedia,
          history.present.axes,
          history.present.rows,
        ),
      },
      future: [],
    }));
  }
  function add() {
    if (!structureEditable) return;
    const key = crypto.randomUUID();
    editVariants((draft) => ({
      ...draft,
      rows: [
        ...draft.rows,
        {
          key,
          pictureUrl: "",
          gallery: [],
          name: "",
          values: draft.axes.map(() => ""),
          price: "",
          originalPrice: "",
          costPrice: "",
          stocks: importing ? "0" : "",
          limits: "",
        },
      ],
    }));
  }
  const update = useCallback(
    (key: string, patch: Partial<Row>) => {
      editVariants((draft) => ({
        ...draft,
        rows: draft.rows.map((row) => (row.key === key ? { ...row, ...patch } : row)),
      }));
    },
    [editVariants],
  );
  const remove = useCallback(
    (key: string) =>
      editVariants((draft) =>
        published && draft.rows.length <= 1
          ? draft
          : {
              ...draft,
              rows: draft.rows.filter((row) => row.key !== key),
            },
      ),
    [editVariants, published],
  );
  const updateAttribute = useCallback(
    (
      key: string,
      axis: number,
      value: string,
      localized: LocalizedTextTranslations,
      next: string,
    ) =>
      editVariants((draft) => {
        const canonical = (structureEditable ? next : value).trim();
        const previous = attributeFieldTranslations(
          draft.attributeTranslations,
          draft.axes[axis].trim(),
          canonical,
        );
        const sameTranslation = JSON.stringify(previous) === JSON.stringify(localized);
        return {
          ...draft,
          rows: draft.rows.map((row) =>
            row.key === key && structureEditable && row.values[axis] !== next
              ? { ...row, values: row.values.with(axis, next) }
              : row,
          ),
          attributeTranslations: sameTranslation
            ? draft.attributeTranslations
            : setAttributeFieldTranslations(
                draft.attributeTranslations,
                draft.axes[axis].trim(),
                localized,
                canonical,
              ),
        };
      }),
    [editVariants, structureEditable],
  );
  const changeAxisName = useCallback(
    (index: number, value: string, localized: LocalizedTextTranslations) =>
      editVariants((draft) => {
        const original = draft.axes[index];
        const next = structureEditable ? value : original;
        return {
          ...draft,
          axes: original === next ? draft.axes : draft.axes.with(index, next),
          attributeTranslations: setAttributeFieldTranslations(
            renameAttributeAxis(draft.attributeTranslations, original.trim(), next.trim()),
            next.trim(),
            localized,
          ),
        };
      }),
    [editVariants, structureEditable],
  );
  const changeMediaAxis = useCallback(
    (axis: string | null) =>
      editVariants((draft) => {
        if (!axis) return { ...draft, variantMedia: null, mediaAxisIndex: null };
        if (axis === draft.variantMedia?.axis) return draft;
        const next = initializeVariantMedia(axis, draft.axes, draft.rows, draft.variantMedia);
        return {
          ...draft,
          variantMedia: next.config,
          mediaAxisIndex: draft.axes.findIndex((name) => name.trim() === axis),
          rows: next.rows,
        };
      }),
    [editVariants],
  );
  const changeMediaGroup = useCallback(
    (value: string, patch: Partial<Pick<Row, "pictureUrl" | "gallery">>) =>
      editVariants((draft) =>
        !draft.variantMedia
          ? draft
          : {
              ...draft,
              variantMedia: {
                ...draft.variantMedia,
                groups: draft.variantMedia.groups.map((group) =>
                  group.value === value ? { ...group, ...patch } : group,
                ),
              },
            },
      ),
    [editVariants],
  );
  const changePresentation = useCallback(
    (next: Parameters<Parameters<typeof PresentationEditor>[0]["onChange"]>[0]) => {
      setPresentation({ ...next, dynamicTabs: next.dynamicTabs ?? [] });
      changed();
    },
    [changed],
  );
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (event.currentTarget.querySelector("[data-media-uploading=true]")) {
      setError(t("catalog.waitUpload"));
      return;
    }
    if (pending || !editable || !dirty) return;
    const form = new FormData(event.currentTarget);
    const input = {
      name,
      description: description || null,
      translations,
      attributeTranslations: pruneAttributeTranslations(
        attributeTranslations,
        rows.flatMap((row) =>
          axes.map((name, i) => ({ name: name.trim(), value: row.values[i].trim() })),
        ),
      ),
      slug: form.get("slug") || null,
      pictureUrl: photo,
      variantMedia,
      detailMode: presentation.mode,
      detailTemplate: presentation.template || null,
      ...(presentation.mode === "dynamic" && presentation.dynamicTabs.length
        ? { dynamicTabs: presentation.dynamicTabs }
        : {}),
      // Omission keeps the persisted static backup intact. An incomplete
      // hidden draft must neither block a template save nor overwrite it.
      ...(importing || presentation.mode === "static"
        ? { staticDetails: presentation.tabs.length ? presentation.tabs : null }
        : {}),
      categoryId: category,
      variants: rows.map((row) => ({
        id: row.id,
        pictureUrl: row.pictureUrl,
        gallery: row.gallery,
        mediaOverride: row.mediaOverride ?? false,
        name: row.name,
        translations: row.translations,
        price: row.price,
        originalPrice: row.originalPrice || null,
        costPrice: row.costPrice || null,
        stocks: row.stocks === "" ? null : Number(row.stocks),
        limits: row.limits ? Number(row.limits) : null,
        attributes: axes.map((name, i) => ({ name, value: row.values[i] })),
      })),
    };
    const parsed = validateCatalog(input);
    if (!parsed.ok) {
      setError(catalogError(t, parsed.error));
      return;
    }
    start(async () => {
      try {
        const labelIds = form.getAll("label").map(Number);
        if (importing) {
          const saved = await importCatalogDraft({
            ...parsed.data,
            source: model.source,
            variants: parsed.data.variants.map((v) => ({ ...v, initialStock: v.stocks })),
            labelIds,
          });
          if (!saved.ok) {
            setError(catalogError(t, saved.error));
            return;
          }
          setDirty(false);
          clearVariantHistory();
          model.onCreated(saved.data);
          return;
        }
        const result = await updateCatalog(
          model.snapshot.id,
          expectedVersion,
          parsed.data,
          labelIds,
        );
        if (!result.ok) {
          setError(catalogError(t, result.error));
          return;
        }
        setDirty(false);
        clearVariantHistory();
        setExpectedVersion(result.data);
        onReleaseDraft?.();
        toast.success(t(published ? "catalog.savedPublished" : "catalog.savedUnpublished"));
        setSaved(true);
      } catch {
        setError(t("catalog.saveUnconfirmed"));
      }
    });
  }
  // The top-level fields and canonical axis controls do not depend on per-SKU
  // price/name/image edits. Retain their element trees across history commits.
  const basicFields = useMemo(
    () => (
      <fieldset className="min-w-0" disabled={!editable || pending}>
        <section className="flex flex-col items-start gap-4 sm:flex-row sm:gap-8">
          <ProductThumbnail src={photo} transitionProductId={item.id} />
          <div className="grid w-full min-w-0 flex-1 gap-4 sm:grid-cols-2">
            <label>
              {t("catalog.productName")}
              <LocalizedRequiredMark />
              <LocalizedTextInput
                pageLanguage
                name="name"
                label={t("catalog.productName")}
                required
                maxLength={100}
                translationMaxLength={200}
                value={name}
                translations={getLocalizedFieldTranslations(translations, "name")}
                onChange={(value, localized) => {
                  setName(value);
                  setTranslations((old) => setLocalizedFieldTranslations(old, "name", localized));
                  changed();
                }}
              />
            </label>
            <label>
              {t("catalog.category")}
              <RequiredMark />
              <AdminCategoryCascader
                categories={categories}
                className="mt-1.5 w-full"
                label={t("catalog.category")}
                value={category}
                required
                disabled={!structureEditable || pending}
                placeholder={t("catalog.chooseLocalCategory")}
                onChange={(value) => {
                  setCategory(value ?? 0);
                  changed();
                }}
              />
            </label>
            <div className="flex flex-col gap-2">
              <label>
                {t("catalog.mainImageAddress")}
                {published && <RequiredMark />}
                <FormInput
                  name="pictureUrl"
                  required={published}
                  maxLength={200}
                  value={photo}
                  onChange={(e) => setPhoto(e.target.value)}
                  placeholder={t("catalog.imageUrl")}
                />
              </label>
              <MediaUpload
                scope="product"
                onUploaded={(url) => {
                  setPhoto(url);
                  changed();
                }}
              />
            </div>
            <label>
              {t("catalog.slug")}
              <FormInput
                name="slug"
                maxLength={100}
                defaultValue={item.slug ?? ""}
                readOnly={!structureEditable}
                placeholder={t("catalog.slugExamplePhone")}
              />
            </label>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              {t("catalog.tags")}
              {options.map((l) => (
                <Checkbox
                  key={l.id}
                  name="label"
                  value={String(l.id)}
                  defaultChecked={item.labelIds.includes(l.id)}
                  disabled={!editable || pending}
                >
                  {l.name}
                </Checkbox>
              ))}
              {!options.length && <span className="text-neutral-500">{t("catalog.noTags")}</span>}
              {category !== item.categoryId && (
                <span className="text-amber-800">{t("catalog.replaceTags")}</span>
              )}
            </div>
            <label className="sm:col-span-2">
              {t("catalog.productDescField")}
              <LocalizedTextInput
                multiline
                label={t("catalog.productDescField")}
                name="description"
                maxLength={4000}
                translationMaxLength={8000}
                rows={2}
                value={description}
                translations={getLocalizedFieldTranslations(translations, "description")}
                onChange={(value, localized) => {
                  setDescription(value);
                  setTranslations((old) =>
                    setLocalizedFieldTranslations(old, "description", localized),
                  );
                  changed();
                }}
              />
            </label>
          </div>
        </section>
      </fieldset>
    ),
    [
      t,
      editable,
      pending,
      photo,
      published,
      name,
      description,
      translations,
      categories,
      category,
      structureEditable,
      options,
      item.id,
      item.slug,
      item.labelIds,
      item.categoryId,
      changed,
    ],
  );
  const axisControls = useMemo(
    () =>
      axes.length > 0 && (
        <div className="mb-5 flex flex-wrap items-end gap-3">
          {axes.map((axis, i) => (
            <AxisField
              key={i}
              index={i}
              label={t("catalog.attributeN", { n: i + 1 })}
              placeholder={t("catalog.colorExample")}
              value={axis}
              required={!!rows.length}
              readOnly={!structureEditable}
              disabled={!editable || pending}
              translations={attributeFieldTranslations(attributeTranslations, axis)}
              onChange={changeAxisName}
            />
          ))}

          <AdminAntdProvider>
            {structureEditable && axes.length < 12 && (
              <Tooltip title={t("catalog.addAttribute")} mouseEnterDelay={0.1}>
                <Button
                  htmlType="button"
                  size="large"
                  style={{ borderRadius: 8 }}
                  color="default"
                  variant="text"
                  aria-label={t("catalog.addAttribute")}
                  icon={
                    <PlusIcon
                      className="size-4 pointer-events-none"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  }
                  className={
                    "cursor-pointer " + styles.variantAction + " " + styles.attributeAction
                  }
                  onClick={() =>
                    editVariants((draft) => ({
                      ...draft,
                      axes: [...draft.axes, ""],
                      rows: draft.rows.map((r) => ({ ...r, values: [...r.values, ""] })),
                    }))
                  }
                />
              </Tooltip>
            )}
            {structureEditable && axes.length > 1 && (
              <Tooltip title={t("catalog.removeLast")} mouseEnterDelay={0.1}>
                <Button
                  htmlType="button"
                  size="large"
                  style={{ borderRadius: 8 }}
                  color="default"
                  variant="text"
                  aria-label={t("catalog.removeLast")}
                  icon={
                    <MinusIcon
                      className="size-4 pointer-events-none"
                      strokeWidth={1.8}
                      aria-hidden="true"
                    />
                  }
                  className={
                    "cursor-pointer " +
                    styles.variantAction +
                    " " +
                    styles.attributeAction +
                    " " +
                    styles.attributeRemoveAction
                  }
                  onClick={() =>
                    editVariants((draft) => ({
                      ...draft,
                      axes: draft.axes.slice(0, -1),
                      variantMedia:
                        draft.mediaAxisIndex === draft.axes.length - 1 ? null : draft.variantMedia,
                      mediaAxisIndex:
                        draft.mediaAxisIndex === draft.axes.length - 1
                          ? null
                          : draft.mediaAxisIndex,
                      rows: draft.rows.map((r) => ({
                        ...r,
                        values: r.values.slice(0, -1),
                      })),
                    }))
                  }
                />
              </Tooltip>
            )}
          </AdminAntdProvider>
        </div>
      ),
    [
      t,
      axes,
      attributeTranslations,
      rows.length,
      structureEditable,
      editable,
      pending,
      editVariants,
      changeAxisName,
    ],
  );
  return (
    <LocalizedEditingLanguageContext.Provider value={languageScope}>
      <form
        ref={editorForm}
        className={styles.editor}
        onSubmit={submit}
        onInvalidCapture={revealInvalid}
        onChange={(e) => {
          if (
            !(e.target as HTMLElement).closest(
              '[data-editor-switch],[data-editor-panel="stats"],[data-localized-page-language]',
            )
          )
            changed();
        }}
      >
        <header className="mb-[24px]">
          <div className="flex min-h-[36px] flex-wrap items-center justify-between gap-x-[20px] gap-y-[12px] [&>h1]:min-w-0">
            <h1 className="text-2xl font-semibold">{t("catalog.productDetails")}</h1>
            <div
              className="ms-auto flex max-w-full flex-[0_0_auto] flex-wrap items-center gap-x-[16px] gap-y-[10px] [&>*]:shrink-0 [&_a]:whitespace-nowrap [&_button]:whitespace-nowrap"
              data-product-header-actions
            >
              {published && !importing && (
                <PreviewButton
                  href={createProductUrl({ id: model.snapshot.id, slug: item.slug }) + "/buy"}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              )}
              {canPublish && !importing && (published || !dirty) && (
                <PublicationButton
                  id={model.snapshot.id}
                  name={item.name}
                  enabled={published}
                  version={expectedVersion}
                  disabled={pending}
                  dirty={dirty}
                  onStart={() => {
                    if (dirty) onPreserveDraft?.();
                    setPublicationPending(true);
                  }}
                  onSuccess={({ version, enabled }) => {
                    setExpectedVersion(version);
                    setPublished(enabled);
                  }}
                  onFinish={() => setPublicationPending(false)}
                />
              )}
            </div>
          </div>
          <p
            className="mt-[6px] mb-0 wrap-anywhere text-[13px] leading-[1.6] text-[var(--admin-muted,#737373)]"
            data-product-header-note
          >
            {importing
              ? t("catalog.importReview")
              : published
                ? t("catalog.publishedNote")
                : t("catalog.unpublishedNote")}
            {!canEdit && t("catalog.readonly")}
          </p>
          {audit}
        </header>
        {basicFields}
        {!importing && (
          <div data-editor-switch="" className="mb-4 max-w-full overflow-x-auto">
            <SegmentedControl
              as={Radio.Group}
              aria-label={t("catalog.productDetails")}
              optionType="button"
              buttonStyle="solid"
              value={panel}
              onChange={(e) => {
                setPanel(e.target.value);
                if (e.target.value === "stats") setVisited(true);
              }}
              options={[
                { label: t("catalog.detailTab"), value: "presentation" },
                { label: t("catalog.variantTab"), value: "variants" },
                { label: t("itemStats.title"), value: "stats" },
              ]}
            />
          </div>
        )}
        <fieldset className="min-w-0" disabled={!editable || pending}>
          <Activity mode={importing || panel === "presentation" ? "visible" : "hidden"}>
            <div data-editor-panel="presentation">
              <MemoPresentationEditor
                productName={localizedContent(name, translations, "name", contentLocale)}
                disabled={!editable || pending}
                staticOnly={importing}
                adminUserId={importing ? undefined : model.adminUserId}
                canPublish={canPublish}
                {...presentation}
                onChange={changePresentation}
              />
            </div>
          </Activity>
          <Activity mode={importing || panel === "variants" ? "visible" : "hidden"}>
            <section data-editor-panel="variants" data-editor-flat="" className="mb-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">
                  {t("catalog.variantsCount", { n: rows.length })}
                </h2>
                <div className="flex items-center gap-2">
                  <VariantPreview
                    rows={rows}
                    axes={axes}
                    attributeTranslations={attributeTranslations}
                    variantMedia={variantMedia}
                    name={name}
                    description={description}
                    photo={photo}
                    translations={translations}
                    locale={contentLocale}
                  />
                  {editable && (
                    <AdminAntdProvider>
                      <div className="flex items-center gap-2">
                        <Tooltip
                          title={`${t("catalog.variantUndo")} (Ctrl/⌘+Z)`}
                          mouseEnterDelay={0.1}
                        >
                          <Button
                            htmlType="button"
                            type="text"
                            aria-label={t("catalog.variantUndo")}
                            aria-keyshortcuts="Control+Z Meta+Z"
                            icon={
                              <ArrowUturnLeftIcon
                                className="size-4 pointer-events-none"
                                aria-hidden="true"
                              />
                            }
                            className={
                              styles.historyAction +
                              " " +
                              styles.variantAction +
                              " cursor-pointer disabled:cursor-not-allowed"
                            }
                            aria-disabled={pending || !variantHistory.past.length}
                            disabled={pending || !variantHistory.past.length}
                            onClick={() => restoreVariant("undo")}
                          />
                        </Tooltip>
                        <Tooltip
                          title={`${t("catalog.variantRedo")} (Ctrl/⌘+Shift+Z)`}
                          mouseEnterDelay={0.1}
                        >
                          <Button
                            htmlType="button"
                            type="text"
                            aria-label={t("catalog.variantRedo")}
                            aria-keyshortcuts="Control+Y Control+Shift+Z Meta+Shift+Z"
                            icon={
                              <ArrowUturnRightIcon
                                className="size-4 pointer-events-none"
                                aria-hidden="true"
                              />
                            }
                            className={
                              styles.historyAction +
                              " " +
                              styles.variantAction +
                              " cursor-pointer disabled:cursor-not-allowed"
                            }
                            aria-disabled={pending || !variantHistory.future.length}
                            disabled={pending || !variantHistory.future.length}
                            onClick={() => restoreVariant("redo")}
                          />
                        </Tooltip>
                      </div>
                    </AdminAntdProvider>
                  )}
                </div>
              </div>
              {axisControls}
              <MemoVariantMediaEditor
                axes={axes}
                config={variantMedia}
                locale={contentLocale}
                translations={attributeTranslations}
                disabled={!editable || pending}
                onAxisChange={changeMediaAxis}
                onGroupChange={changeMediaGroup}
              />
              {rows.map((r, index) => (
                <VariantRow
                  key={r.key}
                  importing={importing}
                  structureEditable={structureEditable}
                  r={r}
                  axes={axes}
                  attributeTranslations={attributeTranslations}
                  sharedMediaLabel={
                    variantMedia
                      ? localizedAttributeValue(
                          variantMedia.axis,
                          r.values[
                            axes.findIndex((axis) => axis.trim() === variantMedia.axis)
                          ]?.trim() ?? "",
                          attributeTranslations,
                          contentLocale,
                        )
                      : undefined
                  }
                  updateAttribute={updateAttribute}
                  index={index}
                  update={update}
                  remove={remove}
                  removeDisabled={published && rows.length <= 1}
                />
              ))}
              {!rows.length && <p className="my-5 text-amber-800">{t("catalog.noVariants")}</p>}
              {structureEditable && (
                <AddGroupButton
                  label={t("catalog.addVariant")}
                  disabled={pending || rows.length >= 500}
                  onClick={add}
                />
              )}
            </section>
          </Activity>
        </fieldset>
        {!importing && (
          <Activity mode={panel === "stats" ? "visible" : "hidden"}>
            <div data-editor-panel="stats" className="min-w-0">
              {visited && <ItemReport key={item.id} id={item.id!} />}
            </div>
          </Activity>
        )}
        {editable && (
          <>
            <div ref={saveSpace} className="h-[80px]" aria-hidden="true" />
            <div
              ref={saveBar}
              className={`${styles.saveBar} z-20 flex items-center justify-between gap-[16px] rounded-t-[12px] border border-b-0 border-[var(--admin-border,#e5e5e5)] bg-[var(--admin-surface,#fff)] px-[24px] pt-[16px] pb-[max(16px,env(safe-area-inset-bottom))] text-[var(--admin-editor-ink,#262626)] shadow-[0_-4px_18px_rgb(0_0_0/6%)] [&>p]:m-0 [&>p]:min-w-0 [&>p]:wrap-anywhere [&>button]:shrink-0 [@media(max-width:760px)]:px-[16px] [@media(max-width:480px)]:flex-col [@media(max-width:480px)]:items-stretch [@media(max-width:480px)]:gap-[8px]`}
              data-product-save-bar
            >
              {error ? (
                <p role="alert" className="text-red-800">
                  {error}
                </p>
              ) : (
                <p role="status">
                  {dirty
                    ? t("catalog.unsaved")
                    : saved
                      ? t("catalog.saved")
                      : t("catalog.priceNote")}
                </p>
              )}
              <AdminAntdProvider>
                <Button
                  size="large"
                  type="primary"
                  htmlType="submit"
                  autoInsertSpace={false}
                  disabled={!dirty}
                  loading={pending}
                >
                  {importing ? t("catalog.saveDraft") : t("common.save")}
                </Button>
              </AdminAntdProvider>
            </div>
          </>
        )}
      </form>
    </LocalizedEditingLanguageContext.Provider>
  );
}
