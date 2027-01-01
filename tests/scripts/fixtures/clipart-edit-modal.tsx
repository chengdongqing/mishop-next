import { createRoot } from "react-dom/client";
import { useLayoutEffect, useState } from "react";
import { ConfigProvider, App } from "antd";
import {
  operationsAdminTheme,
  darkOperationsAdminTheme,
  artworkEditorTheme,
  darkArtworkEditorTheme,
} from "@pod/features/standalone/admin-theme";
import { NextIntlClientProvider } from "next-intl";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import ClipartFormModal from "../../../src/customization/features/(admin)/artwork-editor/layers/resource-edits/clipart-form";
import FontFormModal from "../../../src/customization/features/(admin)/artwork-editor/layers/resource-edits/font-form";
import ColorFormModal from "../../../src/customization/features/(admin)/artwork-editor/layers/resource-edits/color-form";
import MulticolorFormModal from "../../../src/customization/features/(admin)/artwork-editor/layers/resource-edits/multicolor-form";
import OptionFormModal from "../../../src/customization/features/(admin)/artwork-editor/layers/resource-edits/additional-option-form";
import ProductFormModal from "../../../src/customization/features/(admin)/artwork-editor/layers/resource-edits/additional-product-form";
import MapFormModal from "../../../src/customization/features/(admin)/artwork-editor/layers/resource-edits/map-styles-form";
import ClipartsPage from "@pod/features/(admin)/(main)/cliparts";
import FontsPage from "@pod/features/(admin)/(main)/fonts";
import ColorsPage from "@pod/features/(admin)/(main)/colors";
import MulticolorsPage from "@pod/features/(admin)/(main)/multicolors";
import OptionsPage from "@pod/features/(admin)/(main)/additional-options";
import ProductsPage from "@pod/features/(admin)/(main)/additional-products";
import MapsPage from "@pod/features/(admin)/(main)/map-styles";
import FontUploadPage from "@pod/features/(admin)/(main)/font-upload";
import { LazyContainer } from "@pod/components/LazyContainer/LazyContainer";
dayjs.extend(relativeTime); // Same initialization as the real customization route provider.
const modes = {
  clipart: ClipartFormModal,
  font: FontFormModal,
  color: ColorFormModal,
  multicolor: MulticolorFormModal,
  option: OptionFormModal,
  product: ProductFormModal,
  map: MapFormModal,
};
const pages = {
  clipart: ClipartsPage,
  font: FontsPage,
  color: ColorsPage,
  multicolor: MulticolorsPage,
  option: OptionsPage,
  product: ProductsPage,
  map: MapsPage,
  upload: FontUploadPage,
};
function Demo() {
  const mainPage = new URLSearchParams(location.search).get("view") === "page";
  const Page =
    pages[(new URLSearchParams(location.search).get("kind") ?? "clipart") as keyof typeof pages];
  const Modal =
    modes[(new URLSearchParams(location.search).get("kind") ?? "clipart") as keyof typeof modes];
  const [id, setId] = useState<number | null>(42),
    [open, setOpen] = useState(false),
    [dark, setDark] = useState(true);
  useLayoutEffect(() => {
    document.documentElement.dataset.mishopAdminTheme = dark ? "dark" : "light";
    document.documentElement.dataset.mishopAdminScope = "admin";
  }, [dark]);
  return (
    <ConfigProvider
      theme={
        mainPage
          ? dark
            ? darkOperationsAdminTheme
            : operationsAdminTheme
          : dark
            ? darkArtworkEditorTheme
            : artworkEditorTheme
      }
    >
      <App>
        {mainPage ? (
          <div data-admin-layout>
            <main data-admin-main className="pod-native min-w-0">
              <Page />
            </main>
          </div>
        ) : (
          <>
            <button
              id="edit"
              onClick={() => {
                setId(42);
                setOpen(true);
              }}
            >
              Edit clipart
            </button>
            <button
              id="create"
              onClick={() => {
                setId(null);
                setOpen(true);
              }}
            >
              Create clipart
            </button>
            <LazyContainer open={open}>
              <Modal id={id} onCancel={() => setOpen(false)} onChange={() => setOpen(false)} />
            </LazyContainer>
          </>
        )}
        <button id="theme" onClick={() => setDark(!dark)}>
          Theme
        </button>
      </App>
    </ConfigProvider>
  );
}
createRoot(document.getElementById("app")!).render(
  <NextIntlClientProvider locale="en" messages={{}}>
    <Demo />
  </NextIntlClientProvider>,
);
