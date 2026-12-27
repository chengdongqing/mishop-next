"use client";

import { Cascader } from "antd";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { use, useMemo, useRef, useState } from "react";
import AdminAntdProvider from "@/components/admin/antd-provider";
import {
  categoryOptions,
  categoryPath,
  type CategoryOption,
  type CategoryRow,
} from "@/lib/category-tree";

export default function CategoryFilter({
  categories: source,
  category,
  label,
  placeholder,
  onChange,
}: {
  categories: readonly CategoryRow[] | Promise<readonly CategoryRow[]>;
  category?: number;
  label: string;
  placeholder: string;
  onChange: (category?: number) => void;
}) {
  const categories = source instanceof Promise ? use(source) : source;
  const options = useMemo(() => categoryOptions(categories), [categories]);
  const [path, setPath] = useState(() => categoryPath(options, category));
  const staged = useRef(path);
  const committed = useRef(category);

  function commit(next: number[]) {
    const id = next.at(-1);
    if (committed.current === id) return;
    committed.current = id;
    onChange(id);
  }

  return (
    <AdminAntdProvider>
      <span className="admin-search-select admin-compact-filter inline-block shrink-0">
        <Cascader<CategoryOption, "value">
          aria-label={label}
          size="large"
          style={{ width: "100%" }}
          options={options}
          placeholder={placeholder}
          prefix={
            <MagnifyingGlassIcon className="size-4 text-[var(--glass-muted)]" aria-hidden="true" />
          }
          value={path}
          allowClear
          showSearch
          changeOnSelect
          expandTrigger="click"
          onChange={(next, selected) => {
            const selection = next ?? [];
            staged.current = selection;
            setPath(selection);
            // Selecting a parent also expands its next column. Wait until the
            // dropdown closes before navigating, so the next click can drill
            // into a child without remounting the page's category control.
            if (!selected?.at(-1)?.children?.length) commit(selection);
          }}
          onOpenChange={(open) => {
            if (!open) commit(staged.current);
          }}
          displayRender={(labels) => labels.join(" / ")}
        />
        <input type="hidden" name="category" value={path.at(-1) ?? ""} />
      </span>
    </AdminAntdProvider>
  );
}
