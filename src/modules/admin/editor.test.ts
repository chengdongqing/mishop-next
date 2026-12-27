import { it, expect, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { getEditor, saveCatalog } from "./editor";
import { changePublication } from "./publish";
import { searchProducts, findProductDetails } from "@/modules/products/read";
import { readCart, readCheckout } from "@/modules/cart/read";
import { cartIssue } from "@/modules/cart/state";
import { defaultSku, selectVariant, variantOptions } from "@/modules/products/variants";
import { validateCatalog } from "@/modules/products/maintenance";
import { findBricks } from "@/modules/storefront/content";
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 7 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
vi.mock("@/modules/products/search-revision", () => ({ invalidateCatalogSearch: async () => {} }));

function variant(color: string, version: string, price: string, stocks: number) {
  return {
    name: color + version,
    attributes: [
      { name: "颜色", value: color },
      { name: "版本", value: version },
    ],
    price,
    originalPrice: null,
    costPrice: "5.00",
    limits: 2,
    stocks,
  };
}
const draft = {
  name: "测试商品",
  description: "测试简介",
  categoryId: 1,
  variants: [variant("白色", "小", "109.00", 0), variant("蓝色", "大", "9.90", 3)],
};
it("拒绝重复、缺维度、超精度价格、负库存与无效限购", () => {
  const [a, b] = draft.variants;
  for (const row of [
    { ...a, name: "另一名称" },
    { ...b, attributes: b.attributes.slice(1) },
    { ...b, price: "0.011" },
    { ...b, price: "0" },
    { ...b, price: "abc" },
    { ...b, stocks: -1 },
    { ...b, limits: 0 },
  ]) {
    expect(validateCatalog({ ...draft, variants: [a, row] }).ok).toBe(false);
  }
});
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "补录与发布权限独立，首页、搜索、详情、购物车与结算读取同一规格价格，冲突和日志故障不覆盖数据",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      // MySQL does not infer functional dependencies from synthetic temporary tables.
      await client.query(
        "SET SESSION sql_mode=REPLACE(@@SESSION.sql_mode,'ONLY_FULL_GROUP_BY','')",
      );
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.products,
        schema.productSkus,
        schema.productSkuCosts,
        schema.productCategories,
        schema.productLabels,
        schema.productLabelRelations,
        schema.adminReaders,
        schema.publicationEvents,
        schema.catalogEditEvents,
        schema.cartItems,
        schema.orderItems,
        schema.layoutBricks,
        schema.layoutBrickTabs,
        schema.layoutBrickTabItems,
        schema.banners,
      );
      await client.query(
        "CREATE TEMPORARY TABLE flash_sale_sessions(id BIGINT UNSIGNED PRIMARY KEY, title VARCHAR(120), enabled BOOLEAN, starts_at DATETIME(3), ends_at DATETIME(3))",
      );
      await client.query(
        "CREATE TEMPORARY TABLE flash_sale_items(id BIGINT UNSIGNED PRIMARY KEY, session_id BIGINT UNSIGNED, sku_id BIGINT UNSIGNED, price DECIMAL(10,2), capacity INT, reserved INT, per_user_limit INT NULL)",
      );
      await client.query(
        "CREATE TEMPORARY TABLE flash_sale_allocations(item_id BIGINT UNSIGNED,user_id INT,quantity INT,released_at DATETIME(3))",
      );
      await client.query(
        "CREATE TEMPORARY TABLE product_customization_configs(product_id INT,published_revision INT NULL)",
      );
      await client.query("ALTER TABLE product_sku_costs ADD PRIMARY KEY(sku_id)");
      await client.query(
        "ALTER TABLE product_skus MODIFY attribute_revision INT UNSIGNED NOT NULL DEFAULT 1",
      );
      await client.query(
        "ALTER TABLE cart_items MODIFY attribute_revision INT UNSIGNED NOT NULL DEFAULT 1",
      );
      await client.query(
        "INSERT INTO products(id,name,category_id,enabled,picture_url,price,detail_mode) VALUES (1,'样品',1,0,'/sample.png',0,'static')",
      );
      await client.query("INSERT INTO product_categories(id,name,parent_id) VALUES (1,'手机',0)");
      await client.query(
        "INSERT INTO product_labels(id,name,category_id) VALUES(1,'旗舰',1),(2,'其他',2)",
      );
      await client.query("INSERT INTO layout_bricks(id,name) VALUES (1,'手机')");
      await client.query("INSERT INTO layout_brick_tabs(id,parent_id,name) VALUES(1,1,'热门')");
      await client.query("INSERT INTO layout_brick_tab_items(parent_id,product_id) VALUES(1,1)");
      await client.query(
        "INSERT INTO admin_readers(user_id,can_publish,can_edit_catalog,can_read_catalog) VALUES (7,1,0,1)",
      );
      const first = await getEditor(1);
      const publish = (version: string) =>
        changePublication({ productId: 1, expected: false, version });
      expect((await publish(first.version)).ok).toBe(false);
      expect((await saveCatalog(1, first.version, draft, [1])).ok).toBe(false);
      await client.query("UPDATE admin_readers SET can_edit_catalog=1,can_publish=0");
      expect((await saveCatalog(1, first.version, draft, [2])).ok).toBe(false);
      const saved = await saveCatalog(
        1,
        first.version,
        {
          ...draft,
          detailMode: "dynamic",
          detailTemplate: "legacy-ultra",
          staticDetails: [{ name: "详情", children: ["/info.png"] }],
          variants: draft.variants.map((v) => ({
            ...v,
            pictureUrl: "/sku.png",
            gallery: ["/gallery.png"],
          })),
        },
        [1],
      );
      expect(saved.ok).toBe(true);
      const view = await getEditor(1);
      expect(view.snapshot.labelIds).toEqual([1]);
      expect((await saveCatalog(1, first.version, draft, [1])).ok).toBe(false);
      expect((await saveCatalog(1, view.version, draft, [1])).ok).toBe(false);
      expect((await publish(view.version)).ok).toBe(false);
      await client.query("UPDATE admin_readers SET can_publish=1");
      expect((await publish(first.version)).ok).toBe(false);
      expect(await publish(view.version)).toMatchObject({ ok: true });
      expect((await findBricks())[0].children[0].children[0].price).toBe("9.90");
      expect((await searchProducts({ labelId: 1 })).data[0]).toMatchObject({
        price: "9.90",
        hasMultipleSkus: true,
      });
      const detail = await findProductDetails("1");
      expect(detail!.skus[0]).not.toHaveProperty("costPrice");
      expect(detail).toMatchObject({
        detailMode: "dynamic",
        detailTemplate: "legacy-ultra",
        staticDetails: [{ name: "详情", children: ["/info.png"] }],
      });
      expect(detail!.skus[0]).toMatchObject({ pictureUrl: "/sku.png", gallery: ["/gallery.png"] });
      expect((await getEditor(1)).snapshot.variants.every((row) => row.costPrice === "5.00")).toBe(
        true,
      );
      const skus = detail!.skus;
      const selected = defaultSku(skus);
      expect(selected.name).toBe("蓝色大");
      expect(variantOptions(skus, selected)[1].children).toEqual(["大"]);
      expect(selectVariant(skus, selected, "颜色", "白色").name).toBe("白色小");
      await client.query(
        "INSERT INTO cart_items(user_id,product_id,sku_id,quantity,checked) VALUES(8,1,?,2,1)",
        [selected.id],
      );
      expect((await readCart(db, 8))[0].price).toBe("9.90");
      expect((await readCheckout(db, 8))?.products[0].subtotal).toBe("19.8");
      const live = await getEditor(1);
      expect(live.snapshot.enabled).toBe(true);
      const changedSku = (patch: Partial<(typeof live.snapshot.variants)[number]>) =>
        live.snapshot.variants.map((row) => (row.id === selected.id ? { ...row, ...patch } : row));
      const alteredIdentity = await saveCatalog(
        1,
        live.version,
        { ...live.snapshot, variants: changedSku({ name: "Different identity" }) },
        [1],
      );
      expect(alteredIdentity).toMatchObject({
        ok: false,
        error: "上架商品不能修改分类、访问标识或规格身份，请先下架",
      });
      await client.query(
        "INSERT INTO flash_sale_sessions VALUES(1,'Future promotion',1,UTC_TIMESTAMP(3)+INTERVAL 1 DAY,UTC_TIMESTAMP(3)+INTERVAL 2 DAY)",
      );
      await client.query("INSERT INTO flash_sale_items VALUES(1,1,?,9.00,2,0,NULL)", [selected.id]);
      expect(
        await saveCatalog(
          1,
          live.version,
          { ...live.snapshot, variants: changedSku({ price: "8.50" }) },
          [1],
        ),
      ).toMatchObject({ ok: false, error: "普通售价必须高于已启用的闪购价，请先调整闪购活动" });
      // Catalog editing permission alone may maintain a live listing; publishing
      // permission is not a prerequisite for saving its daily fields.
      await client.query("UPDATE admin_readers SET can_publish=0");
      expect(
        await saveCatalog(
          1,
          live.version,
          {
            ...live.snapshot,
            description: "Updated while published",
            variants: changedSku({ price: "11.90", stocks: 2 }),
          },
          [1],
        ),
      ).toMatchObject({ ok: true });
      await client.query("UPDATE admin_readers SET can_publish=1");
      const liveUpdated = await getEditor(1);
      expect(liveUpdated.snapshot.enabled).toBe(true);
      expect(liveUpdated.snapshot.variants.find((row) => row.id === selected.id)).toMatchObject({
        price: "11.90",
        stocks: 2,
        attributeRevision: 1,
      });
      expect((await readCart(db, 8))[0].price).toBe("11.90");
      expect((await readCheckout(db, 8))?.products[0].subtotal).toBe("23.8");
      await client.query("UPDATE product_skus SET stocks=1 WHERE id=?", [selected.id]);
      expect(await saveCatalog(1, liveUpdated.version, liveUpdated.snapshot, [1])).toMatchObject({
        ok: false,
        error: "商品资料或库存已变化，请刷新后重新核对",
      });
      expect(
        (await getEditor(1)).snapshot.variants.find((row) => row.id === selected.id)?.stocks,
      ).toBe(1);
      expect((await changePublication({ productId: 1, expected: true })).ok).toBe(true);
      expect(cartIssue((await readCart(db, 8))[0])).toBe("商品已下架");
      expect(await readCheckout(db, 8)).toBeNull();
      const beforeAttribute = await getEditor(1);
      await client.query(
        "INSERT INTO order_items(order_id,sku_id,sku_name,sku_attributes) VALUES(99,?,?,?)",
        [selected.id, selected.name, JSON.stringify(selected.attributes)],
      );
      const editedVariants = beforeAttribute.snapshot.variants.map((row) =>
        row.id === selected.id
          ? {
              ...row,
              attributes: row.attributes.map((a, i) => (i === 0 ? { ...a, value: "深蓝色" } : a)),
            }
          : row,
      );
      expect(
        (
          await saveCatalog(
            1,
            beforeAttribute.version,
            { ...beforeAttribute.snapshot, variants: editedVariants },
            [1],
          )
        ).ok,
      ).toBe(true);
      const edited = await getEditor(1);
      expect(edited.snapshot.variants.find((row) => row.id === selected.id)).toMatchObject({
        id: selected.id,
        attributeRevision: 2,
        attributes: [
          { name: "颜色", value: "深蓝色" },
          { name: "版本", value: "大" },
        ],
      });
      expect((await db.select().from(schema.orderItems))[0].skuAttributes).toEqual(
        selected.attributes,
      );
      expect(cartIssue((await readCart(db, 8))[0])).toContain("规格已变化");
      expect((await publish(edited.version)).ok).toBe(true);
      expect(await readCheckout(db, 8)).toBeNull();
      expect((await changePublication({ productId: 1, expected: true })).ok).toBe(true);
      const fresh = await getEditor(1);
      await client.query("UPDATE product_skus SET stocks=0");
      expect((await saveCatalog(1, fresh.version, fresh.snapshot, [1])).ok).toBe(false);
      const empty = await getEditor(1);
      expect((await publish(empty.version)).ok).toBe(false);
      await client.query("ALTER TABLE catalog_edit_events ADD COLUMN forced_failure INT NOT NULL");
      await expect(
        saveCatalog(1, empty.version, { ...empty.snapshot, name: "不应写入" }, [1]),
      ).rejects.toThrow();
      expect((await getEditor(1)).snapshot.name).toBe("测试商品");
      expect((await client.query("SELECT actor_id FROM catalog_edit_events"))[0]).toEqual([
        { actor_id: 7 },
        { actor_id: 7 },
        { actor_id: 7 },
      ]);
    } finally {
      await client.end();
    }
  },
);
