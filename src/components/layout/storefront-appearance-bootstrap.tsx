import { grayscaleAt, type StorefrontAppearance } from "@/modules/storefront/appearance-model";

/** ISR pages can outlive a scheduled boundary. Re-evaluate before hydration. */
export function appearanceAttribute(appearance: StorefrontAppearance) {
  return grayscaleAt(appearance, Date.now()) ? "" : undefined;
}
export function StorefrontAppearanceBootstrap({
  appearance,
}: {
  appearance: StorefrontAppearance;
}) {
  const { mode, startsAt, endsAt } = appearance;
  const script = `(()=>{const mode=${JSON.stringify(mode)},start=${JSON.stringify(startsAt)},end=${JSON.stringify(endsAt)},now=Date.now();document.documentElement.toggleAttribute("data-storefront-grayscale",mode==="on"||(mode==="scheduled"&&now>=start&&now<end))})()`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
