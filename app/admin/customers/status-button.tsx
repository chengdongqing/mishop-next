"use client";
import { useState, useTransition } from "react";
import Button from "@/components/ui/button";
import Popup from "@/components/ui/popup";
import { updateCustomerStatus, forceCustomerLogout } from "./actions";
export default function StatusButton({
  id,
  name,
  enabled,
  forceLogout = false,
}: {
  id: number;
  name: string;
  enabled: boolean;
  forceLogout?: boolean;
}) {
  const [open, setOpen] = useState(false),
    [reason, setReason] = useState(""),
    [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const label = forceLogout ? "强制下线" : enabled ? "禁用账号" : "启用账号";
  return (
    <>
      <Button
        type="button"
        outlined
        size="small"
        className="w-auto rounded-md px-3"
        onClick={() => {
          setReason("");
          setError("");
          setOpen(true);
        }}
      >
        {label}
      </Button>
      <Popup
        title={label}
        open={open}
        width={440}
        confirmLoading={pending}
        closable={!pending}
        maskClosable={!pending}
        onCancel={() => setOpen(false)}
        footer={
          <div className="flex justify-center gap-3">
            <Button type="button" outlined gray disabled={pending} onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              loading={pending}
              onClick={() => {
                if (reason.trim().length < 2) {
                  setError("请填写处理原因");
                  return;
                }
                startTransition(async () => {
                  try {
                    const result = forceLogout
                      ? await forceCustomerLogout({ id, reason })
                      : await updateCustomerStatus({ id, expected: enabled, reason });
                    if (result.ok) setOpen(false);
                    else setError(result.error);
                  } catch {
                    setError("操作未能确认，请刷新核对");
                  }
                });
              }}
            >
              {label}
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-sm">
          <p>
            客户：{name} · #{id}
          </p>
          <p className="text-neutral-600">
            {forceLogout
              ? "此操作将撤销该客户现有全部登录会话，客户可以重新登录。"
              : enabled
                ? "禁用后无法登录，原登录会话将失效；历史订单不会删除。"
                : "启用后客户可重新登录，历史会话不会恢复。"}
          </p>
          <label className="block">
            处理原因
            {enabled && !forceLogout && (
              <span className="ml-2 text-xs text-neutral-500">
                此原因会向通过身份验证的客户展示
              </span>
            )}
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={240}
              rows={3}
              disabled={pending}
              className="mt-1 w-full rounded-lg border border-neutral-300 p-2"
              placeholder="填写原因，供后续审计"
            />
          </label>
          {error && (
            <p role="alert" className="text-red-600">
              {error}
            </p>
          )}
        </div>
      </Popup>
    </>
  );
}
