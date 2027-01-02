import { BannerType, TargetType } from "@/enums/banner";
import { LayoutHeroCategoryItemType } from "@/enums/layout";
import { OrderStatus, PaymentMethod } from "@/enums/order";
import { GenderType } from "@/enums/user";
import type {
  ProductDetailItem,
  SkuAttribute,
  ProductAttributeTranslations,
  VariantMedia,
} from "@/types/product";
import type { LocalizedContentTranslations } from "@/i18n/localized-content";
import type { CustomizationSnapshot } from "@/types/customization";
import type { DynamicPagePayload } from "@/modules/admin/dynamic-page/contracts";
import { CityItem } from "@/types/user";
import { relations } from "drizzle-orm";
import {
  bigint,
  boolean,
  customType,
  decimal,
  datetime,
  int,
  index,
  longtext,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

const customJson = <T>(name: string) =>
  customType<{ data: T; driverData: string }>({
    dataType() {
      return "json";
    },
    toDriver(value: T) {
      return JSON.stringify(value);
    },
    fromDriver(value: string): T {
      return value.trim?.() ? JSON.parse(value) : (value as T);
    },
  })(name);

/** Nullable operator content translations; missing locale/field falls back to
 * the canonical Simplified Chinese field. JSON contains display strings only. */
export type ContentTranslations<Field extends string = string> =
  LocalizedContentTranslations<Field>;

export const products = mysqlTable(
  "products",
  {
    importSource: varchar("import_source", { length: 256 }).unique(),
    // Product IDs use the signed INT type of all product_id references.
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 100 }).notNull().unique(),
    translations: customJson<ContentTranslations<"name" | "description">>("translations"),
    attributeTranslations: customJson<ProductAttributeTranslations>("attribute_translations"),
    variantMedia: customJson<VariantMedia>("variant_media"),
    slug: varchar("slug", { length: 100 }).unique(),
    pictureUrl: varchar("picture_url", { length: 200 }).notNull(),
    description: text("description"),
    price: decimal("price", { precision: 10, scale: 2 }).default("0.00").notNull(),
    originalPrice: decimal("original_price", { precision: 10, scale: 2 }),
    hasMultipleSkus: boolean("has_multiple_skus").default(false).notNull(),
    sales: int("sales").default(0).notNull(),
    rating: int("rating").default(5).notNull(),
    categoryId: int("category_id").notNull(),
    staticDetails: customJson<ProductDetailItem[]>("static_details"),
    detailMode: mysqlEnum("detail_mode", ["static", "dynamic"]).default("static").notNull(),
    detailTemplate: varchar("detail_template", { length: 80 }),
    enabled: boolean("enabled").default(true).notNull(),
    launchStatus: mysqlEnum("launch_status", ["scheduled", "paused"]),
    launchStartsAt: datetime("launch_starts_at", { mode: "string", fsp: 3 }),
    sortNo: int("sort_no").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [
    index("products_category_enabled_idx").on(t.categoryId, t.enabled),
    index("products_enabled_sales_idx").on(t.enabled, t.sales, t.id),
    index("products_launch_status_time_idx").on(t.launchStatus, t.enabled, t.launchStartsAt),
  ],
);

/** Shared named pages: one editable draft and one optional published
 * snapshot. Products select pages via a separate many-to-one binding. */
export const dynamicProductPages = mysqlTable(
  "dynamic_product_pages",
  {
    id: int("id").autoincrement().primaryKey(),
    draftName: varchar("draft_name", { length: 80 }).notNull(),
    draftFormat: mysqlEnum("draft_format", ["tsx", "jsx", "html"]).notNull(),
    draftData: customJson<DynamicPagePayload>("draft_data").notNull(),
    draftRevision: int("draft_revision", { unsigned: true }).default(1).notNull(),
    publishedData: customJson<DynamicPagePayload>("published_data"),
    publishedAt: timestamp("published_at"),
    publishedBy: int("published_by"),
    updatedBy: int("updated_by").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (t) => [
    index("dynamic_product_pages_updated_idx").on(t.updatedAt),
    index("dynamic_product_pages_name_idx").on(t.draftName),
  ],
);
export const dynamicProductPageBindings = mysqlTable(
  "dynamic_product_page_bindings",
  {
    productId: int("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    slot: varchar("slot", { length: 64 }).notNull().default("__draft"),
    label: varchar("label", { length: 50 }).notNull().default(""),
    translations: customJson<ContentTranslations<"label">>("translations"),
    sortNo: int("sort_no").notNull().default(0),
    pageId: int("page_id")
      .notNull()
      .references(() => dynamicProductPages.id, { onDelete: "restrict" }),
    updatedBy: int("updated_by").notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.slot] }),
    index("dynamic_product_page_bindings_page_idx").on(t.pageId),
  ],
);

export const productsRelations = relations(products, ({ many }) => ({
  skus: many(productSkus),
  cartItems: many(cartItems),
}));

export const productSkus = mysqlTable(
  "product_skus",
  {
    id: serial("id").primaryKey(),
    productId: int("product_id").notNull(),
    name: varchar("name", { length: 32 }).notNull(),
    translations: customJson<ContentTranslations<"name">>("translations"),
    price: decimal("price", { precision: 10, scale: 2 }).notNull(),
    originalPrice: decimal("original_price", { precision: 10, scale: 2 }),
    pictureUrl: varchar("picture_url", { length: 200 }).notNull(),
    gallery: customJson<string[]>("gallery").notNull(),
    mediaOverride: boolean("media_override").default(false).notNull(),
    deletedAt: datetime("deleted_at", { mode: "string", fsp: 3 }),
    attributes: customJson<SkuAttribute[]>("attributes").notNull(),
    attributeRevision: int("attribute_revision", { unsigned: true }).default(1).notNull(),
    stocks: int("stocks").default(0).notNull(),
    limits: int("limits"),
    sales: int("sales").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [
    index("product_skus_product_stocks_idx").on(t.productId, t.stocks),
    index("product_skus_product_active_idx").on(t.productId, t.deletedAt, t.stocks),
  ],
);

export const productSkusRelations = relations(productSkus, ({ one, many }) => ({
  product: one(products, {
    fields: [productSkus.productId],
    references: [products.id],
  }),
  cartItems: many(cartItems),
}));

export const productCategories = mysqlTable(
  "product_categories",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 32 }).notNull().unique(),
    translations: customJson<ContentTranslations<"name">>("translations"),
    parentId: int("parent_id").default(0).notNull(),
    pictureUrl: varchar("picture_url", { length: 200 }),
    sortNo: int("sort_no").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [index("product_categories_parent_sort_idx").on(t.parentId, t.sortNo)],
);

export const productLabels = mysqlTable(
  "product_labels",
  {
    id: serial("id").primaryKey(),
    categoryId: int("category_id").notNull(),
    name: varchar("name", { length: 100 }).notNull().unique(),
    translations: customJson<ContentTranslations<"name">>("translations"),
    pictureUrl: varchar("picture_url", { length: 255 }),
    sortNo: int("sort_no").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [index("product_labels_category_idx").on(t.categoryId)],
);

export const productLabelRelations = mysqlTable(
  "product_label_relations",
  {
    id: serial("id").primaryKey(),
    productId: int("product_id").notNull(),
    labelId: int("label_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [unique().on(t.productId, t.labelId)],
);

export const productReviews = mysqlTable(
  "product_reviews",
  {
    visible: boolean("visible").default(true).notNull(),
    id: serial("id").primaryKey(),
    productId: int("product_id").notNull(),
    orderId: int("order_id").notNull(),
    userId: int("user_id").notNull(),
    rating: int("rating").default(5).notNull(),
    content: text("content"),
    photoUrls: customJson<string[]>("photo_urls"),
    isAnonymous: boolean("is_anonymous").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [index("product_reviews_product_visible_rating_idx").on(t.productId, t.visible, t.rating)],
);

export const productReviewsRelations = relations(productReviews, ({ one }) => ({
  user: one(users, {
    fields: [productReviews.userId],
    references: [users.id],
  }),
}));

// Customization is native: every cart/order line uses the same schema.
function customizationLineColumns() {
  return {
    lineKey: varchar("line_key", { length: 64 }).default("").notNull(),
    customization: customJson<CustomizationSnapshot>("customization"),
  };
}

export const cartItems = mysqlTable(
  "cart_items",
  {
    id: serial("id").primaryKey(),
    userId: int("user_id").notNull(),
    productId: int("product_id").notNull(),
    skuId: int("sku_id").notNull(),
    ...customizationLineColumns(),
    flashItemId: bigint("flash_item_id", { mode: "number", unsigned: true }),
    flashUnitPrice: decimal("flash_unit_price", { precision: 10, scale: 2 }),
    attributeRevision: int("attribute_revision", { unsigned: true }).default(1).notNull(),
    quantity: int("quantity").default(1).notNull(),
    checked: boolean("checked").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [
    unique().on(t.userId, t.skuId, t.lineKey),
    index("cart_items_sku_checked_idx").on(t.skuId, t.checked),
  ],
);

export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  product: one(products, {
    fields: [cartItems.productId],
    references: [products.id],
  }),
  sku: one(productSkus, {
    fields: [cartItems.skuId],
    references: [productSkus.id],
  }),
}));

export const orders = mysqlTable("orders", {
  id: serial("id").primaryKey(),
  orderNumber: varchar("order_number", { length: 100 }).notNull().unique(),
  userId: int("user_id").notNull(),
  productsCount: int("products_count").notNull(),
  productsAmount: decimal("products_amount", {
    precision: 19,
    scale: 2,
  }).notNull(),
  shippingFee: decimal("shipping_fee", { precision: 19, scale: 2 }).notNull(),
  discountAmount: decimal("discount_amount", {
    precision: 19,
    scale: 2,
  }).notNull(),
  payableAmount: decimal("payable_amount", {
    precision: 19,
    scale: 2,
  }).notNull(),
  recipientName: varchar("recipient_name", { length: 255 }).notNull(),
  recipientPhone: varchar("recipient_phone", { length: 50 }).notNull(),
  recipientAddress: varchar("recipient_address", { length: 500 }).notNull(),
  paymentMethod: mysqlEnum("payment_method", [
    PaymentMethod.WECHAT_PAY,
    PaymentMethod.ALIPAY,
    PaymentMethod.MI_PAY,
  ]),
  paymentTime: timestamp("payment_time"),
  paymentOrderNumber: varchar("payment_order_number", { length: 255 }),
  expressCompany: varchar("express_company", { length: 255 }),
  expressNumber: varchar("express_number", { length: 255 }),
  isReviewed: boolean("is_reviewed").default(false).notNull(),
  buyerHiddenAt: timestamp("buyer_hidden_at"),
  status: mysqlEnum("status", [
    OrderStatus.PENDING_PAYMENT,
    OrderStatus.PENDING_PACKING,
    OrderStatus.PENDING_SHIPPING,
    OrderStatus.PENDING_DELIVERY,
    OrderStatus.COMPLETED,
    OrderStatus.CANCELED,
    OrderStatus.REFUNDED,
  ])
    .default(OrderStatus.PENDING_PAYMENT)
    .notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const ordersRelations = relations(orders, ({ many }) => ({
  items: many(orderItems),
}));

export const orderItems = mysqlTable(
  "order_items",
  {
    id: serial("id").primaryKey(),
    orderId: int("order_id").notNull(),
    productId: int("product_id").notNull(),
    productName: varchar("product_name", { length: 100 }).notNull(),
    productSlug: varchar("product_slug", { length: 100 }),
    skuId: int("sku_id").notNull(),
    ...customizationLineColumns(),
    skuName: varchar("sku_name", { length: 255 }).notNull(),
    skuAttributes: customJson<SkuAttribute[]>("sku_attributes"),
    pictureUrl: varchar("picture_url", { length: 500 }).notNull(),
    price: decimal("price", { precision: 19, scale: 2 }).notNull(),
    quantity: int("quantity").notNull(),
    subtotal: decimal("subtotal", { precision: 19, scale: 2 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [unique().on(t.orderId, t.skuId, t.lineKey)],
);

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  product: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
}));

export const orderEvents = mysqlTable("order_events", {
  id: serial("id").primaryKey(),
  orderId: int("order_id").notNull().unique(),
  userId: int("user_id").notNull(),
  paymentAt: timestamp("payment_at"),
  packingAt: timestamp("packing_at"),
  shippedAt: timestamp("shipped_at"),
  completedAt: timestamp("completed_at"),
  canceledAt: timestamp("canceled_at"),
  refundedAt: timestamp("refunded_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const orderReviews = mysqlTable("order_reviews", {
  id: serial("id").primaryKey(),
  orderId: int("order_id").notNull().unique(),
  userId: int("user_id").notNull(),
  packagingRating: int("packaging_rating").default(5).notNull(),
  speedRating: int("speed_rating").default(5).notNull(),
  serviceRating: int("service_rating").default(5).notNull(),
  content: text("content"),
  photoUrls: customJson<string[]>("photo_urls"),
  isAnonymous: boolean("is_anonymous").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const banners = mysqlTable(
  "banners",
  {
    id: serial("id").primaryKey(),
    type: mysqlEnum("type", [
      BannerType.HOME_BANNER,
      BannerType.HOME_HERO,
      BannerType.HOME_HERO_SUB,
      BannerType.HOME_BRICK,
      BannerType.HOME_TOP,
    ])
      .default(BannerType.HOME_HERO)
      .notNull(),
    src: varchar("src", { length: 200 }).notNull(),
    href: text("href").notNull(),
    target: mysqlEnum("target", [TargetType.BLANK, TargetType.SELF])
      .default(TargetType.BLANK)
      .notNull(),
    associatedId: int("associated_id"),
    sortNo: int("sort_no").default(0).notNull(),
    enabled: boolean("enabled").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [index("banners_type_enabled_sort_idx").on(t.type, t.enabled, t.sortNo)],
);

export const videos = mysqlTable("videos", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  translations: customJson<ContentTranslations<"title" | "description">>("translations"),
  videoUrl: varchar("video_url", { length: 200 }).notNull(),
  coverUrl: varchar("cover_url", { length: 200 }).notNull(),
  description: text("description"),
  sortNo: int("sort_no").default(0).notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const users = mysqlTable("users", {
  analyticsOptIn: boolean("analytics_opt_in").default(false).notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }),
  avatarUrl: varchar("avatar_url", { length: 255 }),
  gender: mysqlEnum("gender", [GenderType.MALE, GenderType.FEMALE]),
  phone: varchar("phone", { length: 11 }).unique(),
  email: varchar("email", { length: 254 }).unique(),
  emailVerifiedAt: timestamp("email_verified_at"),
  password: varchar("password", { length: 255 }),
  sessionVersion: int("session_version").notNull().default(1),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const authSessions = mysqlTable(
  "auth_sessions",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionVersion: int("session_version").notNull(),
    loginMethod: varchar("login_method", { length: 20 }).notNull(),
    browserFamily: varchar("browser_family", { length: 24 }).notNull(),
    osFamily: varchar("os_family", { length: 24 }).notNull(),
    loginAt: timestamp("login_at").notNull(),
    lastActivityAt: timestamp("last_activity_at").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (t) => [
    index("auth_sessions_expiry").on(t.expiresAt),
    index("auth_sessions_user_version").on(t.userId, t.sessionVersion, t.expiresAt),
  ],
);

export const mobileRefreshTokens = mysqlTable(
  "mobile_refresh_tokens",
  {
    digest: varchar("digest", { length: 64 }).primaryKey(),
    sessionId: varchar("session_id", { length: 64 })
      .notNull()
      .references(() => authSessions.id, { onDelete: "cascade" }),
    consumedAt: timestamp("consumed_at"),
  },
  (t) => [index("mobile_refresh_session").on(t.sessionId)],
);

export const oauthAccounts = mysqlTable(
  "oauth_accounts",
  {
    provider: varchar("provider", { length: 32 }).notNull(),
    providerAccountId: varchar("provider_account_id", { length: 128 }).notNull(),
    userId: int("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [
    uniqueIndex("oauth_identity").on(t.provider, t.providerAccountId),
    uniqueIndex("oauth_user_provider").on(t.userId, t.provider),
  ],
);

export const shippingAddresses = mysqlTable("shipping_addresses", {
  id: serial("id").primaryKey(),
  userId: int("user_id").notNull(),
  recipientName: varchar("recipient_name", { length: 50 }).notNull(),
  recipientPhone: varchar("recipient_phone", { length: 11 }).notNull(),
  city: customJson<CityItem[]>("city").notNull(),
  address: varchar("address", { length: 50 }).notNull(),
  label: varchar("label", { length: 10 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const favoriteProducts = mysqlTable("favorite_products", {
  id: serial("id").primaryKey(),
  userId: int("user_id").notNull(),
  productId: int("product_id").notNull(),
  productName: varchar("product_name", { length: 100 }).notNull(),
  productSlug: varchar("product_slug", { length: 100 }),
  skuId: int("sku_id").notNull(),
  skuName: varchar("sku_name", { length: 255 }).notNull(),
  pictureUrl: varchar("picture_url", { length: 500 }).notNull(),
  price: decimal("price", { precision: 19, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const layoutHeaderNavs = mysqlTable("layout_header_navs", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  translations: customJson<ContentTranslations<"name">>("translations"),
  href: varchar("href", { length: 255 }),
  sortNo: int("sort_no").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const layoutHeaderNavItems = mysqlTable(
  "layout_header_nav_items",
  {
    id: serial("id").primaryKey(),
    parentId: int("parent_id").notNull(),
    productId: int("product_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [index("layout_header_nav_items_parent_idx").on(t.parentId)],
);

export const layoutHeroCategories = mysqlTable("layout_hero_categories", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  translations: customJson<ContentTranslations<"name">>("translations"),
  sortNo: int("sort_no").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const layoutHeroCategoryItems = mysqlTable(
  "layout_hero_category_items",
  {
    id: serial("id").primaryKey(),
    parentId: int("parent_id").notNull(),
    type: mysqlEnum("type", [
      LayoutHeroCategoryItemType.PRODUCT,
      LayoutHeroCategoryItemType.CATEGORY,
      LayoutHeroCategoryItemType.LABEL,
    ]).notNull(),
    associatedId: int("associated_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [index("layout_hero_category_items_parent_idx").on(t.parentId)],
);

export const layoutBricks = mysqlTable("layout_bricks", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  translations: customJson<ContentTranslations<"name">>("translations"),
  sortNo: int("sort_no").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const layoutBrickTabs = mysqlTable(
  "layout_brick_tabs",
  {
    id: serial("id").primaryKey(),
    parentId: int("parent_id").notNull(),
    name: varchar("name", { length: 100 }).default("热门").notNull(),
    translations: customJson<ContentTranslations<"name">>("translations"),
    keyword: varchar("keyword", { length: 100 }),
    sortNo: int("sort_no").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [unique().on(t.name, t.id), index("layout_brick_tabs_parent_idx").on(t.parentId)],
);

export const layoutBrickTabsRelations = relations(layoutBrickTabs, ({ many }) => ({
  items: many(layoutBrickTabItems),
}));

export const layoutBrickTabItems = mysqlTable(
  "layout_brick_tab_items",
  {
    id: serial("id").primaryKey(),
    parentId: int("parent_id").notNull(),
    productId: int("product_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [index("layout_brick_tab_items_parent_idx").on(t.parentId)],
);

export const layoutBrickTabItemsRelations = relations(layoutBrickTabItems, ({ one }) => ({
  tab: one(layoutBrickTabs, {
    fields: [layoutBrickTabItems.parentId],
    references: [layoutBrickTabs.id],
  }),
  product: one(products, {
    fields: [layoutBrickTabItems.productId],
    references: [products.id],
  }),
}));

export const adminReaders = mysqlTable("admin_readers", {
  canReadOverview: boolean("can_read_overview").default(false).notNull(),
  canReadCatalog: boolean("can_read_catalog").default(false).notNull(),
  canReadOrders: boolean("can_read_orders").default(false).notNull(),
  canManageAdministrators: boolean("can_manage_administrators").default(false).notNull(),
  canManageReviews: boolean("can_manage_reviews").default(false).notNull(),
  canCreateProduct: boolean("can_create_product").default(false).notNull(),
  canManageTaxonomy: boolean("can_manage_taxonomy").default(false).notNull(),
  canShipOrders: boolean("can_ship_orders").default(false).notNull(),
  canCloseOrders: boolean("can_close_orders").default(false).notNull(),
  canReviewReturns: boolean("can_review_returns").default(false).notNull(),
  canReceiveReturns: boolean("can_receive_returns").default(false).notNull(),
  canRevokeSessions: boolean("can_revoke_sessions").default(false).notNull(),
  canReadBehavior: boolean("can_read_behavior").default(false).notNull(),
  canManageVideos: boolean("can_manage_videos").default(false).notNull(),
  canManageContent: boolean("can_manage_content").default(false).notNull(),
  canManageLegal: boolean("can_manage_legal").default(false).notNull(),
  canManageLaunches: boolean("can_manage_launches").default(false).notNull(),
  canManageFlashSales: boolean("can_manage_flash_sales").default(false).notNull(),
  canManageAppearance: boolean("can_manage_appearance").default(false).notNull(),
  canReadDiagnostics: boolean("can_read_diagnostics").default(false).notNull(),
  canManageCustomers: boolean("can_manage_customers").default(false).notNull(),
  canReadCustomers: boolean("can_read_customers").default(false).notNull(),
  canFulfillOrders: boolean("can_fulfill_orders").default(false).notNull(),
  canEditCatalog: boolean("can_edit_catalog").default(false).notNull(),
  canPublish: boolean("can_publish").default(false).notNull(),
  userId: int("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
});

// 历史记录保留操作时的编号，删除账号或商品不级联删除日志。
export const publicationEvents = mysqlTable(
  "catalog_publication_events",
  {
    id: serial("id").primaryKey(),
    actorId: int("actor_id").notNull(),
    productId: int("product_id").notNull(),
    previousEnabled: boolean("previous_enabled").notNull(),
    enabled: boolean("enabled").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("publication_product").on(table.productId, table.id)],
);

export const catalogEditEvents = mysqlTable(
  "catalog_edit_events",
  {
    id: serial("id").primaryKey(),
    actorId: int("actor_id").notNull(),
    productId: int("product_id").notNull(),
    beforeData: customJson<unknown>("before_data").notNull(),
    afterData: customJson<unknown>("after_data").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("edit_product").on(t.productId, t.id)],
);

export const orderFulfillmentEvents = mysqlTable(
  "order_fulfillment_events",
  {
    id: serial("id").primaryKey(),
    orderId: int("order_id").notNull(),
    actorId: int("actor_id").notNull(),
    previousStatus: varchar("previous_status", { length: 32 }).notNull(),
    nextStatus: varchar("next_status", { length: 32 }).notNull(),
    expressCompany: varchar("express_company", { length: 255 }),
    expressNumber: varchar("express_number", { length: 255 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("fulfillment_order").on(t.orderId, t.id)],
);

export const customerStatusEvents = mysqlTable(
  "customer_status_events",
  {
    action: varchar("action", { length: 24 }).default("status_change").notNull(),
    id: serial("id").primaryKey(),
    userId: int("user_id").notNull(),
    actorId: int("actor_id").notNull(),
    enabled: boolean("enabled").notNull(),
    reason: varchar("reason", { length: 240 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("customer_status_user").on(t.userId, t.id)],
);
export const customerLoginEvents = mysqlTable(
  "customer_login_events",
  {
    id: serial("id").primaryKey(),
    userId: int("user_id").notNull(),
    method: varchar("method", { length: 20 }).notNull(),
    sourceIp: varchar("source_ip", { length: 45 }),
    ipSource: varchar("ip_source", { length: 40 }),
    timezone: varchar("timezone", { length: 80 }),
    userAgent: varchar("user_agent", { length: 500 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("customer_login_user").on(t.userId, t.id)],
);

export const legalDocuments = mysqlTable(
  "legal_documents",
  {
    id: int("id").autoincrement().primaryKey(),
    kind: varchar("kind", { length: 16 }).notNull(),
    locale: varchar("locale", { length: 8 }).notNull(),
    markdown: longtext("markdown").notNull(),
    revision: int("revision").default(1).notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
    updatedBy: int("updated_by"),
  },
  (t) => [uniqueIndex("legal_document_identity").on(t.kind, t.locale)],
);

export const contentEditEvents = mysqlTable(
  "content_edit_events",
  {
    id: serial("id").primaryKey(),
    actorId: int("actor_id").notNull(),
    resource: varchar("resource", { length: 30 }).notNull(),
    resourceId: int("resource_id").notNull(),
    beforeData: customJson<unknown>("before_data"),
    afterData: customJson<unknown>("after_data").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("content_resource").on(t.resource, t.resourceId, t.id)],
);

export const customerBehaviorEvents = mysqlTable(
  "customer_behavior_events",
  {
    id: serial("id").primaryKey(),
    userId: int("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventKey: varchar("event_key", { length: 36 }).notNull(),
    eventType: varchar("event_type", { length: 24 }).notNull(),
    page: varchar("page", { length: 160 }),
    skuId: int("sku_id"),
    quantity: int("quantity"),
    durationSeconds: int("duration_seconds"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    unique().on(t.userId, t.eventKey),
    index("behavior_user_time").on(t.userId, t.createdAt),
    index("behavior_retention").on(t.createdAt),
  ],
);

export const productSkuCosts = mysqlTable("product_sku_costs", {
  skuId: int("sku_id")
    .primaryKey()
    .references(() => productSkus.id, { onDelete: "cascade" }),
  costPrice: decimal("cost_price", { precision: 10, scale: 2 }).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const adminPermissionEvents = mysqlTable("admin_permission_events", {
  id: serial("id").primaryKey(),
  actorId: int("actor_id").notNull(),
  targetId: int("target_id").notNull(),
  reason: varchar("reason", { length: 240 }).notNull(),
  beforeData: customJson<Record<string, boolean>>("before_data"),
  afterData: customJson<Record<string, boolean>>("after_data"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const afterSaleRequests = mysqlTable(
  "after_sale_requests",
  {
    id: serial("id").primaryKey(),
    orderId: int("order_id").notNull(),
    userId: int("user_id").notNull(),
    kind: mysqlEnum("kind", ["refund", "return_refund"]).notNull(),
    state: mysqlEnum("state", [
      "requested",
      "return_required",
      "return_sent",
      "refund_pending",
      "rejected",
      "withdrawn",
      "refunded",
    ]).notNull(),
    reason: varchar("reason", { length: 500 }).notNull(),
    amount: decimal("amount", { precision: 19, scale: 2 }).notNull(),
    response: varchar("response", { length: 500 }),
    expressCompany: varchar("express_company", { length: 100 }),
    expressNumber: varchar("express_number", { length: 100 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (t) => [
    index("after_sale_order").on(t.orderId, t.id),
    index("after_sale_state").on(t.state, t.id),
  ],
);
export const afterSaleEvents = mysqlTable(
  "after_sale_events",
  {
    id: serial("id").primaryKey(),
    requestId: int("request_id").notNull(),
    actorId: int("actor_id").notNull(),
    actorType: mysqlEnum("actor_type", ["customer", "admin"]).notNull(),
    previous: varchar("previous", { length: 32 }),
    next: varchar("next", { length: 32 }).notNull(),
    note: varchar("note", { length: 500 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("after_sale_events_request").on(t.requestId, t.id)],
);

export const reviewModerationEvents = mysqlTable(
  "review_moderation_events",
  {
    id: serial("id").primaryKey(),
    reviewId: int("review_id").notNull(),
    actorId: int("actor_id").notNull(),
    visible: boolean("visible").notNull(),
    reason: varchar("reason", { length: 240 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("moderation_review").on(t.reviewId, t.id)],
);

export const layoutQuickLinks = mysqlTable("layout_quick_links", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 60 }).notNull(),
  translations: customJson<ContentTranslations<"title">>("translations"),
  icon: varchar("icon", { length: 255 }).notNull(),
  href: varchar("href", { length: 2000 }).notNull(),
  target: mysqlEnum("target", [TargetType.BLANK, TargetType.SELF])
    .default(TargetType.BLANK)
    .notNull(),
  sortNo: int("sort_no").default(0).notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow(),
});

export const adminRoles = mysqlTable("admin_roles", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 64 }).notNull().unique(),
  grants: customJson<Record<string, boolean>>("grants_data").notNull(),
  revision: int("revision").notNull().default(1),
});
export const roleMembers = mysqlTable(
  "admin_role_members",
  {
    id: serial("id").primaryKey(),
    userId: int("user_id").notNull(),
    roleId: int("role_id").notNull(),
  },
  (t) => [unique().on(t.userId, t.roleId)],
);
export const roleEvents = mysqlTable("admin_role_events", {
  id: serial("id").primaryKey(),
  actorId: int("actor_id").notNull(),
  roleId: int("role_id"),
  targetId: int("target_id"),
  beforeData: customJson<unknown>("before_data"),
  afterData: customJson<unknown>("after_data"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export { paymentAttempts, paymentRefunds, paymentNotifications } from "@/modules/payments/schema";

export const storefrontSeoSettings = mysqlTable("storefront_seo_settings", {
  scope: varchar("scope", { length: 40 }).primaryKey(),
  siteTitle: varchar("site_title", { length: 120 }).notNull(),
  metaTitle: varchar("meta_title", { length: 200 }).notNull(),
  metaDescription: varchar("meta_description", { length: 500 }).notNull(),
  updatedBy: int("updated_by").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});

export const storefrontAppearanceSettings = mysqlTable("storefront_appearance_settings", {
  id: int("id").primaryKey(),
  artworkEngine: mysqlEnum("artwork_engine", ["canvas", "svg"]).default("canvas").notNull(),
  mode: mysqlEnum("mode", ["off", "on", "scheduled"]).default("off").notNull(),
  startsAt: bigint("starts_at", { mode: "number" }),
  endsAt: bigint("ends_at", { mode: "number" }),
  updatedBy: int("updated_by").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
});
