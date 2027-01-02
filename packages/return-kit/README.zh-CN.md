# ReturnKit

从列表进入拦截详情时，React Activity 隐藏原 DOM 并暂停副作用。返回时重新连接副作用，保留筛选、分页、输入和滚动位置。离开布局、进入声明的静态动作或刷新页面会丢弃列表状态。

工作区使用 `"return-kit": "workspace:*"`，外部项目可复制目录后执行 `pnpm add ./vendor/return-kit`。构建器需支持 TSX 和自动 JSX 运行时。提供 React 19.2 以上的 19.x 和匹配的渲染器。默认入口另需 Next 16 App Router 和 React DOM，将 `"return-kit"` 加入 transpilePackages。核心入口无需 Next，无全局样式依赖。

## Next 笔记列表

列表布局下设置 @detail 并行槽、返回 null 的默认页和 (.)[slug] 拦截路由。独立详情放在列表布局外。打开详情时用 Link scroll={false} 或 router.push(url, { scroll: false })。

```tsx
import { ListDetailFlow, DetailReturnLink } from "return-kit";
export default function Layout({ children, detail }: import("return-kit/core").FlowProps) {
  return (
    <ListDetailFlow matchDetail="slug" staticActions={["new", "import"]} detail={detail}>
      {children}
    </ListDetailFlow>
  );
}
// 在独立的详情组件文件中使用
function NoteBack() {
  return <DetailReturnLink href="/notes">返回笔记</DetailReturnLink>;
}
```

拦截详情普通点击回退历史，直达详情沿用 href。保留修饰键及取消点击行为。客户端表单可调用 useReturnToList("/notes") 返回的函数。

## 其他路由的工单列表

```tsx
import { ActivityFlow, useReturnNavigation } from "return-kit/core";
function Tickets({
  pathname,
  intercepted,
  children,
  detail,
}: import("return-kit/core").FlowProps & { pathname: string; intercepted: boolean }) {
  return (
    <ActivityFlow
      pathname={pathname}
      intercepted={intercepted}
      matchDetail="uuid"
      scrollContainer="#pane"
      detail={detail}
    >
      {children}
    </ActivityFlow>
  );
}
function Close({ router }: { router: { back(): void; push(path: string): void } }) {
  const close = useReturnNavigation(router, "/tickets");
  return <button onClick={close}>关闭</button>;
}
```

传入不含查询和锚点的 pathname。仅从已挂载列表进入并行槽时设置 intercepted，直达详情单独渲染。两个入口均提供 useListDetailScope 和 useRetainedDetail，分别判断是否位于布局内、是否正保留列表。

FlowProps.matchDetail 匹配末段，默认 numeric，支持 uuid、slug（英文字母和数字，可用短横线或下划线分隔）或客户端函数 (segment, pathname) => boolean。staticActions 精确匹配优先，显示槽并卸载列表。未匹配时显示列表。scrollContainer 可传稳定外层元素的 ref 或 CSS 选择器，默认 window。返回时立即恢复滚动，下一帧再校正一次。
