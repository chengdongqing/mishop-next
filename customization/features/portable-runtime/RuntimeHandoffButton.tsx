"use client";
import { createContext, useContext, useState } from "react";
import { Button, Alert } from "antd";
import { useFrontContext } from "@pod/contexts/front/FrontContext";
import { createCustomizationForm } from "@pod/hooks/front/usePreviewJson";
import type { RuntimeSelection } from "@pod/contracts/api/pod-runtime";

/** Same-origin host preview validation uses the same actual form snapshot, no
 * file download, iframe message or order/production side effect. */
export const NativePreviewValidationContext = createContext<
  ((selection: RuntimeSelection) => Promise<void>) | null
>(null);

export const NativeCheckoutContext = createContext<
  ((selection: RuntimeSelection) => Promise<void>) | null
>(null);

export const RuntimeHandoffContext = createContext<Omit<RuntimeSelection, "designs"> | null>(null);

/** Opt-in local file handoff; only canonical buyer answers, never client image,
 * credentials, price or order JSON. Server validation remains mandatory. */
export function RuntimeHandoffButton() {
  const binding = useContext(RuntimeHandoffContext);
  const validateNative = useContext(NativePreviewValidationContext);
  const checkoutNative = useContext(NativeCheckoutContext);
  const [validated, setValidated] = useState(false);
  const { form, filteredArtworks, filteredGroupsRef, templatesRef, skuId } = useFrontContext();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!binding) return null;
  async function download() {
    if (!binding || busy) return;
    setBusy(true);
    setError("");
    setValidated(false);
    try {
      await form.validateFields();
      if ((skuId ?? undefined) !== binding.podSkuId) throw Error("商品规格已变化，请重新打开设计");
      const designs = filteredArtworks.map((artwork) => {
        const template = templatesRef?.current[artwork.id];
        const groups = filteredGroupsRef?.current[artwork.id];
        if (!template || !groups) throw Error("设计尚未加载");
        const answers = createCustomizationForm(groups, artwork).map((note) => {
          const write = note.write as Record<string, unknown> | undefined;
          const value: Record<string, string | number> = {};
          if (note.layer_type === "text" || note.layer_type === "paragraph") {
            const text = (write?.valueTextProperty as Record<string, unknown> | undefined)?.text;
            if (typeof text === "string") value.text = text;
          } else if (
            note.layer_type === "image" ||
            note.layer_type === "option" ||
            note.layer_type === "color"
          ) {
            if (typeof write?.id === "number") value.id = write.id;
            if (note.layer_type === "color" && typeof write?.color === "string")
              value.color = write.color;
          } else throw Error("交接暂不支持该定制字段");
          return { layerId: note.layer_id, layerType: note.layer_type, value };
        });
        return { artworkId: artwork.id, templateId: template.tid, answers };
      });
      const selection = { ...binding, designs };
      if (checkoutNative) {
        await checkoutNative(selection);
        return;
      }
      if (validateNative) {
        await validateNative(selection);
        setValidated(true);
        return;
      }
      const blob = new Blob([JSON.stringify(selection)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "pod-selection.json";
        anchor.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "请完成必填项后重试");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="my-4">
      <Button htmlType="button" loading={busy} onClick={download}>
        {checkoutNative
          ? "测试加入购物车"
          : validateNative
            ? "验证当前定制"
            : "导出定制选择（待验证）"}
      </Button>
      <p>
        {checkoutNative
          ? "仅隔离开发测试，无真实支付。"
          : validateNative
            ? "仅验证当前预览，不创建订单或打印文件。"
            : "仅保存本地定制选择文件；不能加购、生成订单或支付。"}
      </p>
      {validated && <Alert type="success" message="上一次定制验证通过；修改后请重新验证。" />}
      {error && <Alert type="error" message={error} />}
    </div>
  );
}
