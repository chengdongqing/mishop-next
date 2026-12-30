import React from "react";
import { hydrateRoot } from "react-dom/client";
import DynamicProductShadow from "../../src/app/[locale]/products/[id]/(details)/dynamic-product-shadow";
declare const ACTUAL_STORY:
  | undefined
  | { html: string; css: string; version: string; moduleUrl: string };
const story = ACTUAL_STORY ?? {
  html: '<section><h1>Shadow story</h1><button>Count 0</button><div style="height:1400px">Flow</div></section>',
  css: "h1 { color: rgb(12, 34, 56) }",
  version: "synthetic-react",
  moduleUrl: "/story.js",
};
const html = {
  html: '<h1>Static HTML</h1><div style="height:1500px">HTML flow</div>',
  css: "h1 {color:rgb(22, 44, 66)}",
  version: "synthetic-html",
};
const app = hydrateRoot(
  document.getElementById("app")!,
  <DynamicProductShadow key={story.version} story={story} />,
);
Object.assign(window, {
  openHtml: () => app.render(<DynamicProductShadow key={html.version} story={html} />),
});
