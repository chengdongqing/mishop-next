import { parseFragment, serialize, type DefaultTreeAdapterTypes } from "parse5";
import { allowedDynamicMediaAttribute, allowedDynamicCss } from "./media-policy";

const htmlTags = new Set(
  "a abbr article aside b blockquote br button caption code col colgroup dd del details div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i img input label li main mark nav ol option p picture pre q s section select small source span strong sub summary sup table tbody td textarea tfoot th thead time tr u ul video".split(
    " ",
  ),
);
const svgTags = new Set(
  "svg g path rect circle ellipse line polyline polygon defs lineargradient radialgradient stop clippath mask title desc use".split(
    " ",
  ),
);
const attributes = new Set(
  "id class style title role lang dir hidden tabindex alt width height src poster autoplay muted loop playsinline preload controls loading decoding draggable referrerpolicy type value checked disabled selected multiple name placeholder for rows cols min max step colspan rowspan scope datetime open href rel target viewbox fill fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-opacity fill-opacity opacity d x y x1 x2 y1 y2 cx cy r rx ry points transform preserveaspectratio gradientunits gradienttransform offset stop-color stop-opacity clip-path mask focusable".split(
    " ",
  ),
);
const htmlNamespace = "http://www.w3.org/1999/xhtml";
const svgNamespace = "http://www.w3.org/2000/svg";

/** Server-only inert parse and allowlist. Never parse through a browser DOM or
 * execute author code. Used before embedding any snapshot in the host page.
 * Script execution is a separate trusted-admin module path, not markup. */
export function sanitizePublicSnapshot(input: string) {
  const fragment = parseFragment(input, { scriptingEnabled: false });
  function clean(parent: DefaultTreeAdapterTypes.ParentNode) {
    parent.childNodes = parent.childNodes.filter((node) => {
      if (node.nodeName === "#text") return true;
      if (!("tagName" in node)) return false;
      const tag = node.tagName.toLowerCase();
      // TSX templates can own a stylesheet inside the snapshot. Keep it in
      // cascade order until React replaces the mount with the interactive view.
      if (node.namespaceURI === htmlNamespace && tag === "style") {
        const css = node.childNodes.map((child) => ("value" in child ? child.value : "")).join("");
        node.attrs = node.attrs.filter((attr) => attr.name === "media");
        return !/@import|expression\s*\(|<\/style/i.test(css) && allowedDynamicCss(css);
      }
      if (
        !(node.namespaceURI === htmlNamespace && htmlTags.has(tag)) &&
        !(node.namespaceURI === svgNamespace && svgTags.has(tag))
      )
        return false;
      node.attrs = node.attrs.filter((attr) => {
        const name = attr.name.toLowerCase();
        if (
          attr.namespace ||
          !(
            attributes.has(name) ||
            /^aria-[a-z0-9-]+$/.test(name) ||
            /^data-[a-z0-9-]+$/.test(name)
          ) ||
          !allowedDynamicMediaAttribute(tag, name, attr.value)
        )
          return false;
        if (
          name === "style" &&
          (!allowedDynamicCss(attr.value) || /@import|expression\s*\(/i.test(attr.value))
        )
          return false;
        if (name === "href" && !/^#[a-z0-9_.:-]*$/i.test(attr.value)) return false;
        if (name === "target" || (name === "name" && tag === "a")) return false;
        if (
          name === "type" &&
          tag === "input" &&
          !/^(?:text|number|range|checkbox|radio|button|color|search)$/i.test(attr.value)
        )
          return false;
        return true;
      });
      clean(node);
      return true;
    });
  }
  clean(fragment);
  return serialize(fragment);
}
