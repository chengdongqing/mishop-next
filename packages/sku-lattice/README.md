# SkuLattice

[中文](./README.zh-CN.md)

A headless TypeScript selector for ordered attributes. Copy this folder into a workspace and add `"sku-lattice": "workspace:*"`, or run `npm install /absolute/path/to/sku-lattice` in a consumer. This private package exports ESM TypeScript source. Use a bundler that transpiles dependencies (Next.js users should add `sku-lattice` to `transpilePackages`) and an ES2023 runtime with Array.toSorted.

The root export has no runtime dependencies. Extend `Variant` and pass a deterministic tie-breaker to `createSelector`. Its return type is `Selector<T>`. Example for a workshop schedule:

```ts
import { createSelector, type Variant } from "sku-lattice";

type Session = Variant & { id: string };
const sessions: Session[] = ["Mon", "Tue"].map((id) => ({
  id,
  stocks: id === "Mon" ? 5 : 0,
  attributes: [{ name: "day", value: id }],
}));
const picker = createSelector<Session>((a, b) => a.id.localeCompare(b.id));
const first = picker.defaultSku(sessions);
if (first) {
  const days = picker.variantOptions(sessions, first);
  const next = picker.selectVariant(sessions, first, "day", "Tue");
  console.log(days[0]?.soldOut, next.id);
}
```

Use consistent axis order and canonical names. Positive stock wins, then the number of retained child values on a switch, then your comparator. Empty lists have no default. Parent choices restrict visible values in input order. Missing combinations are in `unavailable`, while `soldOut` values remain selectable.

For React 19+ install React separately and import `useSkuSelection` from `sku-lattice/react`. Inside a component call `useSkuSelection(picker, sessions, "Tue", requestKey)`. IDs must be unique strings or numbers. Use a new string key per request to override a manual choice. Render `categories` and call `switchSku(name, value)` to update `activeSku`.
