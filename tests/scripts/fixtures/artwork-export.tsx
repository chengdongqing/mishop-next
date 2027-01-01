import { createRoot } from "react-dom/client";
import { useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { App, ConfigProvider } from "antd";
import ArtworkCard from "../../../src/customization/features/(admin)/(main)/artworks/artwork-card";
import { AdminSessionProvider } from "@pod/contexts/admin-session";
import type { IBasicArtwork } from "@pod/types/artwork";
const artwork: IBasicArtwork = {
  id: 42,
  name: "临时设计 / 夏天: 🎉.zip",
  preview_image: "",
  status: "0",
  publish: false,
  type: "image",
  update: false,
  width: 500,
  high: 300,
  style: "PNG-RGB",
};
function Demo() {
  const [previews, setPreviews] = useState(0);
  const [name, setName] = useState(artwork.name);
  return (
    <ConfigProvider>
      <App>
        <AdminSessionProvider session={{ authenticated: true, configured: true, scope: "admin" }}>
          <section style={{ width: 310 }}>
            <ArtworkCard
              artwork={{ ...artwork, name }}
              viewMode="grid"
              onPreview={() => setPreviews((n) => n + 1)}
              onRefresh={() => {}}
            />
          </section>
          <button onClick={() => setName("最新未保存 名称 🎉")}>Rename locally</button>
          <output id="previews">{previews}</output>
        </AdminSessionProvider>
      </App>
    </ConfigProvider>
  );
}
createRoot(document.getElementById("app")!).render(
  <NextIntlClientProvider locale="en" messages={{}}>
    <Demo />
  </NextIntlClientProvider>,
);
