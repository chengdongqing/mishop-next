"use client";

import { createCache, extractStyle, StyleProvider } from "@ant-design/cssinjs";
import { useServerInsertedHTML } from "next/navigation";
import { useState, type PropsWithChildren } from "react";

/** App Router streaming SSR registry for the existing Ant Design v5 engine.
 * A render-local cache collects styles from the actual themed controls. The
 * server flushes new CSS before their HTML instead of waiting for hydration. */
export default function AdminAntdStyleRegistry({ children }: PropsWithChildren) {
  const [cache] = useState(createCache);
  useServerInsertedHTML(() => {
    const css = extractStyle(cache, { once: true, plain: true });
    // cssinjs emits this metadata marker even when no new rules remain.
    if (!css || css.trim() === '.data-ant-cssinjs-cache-path{content:"";}') return null;
    return (
      <style
        data-admin-antd-ssr=""
        data-rc-order="prepend"
        data-rc-priority="-1000"
        dangerouslySetInnerHTML={{ __html: css }}
      />
    );
  });
  return <StyleProvider cache={cache}>{children}</StyleProvider>;
}
