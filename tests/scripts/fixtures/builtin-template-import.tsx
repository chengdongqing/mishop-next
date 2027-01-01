import { createRoot } from "react-dom/client";
import { useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { App, ConfigProvider } from "antd";
import ImportModal from "../../../src/customization/features/(admin)/(main)/artworks/import-modal";
import {
  darkOperationsAdminTheme,
  operationsAdminTheme,
} from "@pod/features/standalone/admin-theme";

function Demo() {
  const [open, setOpen] = useState(true);
  const [count, setCount] = useState(0);
  const [dark, setDark] = useState(false);
  return (
    <ConfigProvider theme={dark ? darkOperationsAdminTheme : operationsAdminTheme}>
      <App>
        <button onClick={() => setOpen(true)}>Open import</button>
        <button
          onClick={() => {
            document.documentElement.dataset.mishopAdminTheme = dark ? "light" : "dark";
            setDark(!dark);
          }}
        >
          Change theme
        </button>
        <output id="imports">{count}</output>
        <ImportModal
          open={open}
          onCancel={() => setOpen(false)}
          onImported={() => setCount((n) => n + 1)}
        />
      </App>
    </ConfigProvider>
  );
}
createRoot(document.getElementById("app")!).render(
  <NextIntlClientProvider locale="zh-CN" messages={{}}>
    <Demo />
  </NextIntlClientProvider>,
);
