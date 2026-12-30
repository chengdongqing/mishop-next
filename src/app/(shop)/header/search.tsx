import { useLocale } from "next-intl";
import { FormInput } from "@/components/ui/form-fields";
import { usePublicHref } from "@/contexts/public-route-locale";
import { suggestStoreProducts, readPublicHotProductNames } from "@/services/products";
import { useShopT } from "@/i18n/shop/client";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useRouter, useSearchParams } from "next/navigation";
import { use, useEffect, useId, useRef, useState } from "react";

export default function Search({
  hotNamesPromise,
  refreshHotNames = false,
}: {
  hotNamesPromise: Promise<string[]>;
  refreshHotNames?: boolean;
}) {
  const locale = useLocale();
  const initial = use(hotNamesPromise);
  const [live, setLive] = useState<string[] | null>(null);
  useEffect(() => {
    if (!refreshHotNames) return;
    let alive = true,
      seq = 0;
    const refresh = () => {
      const run = ++seq;
      void readPublicHotProductNames(locale)
        .then((items) => {
          if (alive && run === seq) setLive(items);
        })
        .catch(() => {});
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      window.removeEventListener("focus", refresh);
    };
  }, [refreshHotNames, locale]);
  const keywords = refreshHotNames ? (live ?? initial) : initial;
  const urlValue = useSearchParams().get("q") ?? "";
  return <SearchControl key={urlValue} keywords={keywords} urlValue={urlValue} />;
}

function SearchControl({ keywords, urlValue }: { keywords: string[]; urlValue: string }) {
  const t = useShopT();
  const locale = useLocale();

  const router = useRouter();
  const localize = usePublicHref();
  const searchParams = useSearchParams();
  const placeholder = usePlaceholderInterval(keywords) ?? t("shop.searchProducts");
  const [focused, setFocused] = useState(false);
  const [value, setValue] = useState(urlValue);
  const [suggestions, setSuggestions] = useState<{ query: string; items: string[] }>({
    query: "",
    items: [],
  });
  const [active, setActive] = useState(-1);
  const [composing, setComposing] = useState(false);
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const requestVersion = useRef(0);
  const query = value.trim().slice(0, 100);
  const choices = query ? (suggestions.query === query ? suggestions.items : []) : keywords;
  const expanded = focused && !composing && choices.length > 0;
  const activeChoice = expanded && active >= 0 && active < choices.length ? active : -1;
  useEffect(() => {
    const version = ++requestVersion.current;
    if (!focused || !query || composing) return;
    let alive = true;
    const timer = setTimeout(() => {
      void suggestStoreProducts(query, locale)
        .then((items) => {
          if (alive && version === requestVersion.current) {
            setSuggestions({ query, items });
            setActive(-1);
          }
        })
        .catch(() => {
          if (alive && version === requestVersion.current) setSuggestions({ query, items: [] });
        });
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [focused, query, composing, locale]);
  function submit(q: string, fromSuggestion = false) {
    const params = fromSuggestion ? new URLSearchParams() : new URLSearchParams(searchParams);
    params.delete("page");
    const clean = q.trim().slice(0, 100);
    if (clean) params.set("q", clean);
    else params.delete("q");
    setValue(clean);
    setActive(-1);
    setFocused(false);
    requestVersion.current++;
    router.replace(localize(`/search?${params.toString()}`));
  }
  function searchAction(formData: FormData) {
    if (composing) return;
    const term = formData.get("q");
    if (typeof term === "string") submit(term);
  }
  return (
    <form
      action={searchAction}
      data-shop-search
      role="search"
      aria-label={t("shop.searchShop")}
      className={clsx(
        "group relative ms-auto flex h-[50px] w-[296px] border bg-[var(--color-bg)] transition-colors",
        expanded
          ? "rounded-t-[var(--control-radius)] rounded-b-none"
          : "rounded-[var(--control-radius)]",
        focused
          ? "border-[var(--color-primary)]"
          : "border-[var(--color-border)] hover:border-[var(--control-border)]",
      )}
      onFocusCapture={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || composing) return;
        if (event.key === "Escape" && focused) {
          event.preventDefault();
          input.current?.focus();
          setFocused(false);
          setActive(-1);
        } else if (event.key === "ArrowDown" && choices.length) {
          event.preventDefault();
          setFocused(true);
          setActive((current) => (current + 1) % choices.length);
        } else if (event.key === "ArrowUp" && choices.length) {
          event.preventDefault();
          setFocused(true);
          setActive((current) => (current <= 0 ? choices.length - 1 : current - 1));
        } else if (event.key === "Enter" && activeChoice >= 0) {
          event.preventDefault();
          submit(choices[activeChoice], true);
        }
      }}
    >
      <FormInput
        variant="borderless"
        ref={input}
        name="q"
        aria-label={t("shop.searchProducts")}
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        maxLength={100}
        onChange={(event) => {
          if (event.target.value.trim().slice(0, 100) !== query) requestVersion.current++;
          setValue(event.target.value);
          setActive(-1);
          setFocused(true);
        }}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={() => setComposing(false)}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={activeChoice >= 0 ? `${listId}-${activeChoice}` : undefined}
        className={clsx(
          "h-full min-w-0 flex-1 border-0 bg-transparent px-[14px] text-ellipsis outline-none focus-visible:outline-none",
          "placeholder:text-[var(--color-text-muted)]",
        )}
      />
      <button
        type="submit"
        aria-label={t("shop.search")}
        className={clsx(
          "flex h-full w-[50px] shrink-0 cursor-pointer items-center justify-center border-s transition-colors",
          expanded
            ? "rounded-se-[calc(var(--control-radius)-1px)] rounded-ee-none"
            : "rounded-e-[calc(var(--control-radius)-1px)]",
          focused
            ? "border-[var(--color-primary)]"
            : "border-[var(--color-border)] group-hover:border-[var(--control-border)]",
          "hover:bg-[var(--action-bg)] hover:text-white focus-visible:outline-none focus-visible:bg-[var(--color-bg-secondary)] focus-visible:text-[var(--action-text)]",
        )}
      >
        <MagnifyingGlassIcon className={"h-5 w-5"} />
      </button>

      {expanded && (
        <div
          id={listId}
          role="listbox"
          aria-label={t("shop.searchProducts")}
          className="absolute top-[calc(100%+1px)] -start-px -end-px z-20 overflow-hidden rounded-b-[var(--control-radius)] border border-t-0 border-[var(--color-primary)] bg-[var(--color-bg)] shadow-sm"
        >
          {choices.map((keyword, i) => (
            <button
              key={keyword}
              role="option"
              aria-selected={activeChoice === i}
              id={`${listId}-${i}`}
              type="button"
              tabIndex={-1}
              className={clsx(
                "block w-full text-start cursor-pointer p-[6px_15px] text-xs text-ellipsis text-[var(--color-text-primary)] hover:bg-[var(--color-bg-secondary)]",
                activeChoice === i && "bg-[var(--color-bg-secondary)]",
              )}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => submit(keyword, true)}
            >
              {keyword}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

function usePlaceholderInterval(keywords: string[], interval: number = 5000) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (keywords.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % keywords.length), interval);
    return () => clearInterval(timer);
  }, [keywords.length, interval]);
  return keywords[index] ?? keywords[0];
}
