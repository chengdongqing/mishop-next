import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useRouter, useSearchParams } from "next/navigation";
import { use, useEffect, useState } from "react";

export default function Search({ hotNamesPromise }: { hotNamesPromise: Promise<string[]> }) {
  const keywords = use(hotNamesPromise);

  const router = useRouter();
  const searchParams = useSearchParams();
  const placeholder = usePlaceholderInterval(keywords);
  const [focused, setFocused] = useState(false);

  function searchAction(formData: FormData) {
    const q = formData.get("q") as string;
    const params = new URLSearchParams(searchParams);
    params.delete("page");
    if (q.trim()) {
      params.set("q", q);
    } else {
      params.delete("q");
    }
    router.replace(`/search?${params.toString()}`);
  }

  return (
    <form action={searchAction} className={"group relative ml-auto flex h-[50px] w-[296px]"}>
      <input
        name="q"
        aria-label="搜索商品"
        autoComplete="off"
        placeholder={placeholder}
        defaultValue={searchParams.get("q")?.toString()}
        className={clsx(
          "border-primary h-full flex-1 border-1 px-[10px] text-ellipsis",
          "duration-200 outline-none group-hover:border-[#b0b0b0] placeholder:text-[#777]",
          {
            "!border-[var(--color-primary)]": focused,
          },
        )}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 200)}
      />
      <button
        type="submit"
        aria-label="搜索"
        className={clsx(
          "border-primary ml-[-1px] flex h-full w-[50px] cursor-pointer items-center justify-center border-1 duration-200",
          "group-hover:border-[#b0b0b0] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white",
          {
            "!border-[var(--color-primary)]": focused,
          },
        )}
      >
        <MagnifyingGlassIcon className={"h-5 w-5"} />
      </button>

      {focused && <RecommendedList keywords={keywords} />}
    </form>
  );
}

function RecommendedList({ keywords }: { keywords: string[] }) {
  const router = useRouter();

  function searchAction(keyword: string) {
    const params = new URLSearchParams({ q: keyword });
    router.replace(`/search?${params.toString()}`);
  }

  return (
    <ul
      className={
        "absolute top-[50px] left-0 z-20 mt-[-1px] w-[calc(100%-49px)] border border-[var(--color-primary)] bg-[var(--color-bg)]"
      }
    >
      {keywords.map((keyword) => (
        <li
          key={keyword}
          className={
            "cursor-pointer p-[6px_15px] text-xs text-ellipsis text-[#424242] hover:bg-[#fafafa]"
          }
          onClick={() => searchAction(keyword)}
        >
          {keyword}
        </li>
      ))}
    </ul>
  );
}

function usePlaceholderInterval(keywords: string[], interval: number = 5000) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (keywords.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % keywords.length), interval);
    return () => clearInterval(timer);
  }, [keywords.length, interval]);
  return keywords[index] ?? keywords[0] ?? "搜索商品";
}
