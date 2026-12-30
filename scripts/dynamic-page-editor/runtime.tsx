import { allowedDynamicMediaAttribute } from "../../src/modules/admin/dynamic-page/media-policy";
import React, { useLayoutEffect } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
const host = document.getElementById("story")!;
const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
const pending = host.querySelector("template[shadowrootmode]");
if (pending instanceof HTMLTemplateElement) shadow.append(pending.content.cloneNode(true));
const style =
  shadow.querySelector<HTMLStyleElement>("[data-story-style]") ?? document.createElement("style");
const mount =
  shadow.querySelector<HTMLDivElement>("[data-story-mount]") ?? document.createElement("div");
if (!style.isConnected) shadow.append(style);
if (!mount.isConnected) shadow.append(mount);
let root: Root | undefined;
function cleanMarkup(markup: string) {
  const template = document.createElement("template");
  template.innerHTML = markup;
  template.content
    .querySelectorAll("script,iframe,object,embed,base,meta,link,template,audio")
    .forEach((node) => node.remove());
  template.content.querySelectorAll("*").forEach((node) => {
    for (const attr of Array.from(node.attributes))
      if (
        /^on/i.test(attr.name) ||
        /javascript\s*:/i.test(attr.value) ||
        !allowedDynamicMediaAttribute(
          node.tagName.toLowerCase(),
          attr.name.toLowerCase(),
          attr.value,
        )
      )
        node.removeAttribute(attr.name);
  });
  return template.content;
}
function snapshot(token: string) {
  if (!token) return;
  const template = document.createElement("template");
  template.content.append(cleanMarkup(mount.innerHTML));
  const html = template.innerHTML;
  if (html.length <= 100000)
    window.parent.postMessage({ type: "mishop-dynamic-rendered", token, html }, "*");
}
function Capture({ Story, token }: { Story: React.ComponentType; token: string }) {
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => snapshot(token));
    return () => cancelAnimationFrame(frame);
  }, [token]);
  return <Story />;
}
Object.assign(window, {
  React,
  renderStory: (Story: React.ComponentType, css: string, token = "", hydrate = false) => {
    style.textContent = css;
    if (hydrate && mount.hasChildNodes())
      root = hydrateRoot(mount, <Capture Story={Story} token={token} />);
    else {
      root = createRoot(mount);
      root.render(<Capture Story={Story} token={token} />);
    }
  },
  renderStoryHtml: (html: string, css: string) => {
    style.textContent = css;
    mount.replaceChildren(cleanMarkup(html));
  },
});
window.addEventListener("pagehide", () => root?.unmount(), { once: true });
