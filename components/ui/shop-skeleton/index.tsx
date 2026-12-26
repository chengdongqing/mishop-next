import styles from "./styles.module.css";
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
function Cart() {
  return (
    <>
      <div className={styles.card}>
        <div className={styles.inline}>
          <Bar w="110px" />
          {[1, 2, 3, 4].map((i) => (
            <Bar key={i} w="12%" />
          ))}
        </div>
        <ProductRows />
      </div>
      <div className={`${styles.card} ${styles.inline}`}>
        <Bar w="120px" />
        <span className={styles.spacer} />
        <Bar w="150px" />
        <Bar w="176px" h={42} />
      </div>
    </>
  );
}
function Checkout() {
  return (
    <div className={styles.card}>
      <Bar w="30%" h={23} />
      <div className={styles.addressGrid}>
        {[1, 2, 3].map((i) => (
          <section key={i} className={styles.card}>
            <Bar w="65%" h={18} />
            <Bars count={3} />
          </section>
        ))}
      </div>
      <Bar w="26%" h={20} />
      <ProductRows count={3} />
      <div className={styles.inline}>
        <span className={styles.spacer} />
        <div className={styles.summary}>
          <Bars count={4} />
          <Bar w="80%" h={30} />
        </div>
      </div>
      <div className={styles.inline}>
        <span className={styles.spacer} />
        <Bar w="180px" h={44} />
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
function UserShell({ variant }: { variant: ShopSkeletonVariant }) {
  return (
    <div className={styles.userLayout}>
      <aside className={styles.card}>
        <Bar w="50%" h={22} />
        <Bars count={7} />
      </aside>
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
      <div className={styles.equalCols}>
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
function Content({ variant }: { variant: ShopSkeletonVariant }) {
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
      return <UserShell variant={variant} />;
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
          <Content variant={variant} />
        </div>
      </div>
    </div>
  );
}
