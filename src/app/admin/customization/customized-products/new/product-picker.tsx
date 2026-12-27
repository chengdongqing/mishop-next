"use client";

import { useAdminT } from "@/i18n/admin/client";
import { Scaffold } from "@pod/components/Scaffold/Scaffold";
import { Button, Card } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { useDebounce } from "ahooks";
import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import AssociationPicker from "../association-picker";

const route = "/admin/customization/customized-products";
type Product = { id: number; name: string; images?: string[]; revision: number };
export default function ProductPicker({
  products,
  page,
  pageSize,
  total,
  initialQuery,
}: {
  products: Product[];
  page: number;
  pageSize: number;
  total: number;
  initialQuery: string;
}) {
  const t = useAdminT();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState(initialQuery);
  const [pending, start] = useTransition();
  const deferredQuery = useDebounce(query, { wait: 250 });
  const search = useCallback(
    (q: string, nextPage = 1) =>
      start(() =>
        router.replace(
          route +
            "/new?" +
            new URLSearchParams({ q: q.trim().slice(0, 100), page: String(nextPage) }).toString(),
        ),
      ),
    [router, start],
  );
  useEffect(() => {
    if (open && deferredQuery.trim() !== initialQuery) search(deferredQuery);
  }, [deferredQuery, initialQuery, open, search]);
  return (
    <Scaffold
      title={t("binding.addProduct")}
      actions={<Button onClick={() => router.push(route)}>{t("common.cancel")}</Button>}
    >
      <Card title={t("binding.basicInfo")}>
        <Button icon={<PlusOutlined />} onClick={() => setOpen(true)}>
          {t("binding.linkProduct")}
        </Button>
      </Card>
      <AssociationPicker
        open={open}
        title={t("binding.linkProduct")}
        placeholder={t("binding.searchProduct")}
        query={query}
        onQueryChange={setQuery}
        onSearch={(value) => search(value)}
        onCancel={() => setOpen(false)}
        loading={pending}
        items={products
          .filter((p) => p.revision === 0)
          .map((p) => ({
            id: p.id,
            name: p.name,
            imageUrl: p.images?.[0],
            description: "#" + p.id,
          }))}
        page={page}
        pageSize={pageSize}
        total={total}
        onPageChange={(next) => search(query, next)}
        emptyMessage={t("binding.noAvailable")}
        onSelect={(id) => {
          if (products.some((p) => p.id === id && p.revision === 0)) router.push(route + "/" + id);
        }}
      />
    </Scaffold>
  );
}
