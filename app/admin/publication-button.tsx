"use client";

import { useState, useTransition } from "react";
import Button from "@/components/ui/button";
import popup from "@/components/ui/popup";
import { publishProduct } from "./actions";

export default function PublicationButton({
  id,
  name,
  enabled,
  version,
  compact = false,
}: {
  id: number;
  name: string;
  enabled: boolean;
  version?: string;
  compact?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const action = enabled ? "下架" : "上架";
  return (
    <div className="max-w-48">
      <Button
        outlined
        gray
        type="button"
        size={compact ? "small" : "default"}
        className={compact ? "w-[76px] rounded-md px-1" : "h-[38px] w-auto rounded-md px-4"}
        aria-label={action + name}
        loading={pending}
        onClick={() => {
          popup.confirm(`确定${action}「${name}」吗？`, {
            okText: action,
            onOk: () =>
              startTransition(async () => {
                setError("");
                try {
                  const result = await publishProduct(id, enabled, version);
                  if (!result.ok) setError(result.error);
                } catch {
                  setError("未能确认结果，请刷新后核对商品状态");
                }
              }),
          });
        }}
      >
        {pending ? "提交中…" : action}
      </Button>
      {error && (
        <p className="mt-1 text-[var(--color-error)]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
