import scoped from "./styles.module.css";

const layoutGrid = "grid gap-4";
const flexRow = "flex min-w-0 flex-wrap items-center gap-3";
const navigation =
  "flex items-center justify-between gap-3 border-b border-[var(--sk-border)] bg-[var(--sk-bg)] px-[max(16px,calc((100%_-_1226px)/2))] py-3";
const styles = {
  contentOnly: scoped.contentOnly,
  inner: scoped.inner,
  zh: scoped.zh,
  tw: scoped.tw,
  en: scoped.en,
  ar: scoped.ar,
  skeleton: scoped.skeleton + " min-w-0",
  content: scoped.content + " mx-auto grid w-[min(calc(100%_-_32px),1226px)] min-w-0 gap-4 py-5",
  block: scoped.block + " block max-w-full shrink-0 rounded-[6px] bg-[var(--sk-block)]",
  card: "grid min-w-0 content-start gap-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)] p-5 [@media(max-width:520px)]:p-3",
  inline: flexRow,
  identity: flexRow + " [&>div]:grid [&>div]:min-w-0 [&>div]:flex-1 [&>div]:gap-2.5",
  spacer: "flex-1",
  field: "grid min-w-0 content-start gap-3",
  equalCols: layoutGrid + " grid-cols-2 [@media(max-width:900px)]:grid-cols-1",
  reviewCols:
    layoutGrid + " grid-cols-[minmax(0,2fr)_minmax(0,1fr)] [@media(max-width:900px)]:grid-cols-1",
  hero:
    layoutGrid +
    " grid-cols-[minmax(130px,20%)_minmax(0,1fr)] [@media(max-width:900px)]:grid-cols-1",
  userLayout:
    layoutGrid +
    " grid-cols-[minmax(130px,20%)_minmax(0,1fr)] [@media(max-width:900px)]:grid-cols-1 [@media(max-width:900px)]:[&>aside]:hidden",
  productGrid: layoutGrid + " grid-cols-4 [@media(max-width:900px)]:grid-cols-2",
  videoGrid:
    scoped.singleColumnOnMobile +
    " " +
    layoutGrid +
    " grid-cols-2 [@media(max-width:620px)]:grid-cols-1",
  addressGrid:
    scoped.singleColumnOnMobile +
    " " +
    layoutGrid +
    " grid-cols-3 [@media(max-width:900px)]:grid-cols-2",
  image: "aspect-square w-full",
  wideImage: "aspect-[5/3] w-full",
  productImage: "aspect-square w-full",
  heroImage: "aspect-[3/1] min-h-40 w-full",
  thumb: scoped.thumb + " size-[74px]",
  productRow:
    scoped.productRow +
    " grid min-h-[100px] grid-cols-[74px_minmax(0,1.6fr)_0.5fr_0.7fr_0.5fr] items-center gap-4 border-b border-[var(--sk-border)] [&>div]:grid [&>div]:gap-2.5 [@media(max-width:520px)]:grid-cols-[52px_minmax(0,1fr)_60px] [@media(max-width:520px)]:gap-2",
  summary: "grid w-[min(250px,100%)] gap-2.5",
  roundIcon: "size-[52px] rounded-full",
  profileAvatar: "size-[100px] rounded-full",
  accountRow: "flex min-h-[66px] items-center gap-3.5 border-b border-[var(--sk-border)]",
  paper: "mx-auto grid w-[min(100%,860px)] gap-[18px] bg-[var(--sk-bg)] p-8",
  topNav: navigation + " min-h-10",
  header: scoped.header + " " + navigation + " min-h-[92px]",
};
export type ShopSkeletonVariant =
  | "neutral"
  | "home"
  | "search"
  | "search-results"
  | "filters"
  | "cart"
  | "checkout"
  | "payment"
  | "success"
  | "product"
  | "introduction"
  | "specifications"
  | "reviews"
  | "review-list"
  | "videos"
  | "orders"
  | "order-list"
  | "order-detail"
  | "addresses"
  | "favorites"
  | "user"
  | "account"
  | "account-profile"
  | "account-devices"
  | "account-privacy"
  | "document"
  | "customize";
function Bar({ w = "65%", h = 14 }: { w?: string; h?: number }) {
  return <span className={styles.block} style={{ inlineSize: w, blockSize: h }} />;
}
function Bars({ count = 4 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Bar key={i} w={["85%", "96%", "72%", "58%"][i % 4]} />
      ))}
    </>
  );
}
function Tile({ wide = false }: { wide?: boolean }) {
  return (
    <div className={styles.card}>
      <div className={`${styles.block} ${wide ? styles.wideImage : styles.image}`} />
      <Bar w="74%" h={18} />
      <Bar w="46%" />
    </div>
  );
}
function Tiles({ count = 8, wide = false }: { count?: number; wide?: boolean }) {
  return (
    <div className={wide ? styles.videoGrid : styles.productGrid}>
      {Array.from({ length: count }, (_, i) => (
        <Tile key={i} wide={wide} />
      ))}
    </div>
  );
}
function Header() {
  return (
    <>
      <div className={styles.topNav}>
        <Bar w="35%" />
        <Bar w="22%" />
      </div>
      <div className={styles.header}>
        <Bar w="50px" h={50} />
        <Bar w="48%" h={24} />
        <Bar w="200px" h={42} />
      </div>
    </>
  );
}
function Filters() {
  return (
    <div className={styles.card}>
      <Bar w="160px" />
      {Array.from({ length: 3 }, (_, i) => (
        <div className={styles.inline} key={i}>
          <Bar w="75px" h={18} />
          {[100, 90, 120].map((w) => (
            <Bar key={w} w={w + "px"} h={24} />
          ))}
        </div>
      ))}
    </div>
  );
}
function ProductRows({ count = 4 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div className={styles.productRow} key={i}>
          <span className={`${styles.block} ${styles.thumb}`} />
          <div>
            <Bar w="80%" h={18} />
            <Bar w="50%" />
          </div>
          <Bar w="55px" />
          <Bar w="70px" h={30} />
          <Bar w="68px" />
        </div>
      ))}
    </>
  );
}
const cartColumns =
  "grid min-w-[880px] grid-cols-[minmax(60px,1.1fr)_minmax(80px,1.2fr)_minmax(150px,3.8fr)_minmax(85px,1.4fr)_minmax(90px,1.5fr)_minmax(85px,1.2fr)_minmax(48px,.8fr)] items-center";
function Cart() {
  return (
    <div className="grid gap-5">
      <div className="shop-panel overflow-x-auto" data-cart-table-skeleton>
        <div className={cartColumns + " min-h-16 bg-[var(--color-bg-secondary)] px-6"}>
          <div className="flex items-center gap-2">
            <Bar w="18px" h={18} />
            <Bar w="55px" />
          </div>
          <span />
          <Bar w="95px" />
          <Bar w="65px" />
          <Bar w="65px" />
          <Bar w="65px" />
          <Bar w="38px" />
        </div>
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className={cartColumns + " min-h-[116px] border-t border-[var(--sk-border)] px-6"}
            data-cart-row-skeleton
          >
            <Bar w="18px" h={18} />
            <Bar w="80px" h={80} />
            <div className="grid gap-2 pe-3">
              <Bar w="75%" h={18} />
              <Bar w="48%" />
            </div>
            <Bar w="70px" />
            <Bar w="90px" h={38} />
            <Bar w="72px" />
            <Bar w="22px" h={22} />
          </div>
        ))}
      </div>
      <div
        className="shop-panel flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-3"
        data-cart-total-skeleton
      >
        <div className="flex items-center gap-3">
          <Bar w="88px" />
          <Bar w="116px" />
        </div>
        <div className="flex items-center gap-5">
          <Bar w="122px" h={26} />
          <Bar w="202px" h={50} />
        </div>
      </div>
    </div>
  );
}
function Checkout() {
  return (
    <div className="grid min-w-0 gap-5" data-checkout-body-skeleton>
      <section className="grid gap-5">
        <Bar w="124px" h={23} />
        <div className="grid grid-cols-4 gap-4" data-checkout-address-skeleton>
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="shop-address-card grid h-[178px] content-start gap-3 border border-[var(--sk-border)] p-4"
            >
              <Bar w="65%" h={18} />
              <Bars count={3} />
            </div>
          ))}
        </div>
      </section>
      <section className="grid gap-2" data-checkout-products-skeleton>
        <Bar w="104px" h={23} />
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex min-h-24 items-center gap-3 border-b border-[var(--sk-border)] py-4 last:border-b-0"
          >
            <Bar w="64px" h={64} />
            <div className="grid min-w-0 flex-1 gap-3">
              <Bar w="68%" h={18} />
              <Bar w="40%" />
            </div>
            <Bar w="100px" />
            <Bar w="90px" />
          </div>
        ))}
      </section>
      <section
        className="flex min-h-24 items-center gap-6 border-y border-[var(--sk-border)]"
        data-checkout-shipping-skeleton
      >
        <Bar w="124px" h={23} />
        <Bar w="90px" />
      </section>
      <section className="flex justify-end py-5" data-checkout-summary-skeleton>
        <div className="shop-soft-panel grid w-[min(320px,100%)] grid-cols-2 gap-3 px-6 py-4">
          {[1, 2, 3, 4].map((i) => (
            <div className="contents" key={i}>
              <Bar w="75%" />
              <Bar w="100%" />
            </div>
          ))}
          <Bar w="80%" />
          <Bar w="90%" h={30} />
        </div>
      </section>
      <div
        className="mx-[-32px] flex flex-wrap items-center justify-between gap-4 border-t border-[var(--sk-border)] px-8 py-5"
        data-checkout-actions-skeleton
      >
        <Bar w="140px" />
        <div className="flex flex-wrap gap-3">
          <Bar w="160px" h={40} />
          <Bar w="160px" h={40} />
        </div>
      </div>
    </div>
  );
}
function Payment() {
  return (
    <>
      <section className={styles.card}>
        <div className={styles.identity}>
          <span className={`${styles.block} ${styles.roundIcon}`} />
          <div>
            <Bar w="48%" h={26} />
            <Bar w="76%" />
          </div>
          <Bar w="150px" h={28} />
        </div>
        <Bars count={3} />
      </section>
      <section className={styles.card}>
        <Bar w="30%" h={24} />
        <div className={styles.inline}>
          <Bar w="195px" h={72} />
          <Bar w="195px" h={72} />
        </div>
      </section>
    </>
  );
}
function OrderList() {
  return (
    <>
      {[1, 2, 3].map((i) => (
        <section className={styles.card} key={i}>
          <div className={styles.inline}>
            <Bar w="36%" h={20} />
            <span className={styles.spacer} />
            <Bar w="90px" h={20} />
          </div>
          <ProductRows count={1} />
          <div className={styles.inline}>
            <span className={styles.spacer} />
            <Bar w="98px" h={32} />
          </div>
        </section>
      ))}
    </>
  );
}
function UserShell({
  variant,
  contentOnly,
}: {
  variant: ShopSkeletonVariant;
  contentOnly: boolean;
}) {
  const panel = (
    <div className={styles.card}>
      <Bar w="45%" h={27} />
      {variant === "orders" ? (
        <>
          <div className={styles.inline}>
            {[1, 2, 3, 4].map((i) => (
              <Bar key={i} w="78px" h={26} />
            ))}
            <span className={styles.spacer} />
            <Bar w="170px" h={34} />
          </div>
          <OrderList />
        </>
      ) : variant === "order-detail" ? (
        <>
          <Bar w="35%" h={22} />
          <div className={styles.inline}>
            {[1, 2, 3, 4].map((i) => (
              <Bar key={i} w="24%" h={32} />
            ))}
          </div>
          <ProductRows count={3} />
          <div className={styles.equalCols}>
            <section className={styles.card}>
              <Bars />
            </section>
            <section className={styles.card}>
              <Bars />
            </section>
          </div>
        </>
      ) : variant === "addresses" ? (
        <div className={styles.addressGrid}>
          {[1, 2, 3].map((i) => (
            <div className={styles.card} key={i}>
              <Bar h={20} />
              <Bars />
            </div>
          ))}
        </div>
      ) : variant === "favorites" ? (
        <Tiles count={6} />
      ) : (
        <>
          <div className={styles.identity}>
            <span className={`${styles.block} ${styles.profileAvatar}`} />
            <div>
              <Bar h={30} />
              <Bars count={2} />
            </div>
          </div>
          <div className={styles.equalCols}>
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className={styles.card}>
                <Bar h={24} />
                <Bar />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
  if (contentOnly) return panel;
  return (
    <div className={styles.userLayout}>
      <aside className={styles.card}>
        <Bar w="50%" h={22} />
        <Bars count={7} />
      </aside>
      {panel}
    </div>
  );
}

function Product() {
  return (
    <>
      <div className={styles.inline}>
        <Bar w="24%" h={26} />
        <span className={styles.spacer} />
        <Bar w="35%" h={20} />
      </div>
      <div className="grid grid-cols-[minmax(0,560px)_minmax(0,1fr)] gap-5 [@media(max-width:900px)]:grid-cols-1">
        <div className={styles.field}>
          <div className={`${styles.block} ${styles.productImage}`} />
          <div className={styles.inline}>
            {[1, 2, 3].map((i) => (
              <span className={`${styles.block} ${styles.thumb}`} key={i} />
            ))}
          </div>
        </div>
        <div className={styles.card}>
          <Bar w="72%" h={32} />
          <Bars count={2} />
          <Bar w="30%" h={27} />
          <Bar w="26%" h={20} />
          <div className={styles.equalCols}>
            {[1, 2, 3, 4].map((i) => (
              <Bar key={i} w="100%" h={44} />
            ))}
          </div>
          <Bar w="80%" h={44} />
          <div className={styles.inline}>
            <Bar w="55%" h={54} />
            <Bar w="27%" h={54} />
          </div>
          <Bars count={2} />
        </div>
      </div>
    </>
  );
}
function ReviewItems() {
  return (
    <div className={styles.field}>
      {[1, 2, 3].map((i) => (
        <section className={styles.card} key={i}>
          <div className={styles.identity}>
            <span className={`${styles.block} ${styles.roundIcon}`} />
            <Bar w="24%" />
          </div>
          <Bars count={3} />
          <div className={styles.inline}>
            <span className={`${styles.block} ${styles.thumb}`} />
            <span className={`${styles.block} ${styles.thumb}`} />
          </div>
        </section>
      ))}
    </div>
  );
}
function Reviews() {
  return (
    <>
      <div className={styles.card}>
        <Bar w="36%" h={22} />
        <div className={styles.inline}>
          {[1, 2, 3, 4].map((i) => (
            <Bar key={i} w="95px" h={30} />
          ))}
        </div>
      </div>
      <div className={styles.reviewCols}>
        <div className={styles.field}>
          {[1, 2, 3].map((i) => (
            <section className={styles.card} key={i}>
              <div className={styles.identity}>
                <span className={`${styles.block} ${styles.roundIcon}`} />
                <Bar w="24%" />
              </div>
              <Bars count={3} />
              <div className={styles.inline}>
                <span className={`${styles.block} ${styles.thumb}`} />
                <span className={`${styles.block} ${styles.thumb}`} />
              </div>
            </section>
          ))}
        </div>
        <div className={styles.card}>
          <Bar w="60%" h={22} />
          <Bar w="44%" h={40} />
          <Bars count={3} />
        </div>
      </div>
    </>
  );
}
function Account({ variant }: { variant: ShopSkeletonVariant }) {
  return (
    <section className={styles.card}>
      <Bar w="30%" h={27} />
      {variant === "account-profile" && (
        <span className={`${styles.block} ${styles.profileAvatar}`} />
      )}
      <div className={styles.field}>
        {Array.from({ length: variant === "account-privacy" ? 3 : 6 }, (_, i) => (
          <div key={i} className={styles.accountRow}>
            <Bar w="32%" h={19} />
            <span className={styles.spacer} />
            <Bar w="25%" />
            <Bar w="42px" h={28} />
          </div>
        ))}
      </div>
    </section>
  );
}
function Content({ variant, contentOnly }: { variant: ShopSkeletonVariant; contentOnly: boolean }) {
  switch (variant) {
    case "home":
      return (
        <>
          <div className={styles.hero}>
            <div className={styles.card}>
              <Bars count={10} />
            </div>
            <span className={`${styles.block} ${styles.heroImage}`} />
          </div>
          <Tiles count={4} />
        </>
      );
    case "search":
      return (
        <>
          <Filters />
          <Tiles />
        </>
      );
    case "search-results":
      return <Tiles />;
    case "filters":
      return <Filters />;
    case "cart":
      return <Cart />;
    case "checkout":
      return <Checkout />;
    case "payment":
      return <Payment />;
    case "success":
      return (
        <>
          <Payment />
          <Tiles count={4} />
        </>
      );
    case "product":
      return <Product />;
    case "introduction":
      return (
        <>
          <Bar w="30%" h={25} />
          <div className={`${styles.block} ${styles.heroImage}`} />
        </>
      );
    case "specifications":
      return (
        <div className={styles.card}>
          {[1, 2, 3].map((i) => (
            <section key={i} className={styles.field}>
              <Bar w="30%" h={26} />
              <div className={styles.equalCols}>
                <Bars count={6} />
              </div>
            </section>
          ))}
        </div>
      );
    case "reviews":
      return <Reviews />;
    case "review-list":
      return <ReviewItems />;
    case "videos":
      return <Tiles count={6} wide />;
    case "orders":
    case "order-detail":
    case "addresses":
    case "favorites":
    case "user":
      return <UserShell variant={variant} contentOnly={contentOnly} />;
    case "order-list":
      return <OrderList />;
    case "account":
    case "account-profile":
    case "account-devices":
    case "account-privacy":
      return <Account variant={variant} />;
    case "document":
      return (
        <div className={styles.paper}>
          <Bar w="55%" h={30} />
          <Bar w="24%" />
          <Bars count={16} />
        </div>
      );
    case "customize":
      return (
        <div className={styles.equalCols}>
          <span className={`${styles.block} ${styles.productImage}`} />
          <section className={styles.card}>
            <Bar h={25} />
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className={styles.field}>
                <Bar w="30%" />
                <Bar w="100%" h={36} />
              </div>
            ))}
          </section>
        </div>
      );
    default:
      return (
        <div className={styles.card}>
          <Bar w="30%" h={25} />
          <Bars count={3} />
        </div>
      );
  }
}
/** A route's first-load placeholder, never an interactive or fake purchasable item. */
export default function ShopSkeleton({
  variant = "neutral",
  frame = false,
  contentOnly = false,
}: {
  variant?: ShopSkeletonVariant;
  frame?: boolean;
  contentOnly?: boolean;
}) {
  return (
    <div
      className={`${styles.skeleton} ${contentOnly ? styles.contentOnly : ""}`}
      data-shop-skeleton={variant}
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">
        <span className={styles.zh} lang="zh-CN">
          加载中
        </span>
        <span className={styles.tw} lang="zh-TW">
          載入中
        </span>
        <span className={styles.en} lang="en">
          Loading
        </span>
        <span className={styles.ar} lang="ar">
          جارٍ التحميل
        </span>
      </span>
      <div aria-hidden="true">
        {frame && <Header />}
        <div
          className={`${styles.content} ${contentOnly || variant.startsWith("account") ? styles.inner : ""}`}
        >
          <Content variant={variant} contentOnly={contentOnly} />
        </div>
      </div>
    </div>
  );
}
