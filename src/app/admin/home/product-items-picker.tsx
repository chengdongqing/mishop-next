"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "antd";
import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { EditorSortableList } from "@pod/components/EditorWorkspace/EditorSortableList";
import AdminSelect from "@/components/admin/admin-select";
import AdminCategoryCascader from "@/components/admin/admin-category-cascader";
import { useAdminT } from "@/i18n/admin/client";
import ProductThumbnail from "../products/thumbnail";
import { findHomeProducts } from "./actions";

type Option = {
  value: string;
  label: string;
  parentId?: number;
  pictureUrl?: string | null;
  price?: string;
  originalPrice?: string | null;
  description?: string | null;
};
type Kind = "product" | "category" | "label";
export default function ProductItemsPicker({
  options,
  items,
  typed,
  visual = false,
  storefront = false,
  storefrontHeader,
  storefrontLayout = "floor",
  limit,
  disabled,
  label,
  onChange,
  onSelectOption,
}: {
  options: Option[];
  items: string[];
  typed: boolean;
  visual?: boolean;
  storefront?: boolean;
  storefrontHeader?: ReactNode;
  storefrontLayout?: "floor" | "navigation";
  limit: number;
  disabled: boolean;
  label: string;
  onChange: (items: string[]) => void;
  onSelectOption?: (option: Option) => void;
}) {
  const t = useAdminT();
  const [kind, setKind] = useState<Kind>("product");
  const [categoryId, setCategoryId] = useState(0);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Option[]>([]);
  const [chosen, setChosen] = useState<Option[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      request.current++;
    },
    [],
  );
  const unavailable = disabled || items.length >= limit;
  const currentType = typed ? kind : "product";
  const categories = options.filter((o) => o.value.startsWith("category:"));
  const choices = (
    currentType === "label"
      ? options.filter(
          (o) =>
            o.value.startsWith("label:") && o.label.toLowerCase().includes(query.toLowerCase()),
        )
      : matches
  ).filter((o) => !items.includes(o.value));
  const itemOption = (id: string) =>
    chosen.find((o) => o.value === id) ??
    options.find((o) => o.value === id) ?? { value: id, label: id };
  function search(raw: string, searchType = currentType) {
    const n = ++request.current;
    clearTimeout(timer.current);
    const q = raw.trim().slice(0, 100);
    setQuery(q);
    setMatches([]);
    setLoading(searchType === "product" && !!q);
    setFailed(false);
    if (!q || searchType !== "product") return;
    timer.current = setTimeout(() => {
      void findHomeProducts(q)
        .then((rows) => {
          if (request.current === n)
            setMatches(
              rows.map((p) => ({
                value: (typed ? "product:" : "") + p.id,
                label: p.name,
                pictureUrl: p.pictureUrl,
                price: p.price,
                originalPrice: p.originalPrice,
                description: p.description,
              })),
            );
        })
        .catch(() => {
          if (request.current === n) setFailed(true);
        })
        .finally(() => {
          if (request.current === n) setLoading(false);
        });
    }, 250);
  }
  function add(option: Option | undefined) {
    if (!option || unavailable || items.includes(option.value)) return;
    onSelectOption?.(option);
    setChosen((current) => [...current.filter((o) => o.value !== option.value), option]);
    onChange([...items, option.value]);
    setCategoryId(0);
    search("");
  }
  const selector =
    currentType === "category" ? (
      <div className="flex min-w-0 items-center gap-2">
        <AdminCategoryCascader
          className="min-w-0 flex-1"
          categories={categories.map((o) => ({
            id: Number(o.value.split(":")[1]),
            name: o.label,
            parentId: o.parentId ?? 0,
          }))}
          label={t("home.destinationCategory")}
          placeholder={t("home.chooseDestination")}
          value={categoryId}
          disabled={unavailable}
          onChange={(id) => setCategoryId(id ?? 0)}
        />
        <Button
          type="primary"
          icon={<PlusIcon className="size-4" />}
          aria-label={t("home.addAssociation")}
          disabled={unavailable || !categoryId || items.includes("category:" + categoryId)}
          onClick={() => add(categories.find((o) => o.value === "category:" + categoryId))}
        />
      </div>
    ) : (
      <AdminSelect
        className="w-full min-w-0"
        label={label}
        value=""
        disabled={unavailable}
        placeholder={t("ops.field.related", { n: items.length, max: limit })}
        showSearch
        filterOption={false}
        options={choices}
        onSearch={(q) => search(q)}
        loading={loading}
        notFoundContent={
          failed
            ? t("ops.save.unconfirmed")
            : loading
              ? t("common.loading")
              : currentType === "product" && !query
                ? t("home.destinationSearchProduct")
                : t("home.noAssociations")
        }
        onChange={(next) => add(choices.find((o) => o.value === next))}
      />
    );
  return (
    <div className={storefront ? "@container space-y-3" : "space-y-3"}>
      {typed ? (
        <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <AdminSelect
            label={t("home.associationType")}
            value={kind}
            disabled={unavailable}
            options={[
              { value: "product", label: t("home.destinationProduct") },
              { value: "category", label: t("home.destinationCategory") },
              { value: "label", label: t("home.associationTag") },
            ]}
            onChange={(next) => {
              setKind(next as Kind);
              setCategoryId(0);
              search("", next as Kind);
            }}
          />
          {selector}
        </div>
      ) : storefront ? (
        <div className="flex min-h-10 min-w-0 items-center justify-between gap-2">
          {storefrontHeader}
          <div
            className={
              "ms-auto min-w-0 flex-1 max-w-[280px] " + (items.length >= limit ? "invisible" : "")
            }
            aria-hidden={items.length >= limit || undefined}
          >
            {selector}
          </div>
        </div>
      ) : (
        selector
      )}
      {visual ? (
        <VisualItems
          items={items}
          itemOption={itemOption}
          typed={typed}
          storefront={storefront}
          navigation={storefrontLayout === "navigation"}
          disabled={disabled}
          onChange={onChange}
        />
      ) : (
        items.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {items.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1 rounded-full bg-orange-50 ps-2 pe-1 text-xs text-orange-800"
              >
                <span>{itemOption(item).label}</span>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={t("home.removeAssociation") + " " + itemOption(item).label}
                  onClick={() => onChange(items.filter((x) => x !== item))}
                  className="grid size-6 cursor-pointer place-items-center rounded-full text-base hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </span>
            ))}
          </div>
        )
      )}
    </div>
  );
}
function VisualItems({
  items,
  itemOption,
  typed,
  storefront,
  navigation,
  disabled,
  onChange,
}: {
  items: string[];
  itemOption: (id: string) => Option;
  typed: boolean;
  storefront: boolean;
  navigation: boolean;
  disabled: boolean;
  onChange: (items: string[]) => void;
}) {
  const t = useAdminT();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (!items.length)
    return (
      <div className="grid min-h-24 place-items-center rounded-xl border border-dashed border-neutral-200 text-sm text-neutral-500">
        {t("home.noAssociations")}
      </div>
    );
  return (
    <EditorSortableList
      items={items}
      sensors={sensors}
      strategy={rectSortingStrategy}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (disabled || !over || active.id === over.id) return;
        const from = items.indexOf(String(active.id)),
          to = items.indexOf(String(over.id));
        if (from >= 0 && to >= 0) onChange(arrayMove(items, from, to));
      }}
    >
      <div
        className={
          navigation
            ? "grid grid-cols-2 gap-2 [@container(min-width:360px)]:grid-cols-3 [@container(min-width:580px)]:grid-cols-4 [@container(min-width:760px)]:grid-cols-6"
            : storefront
              ? "grid grid-cols-2 gap-2 [@container(min-width:360px)]:grid-cols-3 [@container(min-width:485px)]:grid-cols-4"
              : "grid gap-2 sm:grid-cols-2 xl:grid-cols-3"
        }
      >
        {items.map((id) => (
          <VisualItem
            key={id}
            option={itemOption(id)}
            typed={typed}
            storefront={storefront}
            navigation={navigation}
            disabled={disabled}
            onRemove={() => onChange(items.filter((x) => x !== id))}
          />
        ))}
      </div>
    </EditorSortableList>
  );
}
function VisualItem({
  option,
  typed,
  storefront,
  navigation,
  disabled,
  onRemove,
}: {
  option: Option;
  typed: boolean;
  storefront: boolean;
  navigation: boolean;
  disabled: boolean;
  onRemove: () => void;
}) {
  const t = useAdminT();
  const s = useSortable({ id: option.value, disabled });
  const kind = option.value.split(":")[0];
  return (
    <div
      ref={s.setNodeRef}
      style={{
        transform: CSS.Translate.toString(s.transform),
        transition: s.transition,
        zIndex: s.isDragging ? 1 : undefined,
      }}
      className={
        navigation
          ? "group relative flex min-w-0 flex-col items-center border-e border-[var(--admin-border,#e5e5e5)] px-3 py-2 last:border-e-0 [&>[data-product-image-surface]]:aspect-[160/110] [&>[data-product-image-surface]]:grid-rows-1 [&>[data-product-image-surface]>img]:min-h-0 [&>[data-product-image-surface]>img]:object-contain!"
          : storefront
            ? "group relative flex min-w-0 flex-col items-center rounded-xl border border-[var(--admin-border,#e5e5e5)] bg-[var(--admin-surface,#fff)] p-2 transition-shadow hover:shadow-sm [&>[data-product-image-surface]]:aspect-square [&>[data-product-image-surface]>img]:object-contain!"
            : "relative flex min-w-0 items-center gap-2 rounded-xl border border-neutral-200 bg-white p-2 shadow-sm"
      }
    >
      <button
        type="button"
        ref={s.setActivatorNodeRef}
        {...s.attributes}
        {...s.listeners}
        disabled={disabled}
        aria-label={t("home.dragAssociation") + " " + option.label}
        className={
          "grid size-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-neutral-500 hover:bg-neutral-500/10 active:cursor-grabbing disabled:cursor-default" +
          (storefront
            ? " absolute start-1 top-1 size-6 bg-[var(--admin-surface,#fff)] shadow-sm [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            : "")
        }
      >
        <svg viewBox="0 0 20 20" className="size-5" fill="currentColor" aria-hidden="true">
          {[5, 10, 15].map((y) => (
            <g key={y}>
              <circle cx="7" cy={y} r="1.5" />
              <circle cx="13" cy={y} r="1.5" />
            </g>
          ))}
        </svg>
      </button>
      <ProductThumbnail src={option.pictureUrl} large={storefront} />
      <div className={storefront ? "mt-1 min-w-0 w-full text-center" : "min-w-0 flex-1"}>
        <p
          className={
            storefront
              ? "line-clamp-2 text-xs leading-4 font-medium"
              : "truncate text-sm font-medium"
          }
          title={option.label}
        >
          {option.label}
        </p>
        {storefront && (
          <>
            {!navigation && option.description && (
              <p className="truncate text-[11px] text-[var(--admin-muted,#616161)]">
                {option.description}
              </p>
            )}
            {option.price != null && (
              <p className="mt-1 text-xs font-semibold text-[var(--admin-accent,#be4900)]">
                ¥{Number(option.price).toFixed(2)}{" "}
                {!navigation &&
                  option.originalPrice &&
                  Number(option.originalPrice) > Number(option.price) && (
                    <span className="ms-1 text-[10px] font-normal text-[var(--admin-muted,#616161)] line-through">
                      ¥{Number(option.originalPrice).toFixed(2)}
                    </span>
                  )}
              </p>
            )}
          </>
        )}
        {typed && (
          <p className="mt-1 text-xs text-neutral-500">
            {t(
              kind === "category"
                ? "home.destinationCategory"
                : kind === "label"
                  ? "home.associationTag"
                  : "home.destinationProduct",
            )}
          </p>
        )}
      </div>
      <button
        type="button"
        disabled={disabled}
        aria-label={t("home.removeAssociation") + " " + option.label}
        onClick={onRemove}
        className={
          "grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-neutral-500 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed" +
          (storefront
            ? " absolute end-1 top-1 size-6 bg-[var(--admin-surface,#fff)] shadow-sm [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            : "")
        }
      >
        <XMarkIcon className="size-4" />
      </button>
    </div>
  );
}
