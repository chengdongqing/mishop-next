"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useUserInfo } from "@/contexts/user-info-context";
import { updateAnalyticsPreference } from "./analytics-action";
import Button from "@/components/ui/button";
export default function AnalyticsPreference() {
  const user = useUserInfo();
  const router = useRouter();
  const [confirmed, setConfirmed] = useState<boolean | null>(null);
  const [pending, startTransition] = useTransition(),
    [error, setError] = useState("");
  const enabled = confirmed ?? user?.analyticsOptIn === true;
  return (
    <section className="mx-10 my-5 rounded-xl border border-neutral-200 p-5">
      <h3 className="font-semibold">商城使用分析</h3>
      <p className="my-3 text-sm text-neutral-600">
        自愿分享商城页面浏览、可见停留时间、商品点击和成功加购，用于改善购买体验。仅关联已登录账户，不收集搜索词、表单内容、支付信息。记录保留
        90 天，关闭后删除已记录的行为。
      </p>
      <p className="mb-3 text-sm">状态：{enabled ? "已同意" : "未同意"}</p>
      <Button
        type="button"
        size="small"
        outlined={enabled}
        className="w-auto px-4"
        loading={pending}
        onClick={() =>
          startTransition(async () => {
            setError("");
            try {
              const next = !enabled;
              if (!(await updateAnalyticsPreference(next))) setError("设置更新失败");
              else {
                setConfirmed(next);
                router.refresh();
              }
            } catch {
              setError("设置更新失败");
            }
          })
        }
      >
        {enabled ? "关闭并清除" : "同意并开启"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}
