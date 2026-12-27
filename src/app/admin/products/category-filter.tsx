"use client";

import { Cascader } from "antd";
import { useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import AdminAntdProvider from "@/components/admin/antd-provider";
import {
  categoryOptions,
  categoryPath,
  type CategoryOption,
  type CategoryRow,
} from "@/lib/category-tree";

export type CategoryFilterHandle = { clear: () => void };

export default function CategoryFilter({
  categories,
  category,
  label,
  placeholder,
  onChange,
  ref,
}: {
  categories: readonly CategoryRow[];
  category?: number;
  label: string;
  placeholder: string;
  onChange: (category?: number) => void;
  ref?: Ref<CategoryFilterHandle>;
}) {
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

  useImperativeHandle(
    ref,
    () => ({
      clear() {
        staged.current = [];
        committed.current = undefined;
        setPath([]);
      },
    }),
    [],
  );

  return (
    <AdminAntdProvider>
      <span className="inline-block shrink-0" style={{ width: 240, maxWidth: "100%" }}>
        <Cascader<CategoryOption, "value">
          aria-label={label}
          size="large"
          style={{ width: "100%" }}
          options={options}
          placeholder={placeholder}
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
