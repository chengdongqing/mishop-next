// @vitest-environment jsdom
import { act, useEffect, useState, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { DetailReturnLink, ListDetailFlow, useReturnToList } from "./index";

const mocks = vi.hoisted(() => ({
  slot: null as string | null,
  pathname: "/list",
  router: { back: vi.fn(), push: vi.fn() },
}));

vi.mock("next/navigation", () => ({
  useSelectedLayoutSegment: () => mocks.slot,
  usePathname: () => mocks.pathname,
  useRouter: () => mocks.router,
}));
vi.mock("next/link", () => ({
  default: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));

let x = 0;
let y = 0;
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  mocks.slot = null;
  mocks.pathname = "/list";
  x = 0;
  y = 0;
  vi.spyOn(window, "scrollX", "get").mockImplementation(() => x);
  vi.spyOn(window, "scrollY", "get").mockImplementation(() => y);
  vi.spyOn(window, "scrollTo").mockImplementation((value: ScrollToOptions | number) => {
    if (typeof value === "number") return;
    x = value.left ?? 0;
    y = value.top ?? 0;
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("saves pre-navigation scroll, preserves the original list and unmounts the detail on return", async () => {
  const detailCleanup = vi.fn();
  function List() {
    const [page, setPage] = useState(3);
    return (
      <div data-testid="list">
        <button onClick={() => setPage(4)}>{page}</button>
        <input defaultValue="original search" />
      </div>
    );
  }
  function Detail() {
    useEffect(() => detailCleanup, []);
    return <DetailReturnLink href="/list">Return</DetailReturnLink>;
  }
  const render = () =>
    act(async () =>
      root.render(
        <ListDetailFlow detail={<Detail />}>
          <List />
        </ListDetailFlow>,
      ),
    );

  await render();
  const list = host.querySelector<HTMLElement>('[data-testid="list"]')!;
  const input = list.querySelector("input")!;
  input.value = "unsaved query";
  x = 17;
  y = 740;
  await act(async () => list.querySelector("button")!.click());

  // The viewport has already been shortened before the Activity unmounts
  // its layout effects; cleanup-time capture would mistakenly remember zero.
  x = 0;
  y = 0;
  mocks.slot = "123";
  mocks.pathname = "/list/123";
  await render();
  expect(list.style.display).toBe("none");
  expect(y).toBe(0);

  y = 175;
  window.dispatchEvent(new Event("scroll"));
  await act(async () => host.querySelector("a")!.click());
  expect(mocks.router.back).toHaveBeenCalledTimes(1);
  mocks.slot = null;
  mocks.pathname = "/list";
  await render();

  expect(host.querySelector('[data-testid="list"]')).toBe(list);
  expect(list.style.display).not.toBe("none");
  expect(input.value).toBe("unsaved query");
  expect(list.querySelector("button")?.textContent).toBe("4");
  expect({ x, y }).toEqual({ x: 17, y: 740 });
  expect(host.querySelector("a")).toBeNull();
  expect(detailCleanup).toHaveBeenCalledTimes(1);
});

it.each(["new", "pay"])(
  "does not retain static %s actions or navigate backwards from their direct URLs",
  async (action) => {
    const render = () =>
      act(async () =>
        root.render(
          <ListDetailFlow
            staticActions={[action]}
            detail={<DetailReturnLink href="/list">Return</DetailReturnLink>}
          >
            <div data-testid="list">List</div>
          </ListDetailFlow>,
        ),
      );
    await render();
    mocks.slot = action;
    mocks.pathname = `/list/${action}`;
    await render();
    expect(host.querySelector('[data-testid="list"]')).toBeNull();
    expect(host.querySelector("a")?.getAttribute("href")).toBe("/list");
    expect(mocks.router.back).not.toHaveBeenCalled();
    mocks.slot = null;
    mocks.pathname = "/list";
    await render();
    expect(host.querySelector('[data-testid="list"]')).not.toBeNull();
    expect(host.querySelector("a")).toBeNull();
  },
);

it("recognizes sibling-resource interceptions by the final numeric URL segment", async () => {
  const render = () =>
    act(async () =>
      root.render(
        <ListDetailFlow
          detail={<DetailReturnLink href="/orders">Return to source</DetailReturnLink>}
        >
          <section data-testid="source">After-sales list</section>
        </ListDetailFlow>,
      ),
    );
  await render();
  mocks.slot = "orders";
  mocks.pathname = "/orders/43";
  await render();
  expect(host.querySelector<HTMLElement>('[data-testid="source"]')?.style.display).toBe("none");
  expect(host.querySelector("a")?.textContent).toBe("Return to source");
  mocks.slot = null;
  mocks.pathname = "/after-sales";
  await render();
  expect(host.querySelector<HTMLElement>('[data-testid="source"]')?.style.display).not.toBe("none");
  expect(host.querySelector("a")).toBeNull();
});

it.each([
  ["slug", "night-sky"],
  ["uuid", "12345678-1234-1234-1234-123456789abc"],
] as const)("retains %s details only on interception", async (matchDetail, id) => {
  mocks.pathname = "/notes/" + id;
  const render = () =>
    act(async () =>
      root.render(
        <ListDetailFlow matchDetail={matchDetail} staticActions={["import"]} detail={<b>detail</b>}>
          <main>list</main>
        </ListDetailFlow>,
      ),
    );
  await render();
  expect(host.querySelector("b")).toBeNull();
  mocks.slot = id;
  await render();
  expect(host.querySelector("main")?.style.display).toBe("none");
  mocks.pathname = "/notes/import";
  await render();
  expect(host.querySelector("main")).toBeNull();
  expect(host.querySelector("b")).toBeTruthy();
});

it("restores a panel after competing scroll in the navigation frame", async () => {
  host.id = "panel";
  const scrollTo = vi.fn();
  host.scrollTo = scrollTo;
  host.scrollTop = 321;
  const render = () =>
    act(async () =>
      root.render(
        <ListDetailFlow scrollContainer="#panel" detail="detail">
          list
        </ListDetailFlow>,
      ),
    );
  await render();
  mocks.slot = "42";
  mocks.pathname = "/notes/42";
  await render();
  expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: 0 }));
  const frame = vi.fn();
  vi.stubGlobal("requestAnimationFrame", frame);
  mocks.slot = null;
  mocks.pathname = "/notes";
  await render();
  scrollTo.mockClear();
  frame.mock.calls[0][0]();
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 321 }));
});

it("uses the direct fallback and respects modified or canceled intercepted clicks", async () => {
  function Actions() {
    const close = useReturnToList("/notes");
    return (
      <>
        <button onClick={close}>Close</button>
        <DetailReturnLink
          href="#notes"
          onClick={(event) => {
            if (event.altKey) event.preventDefault();
          }}
        >
          Notes
        </DetailReturnLink>
      </>
    );
  }
  await act(async () => root.render(<Actions />));
  host.querySelector("button")!.click();
  expect(mocks.router.push).toHaveBeenCalledWith("/notes");
  mocks.slot = "hello";
  mocks.pathname = "/notes/hello";
  await act(async () =>
    root.render(
      <ListDetailFlow matchDetail={(segment) => segment === "hello"} detail={<Actions />}>
        List
      </ListDetailFlow>,
    ),
  );
  for (const options of [
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true },
    { altKey: true },
    { button: 1 },
  ]) {
    host
      .querySelector("a")!
      .dispatchEvent(new MouseEvent("click", { ...options, bubbles: true, cancelable: true }));
  }
  expect(mocks.router.back).not.toHaveBeenCalled();
  host.querySelector("button")!.click();
  expect(mocks.router.back).toHaveBeenCalledTimes(1);
});
