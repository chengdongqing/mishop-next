import { createRoot } from "react-dom/client";
import { useState } from "react";
import { NextIntlClientProvider } from "next-intl";
import { createShopT } from "@/i18n/shop/messages";
import ImageCropper from "@/components/ui/image-cropper";
const t = createShopT("en");
function Demo() {
  const [result, setResult] = useState<{
    name: string;
    type: string;
    data: string;
  } | null>(null);
  return (
    <>
      <section id="avatar-editor" style={{ width: "min(100%,420px)" }}>
        {!result && (
          <ImageCropper
            t={t}
            onChange={(file) => {
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === "string") {
                  setResult({ name: file.name, type: file.type, data: reader.result });
                }
              };
              reader.readAsDataURL(file);
            }}
          />
        )}
      </section>
      <output id="result">{result ? JSON.stringify(result) : ""}</output>
    </>
  );
}
createRoot(document.getElementById("app")!).render(
  <NextIntlClientProvider locale="en" messages={{}}>
    <Demo />
  </NextIntlClientProvider>,
);
