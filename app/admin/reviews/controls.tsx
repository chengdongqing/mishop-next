"use client";
import { useState, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import Form from "next/form";
import Button from "@/components/ui/button";
import Pagination from "@/components/ui/pagination";
import type { ReviewSearch } from "@/modules/admin/reviews";
import { reviewVisibility } from "./actions";
import { reviewUrl } from "./query";
export function ReviewSearchBar({ view }: { view: ReviewSearch }) {
  const router = useRouter(),
    input = useRef<HTMLInputElement>(null);
  return (
    <Form action="/admin/reviews" scroll={false} className="flex flex-wrap gap-3">
      {view.visible !== undefined && (
        <input type="hidden" name="visible" value={view.visible ? "1" : "0"} />
      )}
      <input
        name="q"
        ref={input}
        key={view.keyword}
        defaultValue={view.keyword}
        placeholder="搜索商品、评价编号或评价内容"
        aria-label="搜索评价"
        maxLength={100}
        className="flex-1 rounded-lg border border-neutral-300 px-3 py-2"
      />
      <select
        name="rating"
        aria-label="评分"
        defaultValue={view.rating ?? ""}
        key={view.rating}
        className="rounded-lg border border-neutral-300 px-3"
      >
        <option value="">全部评分</option>
        {[5, 4, 3, 2, 1].map((r) => (
          <option key={r} value={r}>
            {r} 星
          </option>
        ))}
      </select>
      <Button type="submit" className="w-auto px-4">
        筛选
      </Button>
      <Button
        type="button"
        outlined
        gray
        className="w-auto px-4"
        onClick={() => {
          if (input.current) input.current.value = "";
          router.push("/admin/reviews", { scroll: false });
        }}
      >
        重置
      </Button>
    </Form>
  );
}
export function ReviewPager({
  total,
  current,
  size,
  view,
}: {
  total: number;
  current: number;
  size: number;
  view: ReviewSearch;
}) {
  const router = useRouter();
  return (
    <Pagination
      totalSize={total}
      current={current}
      pageSize={size}
      compact
      showTotal
      onChange={(page) => router.push(reviewUrl(page, view), { scroll: false })}
    />
  );
}
export function ModerateReview({ id, visible }: { id: number; visible: boolean }) {
  const router = useRouter(),
    [open, setOpen] = useState(false),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [pending, start] = useTransition();
  function save() {
    setError("");
    start(async () => {
      try {
        const r = await reviewVisibility({ id, expected: visible, reason });
        if (!r.ok) {
          setError(r.error);
          return;
        }
        setOpen(false);
        setReason("");
        router.refresh();
      } catch {
        setError("操作未确认，请刷新核对");
      }
    });
  }
  return (
    <div>
      <Button
        type="button"
        outlined
        gray
        size="small"
        className="w-auto px-3"
        onClick={() => setOpen((v) => !v)}
      >
        {visible ? "隐藏违规评价" : "恢复展示"}
      </Button>
      {open && (
        <div className="mt-3 rounded-lg bg-neutral-50 p-3">
          <label className="text-sm block">
            审核依据
            <textarea
              rows={2}
              className="block w-full mt-1 p-2 border rounded border-neutral-300"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={240}
              placeholder="仅限违规内容、垃圾信息或侵犯隐私等；不得因负面评分而隐藏"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="mt-2 flex gap-2">
            <Button
              size="small"
              className="w-auto px-3"
              type="button"
              loading={pending}
              disabled={reason.trim().length < 2}
              onClick={save}
            >
              确认{visible ? "隐藏" : "恢复"}
            </Button>
            <Button
              size="small"
              outlined
              gray
              className="w-auto px-3"
              type="button"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              取消
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
