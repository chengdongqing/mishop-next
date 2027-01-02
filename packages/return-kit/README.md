# ReturnKit

Keep a list mounted while viewing one intercepted detail. React Activity hides the DOM and disconnects effects. Returning reconnects them with input, filters, pagination and scroll intact. Leaving the layout or opening a declared static action discards the list. Reloads have no retained state.

Use `"return-kit": "workspace:*"` or copy this directory and install with `pnpm add ./vendor/return-kit`. Compile the TSX source with the automatic JSX runtime. Provide React 19.2+ (19.x) and a matching renderer. Only the default Next App Router entry requires Next 16 and React DOM. Add `"return-kit"` to Next's `transpilePackages`. No CSS or app imports.

## Notes with Next

In the persistent list layout, provide a parallel @detail slot with a null default and intercepted (.)[slug] route. Keep the standalone detail route outside this layout. Open details with Link scroll={false} or router.push(url, { scroll: false }).

```tsx
import { ListDetailFlow, DetailReturnLink } from "return-kit";
export default function Layout({ children, detail }: import("return-kit/core").FlowProps) {
  return (
    <ListDetailFlow matchDetail="slug" staticActions={["new", "import"]} detail={detail}>
      {children}
    </ListDetailFlow>
  );
}
function NoteBack() {
  return <DetailReturnLink href="/notes">Notes</DetailReturnLink>;
}
```

Place NoteBack in the detail component (separate file for Next layouts). Plain clicks go back on interception. Direct visits use href. Modified clicks and canceled events retain Link behavior. Client forms can call the callback returned by useReturnToList("/notes").

## Tickets with another router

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
  return <button onClick={close}>Close</button>;
}
```

Pass a pathname without query/hash. Set intercepted only for navigation from the mounted list into the slot. Render direct details separately. Both entries export useListDetailScope and useRetainedDetail for checking provider presence and active retention.

FlowProps.matchDetail checks the final segment using numeric (default), uuid, slug (ASCII letters/digits separated by hyphens or underscores) or a client predicate (segment, pathname) => boolean. Exact staticActions take priority and show the slot without keeping the list. Unmatched paths show the list. scrollContainer accepts a stable outer element ref or CSS selector, defaulting to window. Restoration runs immediately and again on the next frame.
