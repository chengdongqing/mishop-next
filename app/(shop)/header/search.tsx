import { suggestStoreProducts } from "@/services/product-search";
import { useShopT } from "@/i18n/shop/client";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useRouter, useSearchParams } from "next/navigation";
import { use, useEffect, useId, useRef, useState } from "react";

export default function Search({ hotNamesPromise }: { hotNamesPromise: Promise<string[]> }) {
  const keywords = use(hotNamesPromise);
  const urlValue = useSearchParams().get("q") ?? "";
  return <SearchControl key={urlValue} keywords={keywords} urlValue={urlValue} />;
}

function SearchControl({ keywords, urlValue }: { keywords: string[]; urlValue: string }) {
  const t = useShopT();

  const router = useRouter();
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
      void suggestStoreProducts(query)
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
  }, [focused, query, composing]);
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
    router.replace(`/search?${params.toString()}`);
  }
  function searchAction(formData: FormData) {
    if (composing) return;
    const term = formData.get("q");
    if (typeof term === "string") submit(term);
  }
  return (
    <form
      action={searchAction}
      role="search"
      aria-label={t("shop.searchShop")}
      className={"group relative ms-auto flex h-[50px] w-[296px]"}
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
      <input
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
          "border-primary h-full min-w-0 flex-1 rounded-s-[var(--control-radius)] border-1 px-[14px] text-ellipsis",
          "duration-200 group-hover:border-[var(--control-border)] placeholder:text-[var(--color-text-muted)]",
          {
            "!border-[var(--color-primary)]": focused,
          },
        )}
      />
      <button
        type="submit"
        aria-label={t("shop.search")}
        className={clsx(
          "border-primary ms-[-1px] flex h-full w-[50px] shrink-0 rounded-e-[var(--control-radius)] cursor-pointer items-center justify-center border-1 duration-200",
          "group-hover:border-[var(--control-border)] hover:border-[var(--color-primary)] hover:bg-[var(--action-bg)] hover:text-white",
          {
            "!border-[var(--color-primary)]": focused,
          },
        )}
      >
        <MagnifyingGlassIcon className={"h-5 w-5"} />
      </button>

      {expanded && (
        <div
          id={listId}
          role="listbox"
          aria-label={t("shop.searchProducts")}
          className="absolute top-[50px] start-0 z-20 mt-[-1px] w-[calc(100%-49px)] border border-[var(--color-primary)] bg-[var(--color-bg)]"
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
