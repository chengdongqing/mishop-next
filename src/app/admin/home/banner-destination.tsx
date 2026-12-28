"use client";

import { useEffect, useRef, useState } from "react";
import { FormInput } from "@/components/ui/form-fields";
import AdminSelect from "@/components/admin/admin-select";
import AdminCategoryCascader from "@/components/admin/admin-category-cascader";
import { useAdminT } from "@/i18n/admin/client";
import { findBannerProducts } from "./actions";

type Option = { value: string; label: string; parentId?: number };
type DestinationType = "" | "page" | "product" | "category" | "flash" | "launch" | "custom";

function destinationType(href: string): DestinationType {
  if (!href) return "";
  if (/^\/products\/\d+$/.test(href)) return "product";
  if (/^\/category\/\d+$|^\/search\?categoryId=\d+$/.test(href)) return "category";
  if (/^\/flash-sale\/\d+$|^\/#flash-sale-title$/.test(href)) return "flash";
  if (/^\/products\/[^/]+\/buy$|^\/#product-launch-heading$/.test(href)) return "launch";
  if (["/", "/search", "/videos"].includes(href)) return "page";
  return "custom";
}

export default function BannerDestination({
  value,
  options,
  onChange,
  disabled,
  inputClass,
}: {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  disabled: boolean;
  inputClass: string;
}) {
  const t = useAdminT();
  const [type, setType] = useState<DestinationType>(() => destinationType(value));
  const [matches, setMatches] = useState<Option[]>([]);
  const [selected, setSelected] = useState<Option>();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const id = /^\/products\/(\d+)$/.exec(value)?.[1];
    if (!id) return;
    let active = true;
    void findBannerProducts(id)
      .then((rows) => {
        if (active) setSelected(rows.find((row) => row.value === value));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      request.current++;
    },
    [],
  );
  function search(raw: string) {
    const id = ++request.current;
    clearTimeout(timer.current);
    const q = raw.trim().slice(0, 100);
    setQuery(q);
    setMatches([]);
    setFailed(false);
    setLoading(Boolean(q));
    if (!q) return;
    timer.current = setTimeout(() => {
      void findBannerProducts(q)
        .then((rows) => {
          if (request.current === id) setMatches(rows);
        })
        .catch(() => {
          if (request.current === id) setFailed(true);
        })
        .finally(() => {
          if (request.current === id) setLoading(false);
        });
    }, 250);
  }
  const types = [
    { value: "page", label: t("home.destinationPage") },
    { value: "product", label: t("home.destinationProduct") },
    { value: "category", label: t("home.destinationCategory") },
    { value: "flash", label: t("home.destinationFlash") },
    { value: "launch", label: t("home.destinationLaunch") },
    { value: "custom", label: t("home.destinationCustom") },
  ];
  const choices =
    type === "product"
      ? [
          ...(selected &&
          selected.value === value &&
          !matches.some((o) => o.value === selected.value)
            ? [selected]
            : []),
          ...matches,
        ]
      : options.filter((o) => destinationType(o.value) === type);
  return (
    <div className="mt-1 grid gap-3">
      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <AdminSelect
          label={t("home.destinationType")}
          value={type}
          options={types}
          disabled={disabled}
          placeholder={t("home.destinationType")}
          onChange={(next) => {
            setType(next as DestinationType);
            search("");
            setSelected(undefined);
            onChange("");
          }}
        />
        {type === "category" ? (
          <AdminCategoryCascader
            categories={choices.map((o) => ({
              id: Number(o.value.split("/").at(-1)),
              name: o.label,
              parentId: o.parentId ?? 0,
            }))}
            label={t("home.destinationCategory")}
            placeholder={t("home.chooseDestination")}
            value={
              Number(
                /^\/category\/(\d+)$|^\/search\?categoryId=(\d+)$/
                  .exec(value)
                  ?.slice(1)
                  .find(Boolean),
              ) || 0
            }
            disabled={disabled}
            onChange={(id) => onChange(id ? "/category/" + id : "")}
          />
        ) : (
          <AdminSelect
            label={t("home.chooseDestination")}
            value={type === "custom" ? "" : value}
            disabled={disabled || !type || type === "custom"}
            options={choices}
            placeholder={t(
              type === "product"
                ? "home.destinationSearchProduct"
                : type === "flash"
                  ? "home.destinationSearchFlash"
                  : type === "launch"
                    ? "home.destinationSearchLaunch"
                    : "home.chooseDestination",
            )}
            showSearch={type === "product" || type === "flash" || type === "launch"}
            {...(type === "product"
              ? {
                  filterOption: false,
                  onSearch: search,
                  loading,
                  notFoundContent: failed
                    ? t("ops.save.unconfirmed")
                    : loading
                      ? t("common.loading")
                      : query
                        ? t("home.destinationNoResults")
                        : t("home.destinationSearchProduct"),
                }
              : { optionFilterProp: "label" })}
            onChange={(next) => {
              if (type === "product") setSelected(choices.find((o) => o.value === next));
              if (next) onChange(next);
            }}
          />
        )}
      </div>
      {type && (
        <FormInput
          aria-label={t("home.destinationFinal")}
          value={value}
          placeholder={type === "custom" ? t("home.customDestination") : t("home.destinationFinal")}
          disabled={disabled}
          className={inputClass}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
