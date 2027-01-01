const NS = "http://www.w3.org/2000/svg";
type Attributes = Record<string, string | number | boolean | null | undefined>;
export function svg<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Attributes = {},
  children: readonly Node[] = [],
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs))
    if (value !== undefined && value !== null) element.setAttribute(key, String(value));
  if (name === "text" || name === "tspan" || name === "textPath") element.style.whiteSpace = "pre";
  element.append(...children);
  return element;
}
export const urlRef = (id: string) => `url(#${id})`;
export const hrefRef = (id: string) => `#${id}`;
export function textNode(attrs: Attributes, text: string): SVGTextElement {
  const el = svg("text", attrs);
  el.textContent = text;
  return el;
}
