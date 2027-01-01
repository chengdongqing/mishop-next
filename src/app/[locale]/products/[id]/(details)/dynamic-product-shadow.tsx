"use client";
import * as React from "react";
import { createRoot, type Root } from "react-dom/client";
import type { PublicDynamicStory } from "@/modules/admin/dynamic-page/public-story";

// Inputs are pre-sanitized on the server; this is a declarative Shadow DOM
// SSR fragment. React does not own its contents; the separate story root does.
function template(story: PublicDynamicStory) {
  return (
    '<template shadowrootmode="open"><style data-story-style>' +
    story.css.replace(/<(?=\/style)/gi, "\\3c ") +
    "</style><div data-story-mount>" +
    story.html +
    "</div></template>"
  );
}

/** Trusted administrator authored JavaScript runs in the browser, not Node.
 * Shadow DOM isolates visual styles, not script privileges. */
export default function DynamicProductShadow({ story }: { story: PublicDynamicStory }) {
  const host = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const shadow = element.shadowRoot ?? element.attachShadow({ mode: "open" });
    const inert = element.querySelector<HTMLTemplateElement>("template[shadowrootmode]");
    if (!shadow.querySelector("[data-story-mount]") && inert)
      shadow.append(inert.content.cloneNode(true));
    inert?.remove();
    const mount = shadow.querySelector<HTMLElement>("[data-story-mount]");
    if (!mount || !story.moduleUrl) return;
    let active = true;
    let root: Root | undefined;
    // Native module import from a fixed content-addressed same-origin route.
    // No global React mutation and no dynamic code evaluation primitive.
    void import(/* webpackIgnore: true */ /* turbopackIgnore: true */ story.moduleUrl)
      .then((module: { default: (react: typeof React) => React.ComponentType }) => {
        if (!active) return;
        const Component = module.default(React);
        if (typeof Component !== "function") return;
        const view = React.createElement(Component);
        // Snapshot is captured from browser DOM, not React's server renderer.
        // React must own a new root rather than hydrating its serialized style
        // attributes and media properties. Existing SSR content remains visible
        // until the first React commit replaces it.
        root = createRoot(mount);
        root.render(view);
      })
      .catch((error) => console.error("Dynamic product presentation could not initialize", error));
    return () => {
      active = false;
      if (root) {
        const release = root;
        queueMicrotask(() => release.unmount());
      }
    };
  }, [story.moduleUrl]);
  return (
    <div
      ref={host}
      data-dynamic-product-shadow=""
      suppressHydrationWarning
      className="block w-full"
      dangerouslySetInnerHTML={{ __html: template(story) }}
    />
  );
}
