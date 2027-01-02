import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";
import { Swatch } from "./MaterialSwatch";
import { newMaterial, defaultLight } from "@pod/utils/artwork/material";
it("uses a full square material canvas instead of a text sample", () => {
  const html = renderToStaticMarkup(
    <Swatch effect={newMaterial("custom")} light={defaultLight} height={60} />,
  );
  expect(html).toContain("aspect-ratio:1 / 1");
  expect(html).toContain("data-material-swatch");
  expect(html).not.toContain("Aa");
});
