# SkuLattice

[English](./README.md)

按属性顺序级联的无界面 TypeScript 选择器。把目录复制到工作区并声明 `"sku-lattice": "workspace:*"`，或在消费项目运行 `npm install /绝对路径/sku-lattice`。私有包直接导出 ESM TypeScript 源码，构建器需支持转译依赖（Next.js 在 `transpilePackages` 加入 `sku-lattice`），运行环境需支持 ES2023 的 Array.toSorted。

根入口无运行时依赖。扩展 `Variant`，将稳定的决胜比较器传给 `createSelector`，返回类型为 `Selector<T>`。以下示例用于选择工作坊场次。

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

使用统一的属性顺序和规范名称。正库存优先，切换时再比较保留的下级属性数量，最后使用传入的比较器。空列表没有默认项。父级选择限制可见值，展示顺序跟随输入。不存在的组合归入 `unavailable`，售罄值归入 `soldOut`，仍可选择。

React 项目另装 React 19+，从 `sku-lattice/react` 导入 `useSkuSelection`，组件内调用 `useSkuSelection(picker, sessions, "Tue", requestKey)`。使用唯一的字符串或数字 ID。每次新请求使用新的字符串键以重置手选状态。用 `categories` 渲染选项，调用 `switchSku(name, value)` 更新 `activeSku`。
