/** Visual style is independent of the light/dark appearance preference. */
export type VisualStyle = "classic" | "glass";

const preferenceKey = "mishop.visual-style";
const previewKey = "mishop.visual-preview";

export const VISUAL_PREVIEW_BOOTSTRAP = `(function(){try{var p="${preferenceKey}",k="${previewKey}",v=new URLSearchParams(location.search).get("ui"),mode=v==="glass"||v==="classic"?v:localStorage.getItem(p)||sessionStorage.getItem(k);if(mode==="glass"||mode==="classic")localStorage.setItem(p,mode);sessionStorage.removeItem(k);if(mode==="glass")document.documentElement.dataset.mishopVisualPreview="glass";else delete document.documentElement.dataset.mishopVisualPreview;if(v==="glass"||v==="classic"){var u=new URL(location.href);u.searchParams.delete("ui");history.replaceState(history.state,"",u)}}catch(e){}})()`;

export function getVisualStyle(): VisualStyle {
  return typeof document !== "undefined" &&
    document.documentElement.dataset.mishopVisualPreview === "glass"
    ? "glass"
    : "classic";
}

export function getDefaultVisualStyle(): VisualStyle {
  return "classic";
}

function applyVisualStyle(style: VisualStyle) {
  if (style === "glass") document.documentElement.dataset.mishopVisualPreview = "glass";
  else delete document.documentElement.dataset.mishopVisualPreview;
}

export function setVisualStyle(style: VisualStyle) {
  applyVisualStyle(style);
  try {
    localStorage.setItem(preferenceKey, style);
    sessionStorage.removeItem(previewKey);
    const url = new URL(window.location.href);
    if (url.searchParams.get("ui") === "glass" || url.searchParams.get("ui") === "classic") {
      url.searchParams.delete("ui");
      window.history.replaceState(window.history.state, "", url);
    }
  } catch {
    // The visible preference still works when browser storage is unavailable.
  }
}

export function subscribeVisualStyle(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-mishop-visual-preview"],
  });
  const sync = (event: StorageEvent) => {
    if (event.key !== preferenceKey) return;
    applyVisualStyle(event.newValue === "glass" ? "glass" : "classic");
  };
  window.addEventListener("storage", sync);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", sync);
  };
}
