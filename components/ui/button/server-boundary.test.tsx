import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import Button, { ButtonLink } from "./index";
// The shared barrel has client-only AntD customization icons. Its import in
// a React server component crashes createContext at evaluation, not typecheck.
vi.mock("@/components/icons", () => {
  throw new Error("Client-only icon barrel imported into server-compatible button");
});
it("renders payment success link and loading SVG without initializing customization icons", () => {
  expect(renderToStaticMarkup(<ButtonLink href="/orders/fixture">Order</ButtonLink>)).toContain(
    'href="/orders/fixture"',
  );
  expect(renderToStaticMarkup(<Button loading>Loading</Button>)).toContain("<svg");
});
