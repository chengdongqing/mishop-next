import { seedTranslations, seedAttributeTranslations } from "./translations";
import { sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { Transaction } from "@/infrastructure/database";
import { OrderStatus, PaymentMethod } from "@/enums/order";
import {
  afterSaleEvents,
  afterSaleRequests,
  cartItems,
  favoriteProducts,
  orderEvents,
  orderItems,
  orderReviews,
  orders,
  productCategories,
  productReviews,
  products,
  productSkus,
  shippingAddresses,
  users,
} from "@/lib/schema";
import { paymentAttempts } from "@/modules/payments/schema";
import { validatePresentation } from "@/modules/customization/product-presentation-model";
import campaign from "@/docs/examples/pod-campaign-text.json";

/** Stable, unmistakably synthetic records for a freshly initialized local
 * database only. Never call this against a database already in use. */
export const demoIds = { standard: 910001, customization: 910002, flash: 910003, launch: 910004 };
const recipient = {
  recipientName: "本地演示收件人（请勿发货）",
  recipientPhone: "00000000000",
  recipientAddress: "本地测试地址（虚构，不可投递）",
};
const units = [
  {
    id: demoIds.standard,
    name: "本地演示 · 普通杯",
    slug: "demo-cup",
    price: "29.90",
    image: "/pod-demo/mug.svg",
    enabled: true,
    stocks: 80,
  },
  {
    id: demoIds.customization,
    name: "本地演示 · 个性化杯",
    slug: "demo-personalized-mug",
    price: "39.90",
    image: "/pod-demo/mug.svg",
    enabled: false,
    stocks: 0,
  },
  {
    id: demoIds.flash,
    name: "本地演示 · 限时抢购",
    slug: "demo-flash-sale",
    price: "49.90",
    image: "/pod-demo/shirt.svg",
    enabled: true,
    stocks: 50,
  },
  {
    id: demoIds.launch,
    name: "本地演示 · 新品首发",
    slug: "demo-product-launch",
    price: "59.90",
    image: "/pod-demo/shirt.svg",
    enabled: true,
    stocks: 50,
  },
] as const;
const dateTime = (date: Date) => date.toISOString().slice(0, 23).replace("T", " ");

export async function seedDemoData(db: Transaction, now: Date = new Date()) {
  const current = now.getTime();
  const day = 86_400_000;
  await db.insert(productCategories).values({
    id: 910001,
    name: "本地功能演示",
    translations: seedTranslations("demo", { name: "本地功能演示" }),
    sortNo: 999,
  });
  await db.insert(products).values(
    units.map((item, index) => ({
      id: item.id,
      name: item.name,
      slug: item.slug,
      categoryId: 910001,
      pictureUrl: item.image,
      description: "本地开发合成示例，非真实商品或交易。",
      translations: seedTranslations("demo", {
        name: item.name,
        description: "本地开发合成示例，非真实商品或交易。",
      }),
      attributeTranslations: seedAttributeTranslations(item.id),
      price: item.price,
      enabled: item.enabled,
      sortNo: 1000 + index,
      ...(item.id === demoIds.launch
        ? {
            launchStatus: "scheduled" as const,
            launchStartsAt: dateTime(new Date(current + 7 * day)),
          }
        : {}),
    })),
  );
  await db.insert(productSkus).values(
    units.map((item) => ({
      id: item.id,
      productId: item.id,
      name: "演示规格",
      translations: seedTranslations("demo", { name: "演示规格" }),
      price: item.price,
      pictureUrl: item.image,
      gallery: [item.image],
      attributes: [{ name: "规格", value: "示例" }],
      stocks: item.stocks,
      attributeRevision: 1,
    })),
  );

  // All editable buyer data is on the operator-created local owner, who can
  // sign into both storefront and admin using the explicitly configured password.
  // A second disabled customer has no credentials, phone, or email.
  await db.insert(users).values({ id: 2, name: "本地演示客户（未启用）", enabled: false });
  await db.insert(shippingAddresses).values({
    id: 1,
    userId: 1,
    recipientName: recipient.recipientName,
    recipientPhone: recipient.recipientPhone,
    city: [
      { code: "500000", name: "重庆" },
      { code: "500100", name: "重庆市" },
      { code: "500105", name: "江北区" },
    ],
    address: recipient.recipientAddress,
    label: "仅测试",
  });
  const standard = units[0];
  await db.insert(cartItems).values({
    userId: 1,
    productId: standard.id,
    skuId: standard.id,
    quantity: 1,
    attributeRevision: 1,
  });
  await db.insert(favoriteProducts).values({
    userId: 1,
    productId: standard.id,
    productName: standard.name,
    productSlug: standard.slug,
    skuId: standard.id,
    skuName: "演示规格",
    pictureUrl: standard.image,
    price: standard.price,
  });

  // Historical synthetic settlements are explicitly distinguishable from real
  // payments. No real provider IDs, signature evidence, notifications, refunds,
  // pending payment URLs, or production/print jobs are seeded. A separate unpaid example has no ledger.
  const examples = [
    { id: 910001, suffix: "COMPLETED", status: OrderStatus.COMPLETED },
    { id: 910002, suffix: "REVIEWED", status: OrderStatus.COMPLETED, reviewed: true },
    { id: 910003, suffix: "CANCELED", status: OrderStatus.CANCELED },
    { id: 910004, suffix: "PACKING", status: OrderStatus.PENDING_PACKING },
    { id: 910005, suffix: "DELIVERY", status: OrderStatus.PENDING_DELIVERY },
    { id: 910006, suffix: "AFTERSALE", status: OrderStatus.COMPLETED, activeAfterSale: true },
  ];
  // A fresh unpaid order is useful while developing checkout; omit it if any
  // genuine payment channel was enabled by the operator before initialization.
  if (
    ![
      process.env.MISHOP_PAYMENT_ENABLED,
      process.env.MISHOP_WECHAT_PAY_ENABLED,
      process.env.MISHOP_ALIPAY_ENABLED,
    ].includes("true")
  )
    examples.push({ id: 910007, suffix: "PENDING", status: OrderStatus.PENDING_PAYMENT });
  for (const sample of examples) {
    const pending = sample.status === OrderStatus.PENDING_PAYMENT;
    const createdAt = pending ? now : new Date(current - 5 * day);
    const canceled = sample.status === OrderStatus.CANCELED;
    const unpaid = canceled || pending;
    const paidAt = unpaid ? null : new Date(current - 5 * day + 60_000);
    const shipped =
      sample.status === OrderStatus.COMPLETED || sample.status === OrderStatus.PENDING_DELIVERY;
    const reference = unpaid ? null : "SIMULATED-DEMO-" + sample.suffix;
    await db.insert(orders).values({
      id: sample.id,
      orderNumber: "DEMO-" + sample.suffix,
      userId: 1,
      productsCount: 1,
      productsAmount: standard.price,
      shippingFee: "0.00",
      discountAmount: "0.00",
      payableAmount: standard.price,
      ...recipient,
      status: sample.status,
      isReviewed: sample.reviewed ?? false,
      createdAt,
      paymentMethod: unpaid ? null : PaymentMethod.WECHAT_PAY,
      paymentTime: paidAt,
      paymentOrderNumber: reference,
      // Never display a fake carrier/tracking identity as a real shipment.
      expressCompany: shipped ? "SIMULATED" : null,
      expressNumber: shipped ? "SIMULATED-DEMO-" + sample.suffix : null,
    });
    await db.insert(orderItems).values({
      orderId: sample.id,
      productId: standard.id,
      productName: standard.name,
      productSlug: standard.slug,
      skuId: standard.id,
      skuName: "演示规格",
      skuAttributes: [{ name: "规格", value: "示例" }],
      pictureUrl: standard.image,
      price: standard.price,
      quantity: 1,
      subtotal: standard.price,
      createdAt,
    });
    await db.insert(orderEvents).values({
      orderId: sample.id,
      userId: 1,
      createdAt,
      paymentAt: paidAt,
      packingAt: shipped ? new Date(current - 4 * day) : null,
      shippedAt: shipped ? new Date(current - 3 * day) : null,
      completedAt: sample.status === OrderStatus.COMPLETED ? new Date(current - day) : null,
      canceledAt: canceled ? new Date(createdAt.getTime() + 600_000) : null,
    });
    if (pending)
      await db.execute(
        sql`UPDATE product_skus SET stocks=stocks-1 WHERE id=${standard.id} AND stocks>0`,
      );
    if (reference)
      await db.insert(paymentAttempts).values({
        orderId: sample.id,
        activeOrderId: sample.id,
        provider: "wechat_pay",
        merchantTradeNo: reference,
        amountMinor: 2990,
        currency: "CNY",
        state: "simulated",
        expiresAt: new Date(createdAt.getTime() + 30 * 60_000),
        createdAt,
      });
    if (sample.reviewed) {
      await db.insert(productReviews).values({
        orderId: sample.id,
        productId: standard.id,
        userId: 1,
        rating: 5,
        content: "本地演示评价（合成测试数据）",
        isAnonymous: true,
      });
      await db.insert(orderReviews).values({
        orderId: sample.id,
        userId: 1,
        packagingRating: 5,
        speedRating: 4,
        serviceRating: 5,
        content: "本地演示服务评价",
        isAnonymous: true,
      });
    }
    if (sample.activeAfterSale) {
      const [{ id }] = await db
        .insert(afterSaleRequests)
        .values({
          orderId: sample.id,
          userId: 1,
          kind: "return_refund",
          state: "requested",
          reason: "本地模拟售后申请（请勿真实退款或发货）",
          amount: standard.price,
        })
        .$returningId();
      await db.insert(afterSaleEvents).values({
        requestId: id,
        actorId: 1,
        actorType: "customer",
        next: "requested",
        note: "本地初始化合成示例",
      });
    }
  }
  // An active flash sale uses real schema constraints and no fake allocations.
  await db.execute(sql`INSERT INTO flash_sale_sessions(id,title,translations,starts_at,ends_at,enabled)
    VALUES(910001,'本地演示 · 限时抢购',${JSON.stringify(seedTranslations("demo", { title: "本地演示 · 限时抢购" }))},${dateTime(new Date(current - 60_000))},${dateTime(new Date(current + 7 * day))},TRUE)`);
  await db.execute(sql`INSERT INTO flash_sale_items(id,session_id,sku_id,price,capacity,reserved,per_user_limit)
    VALUES(910001,910001,${demoIds.flash},29.90,20,0,2)`);

  // The checked-in synthetic template contains no external material. Keep it
  // editable as an unpublished, zero-stock draft; never fabricate a frozen
  // production/preview proof. The normal admin publish workflow validates it.
  const epoch = Math.floor(current / 1000);
  const template = structuredClone(
    campaign.products[0].printAreas[0].artwork.document.templates[0],
  );
  template.layers = template.layers.filter((layer) => ["text", "color"].includes(layer.type));
  const design = {
    id: 2,
    name: "本地示例 · 姓名定制",
    width: 500,
    high: 300,
    style: "PNG-RGB",
    type: "image",
    status: "0",
    publish: false,
    createtime: epoch,
    updatetime: epoch,
    templates: [template],
    clipart_categories: [],
  };
  // Render only the repository's checked-in synthetic mug illustration. The
  // administrator runs this explicit local initializer; resulting media is
  // trusted local admin-provisioned content, not an imported or buyer upload.
  const mockupBytes = await sharp(await readFile(join(process.cwd(), "public/pod-demo/mug.svg")))
    .resize(800, 800)
    .png()
    .toBuffer();
  const mockupKey = createHash("sha256").update(mockupBytes).digest("hex");
  const mockupUrl = "/api/customization/media/" + mockupKey;
  const media = {
    id: 3,
    key: mockupKey,
    mime: "image/png",
    name: "本地合成样机.png",
    upload_scope: "admin",
    width: 800,
    height: 800,
  };
  const presentation = validatePresentation(
    {
      version: 1,
      configurationName: "本地功能演示",
      display: {
        formMode: "inline",
        previewButton: true,
        mobilePreview: true,
        previewQuality: 0.8,
      },
      regions: [{ artworkId: 2, widthMm: (500 * 25.4) / 300, heightMm: 25.4, dpi: 300 }],
      skuRules: [{ skuId: demoIds.customization, designs: [{ artworkId: 2, templateId: 1 }] }],
      mockups: [
        {
          id: 1,
          name: "本地合成杯样机",
          imageUrl: mockupUrl,
          width: 800,
          height: 800,
          skuIds: [demoIds.customization],
          layers: [
            {
              id: 1,
              artworkId: 2,
              left: 230,
              top: 310,
              width: 290,
              height: 174,
              angle: 0,
              opacity: 1,
              originX: "left",
              originY: "top",
            },
          ],
        },
      ],
    },
    [
      {
        id: 2,
        name: design.name,
        width: 500,
        height: 300,
        templates: [{ id: 1, name: template.name }],
      },
    ],
    [
      {
        id: demoIds.customization,
        name: "演示规格",
        imageUrl: units[1].image,
        galleryUrls: [units[1].image],
      },
    ],
    units[1].image,
  );
  await db.execute(sql`INSERT INTO customization_media(media_key,mime,bytes)
    VALUES(${mockupKey},'image/png',${mockupBytes})`);
  await db.execute(sql`INSERT INTO customization_records(collection,id,payload)
    VALUES('custom_template',2,${JSON.stringify(design)}),('media',3,${JSON.stringify(media)})`);
  await db.execute(sql`UPDATE customization_meta SET next_id=4 WHERE id=1`);
  await db.execute(sql`INSERT INTO product_customization_configs(product_id,revision,updated_by)
    VALUES(${demoIds.customization},1,1)`);
  await db.execute(sql`INSERT INTO product_customization_designs(product_id,artwork_id,position)
    VALUES(${demoIds.customization},2,0)`);
  await db.execute(sql`INSERT INTO product_customization_presentation(product_id,draft)
    VALUES(${demoIds.customization},${JSON.stringify(presentation)})`);
}
