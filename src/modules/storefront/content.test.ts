import { it, expect, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { getTableConfig } from "drizzle-orm/mysql-core";
import * as schema from "@/lib/schema";
import { findBannersByType, findBricks, findHeaderNavs, findHeroCategories } from "./content";
import { BannerType } from "@/enums/banner";
import { findProductDetails, findProductIntroduction } from "@/modules/products/read";
import { PUBLIC_TAGS, expirePublicTags, contentCacheTags } from "@/modules/storefront/public-cache";
const entries = new Map<string, { value: unknown; tags: string[] }>();
vi.mock("next/cache", () => ({
  unstable_cache:
    (read: () => Promise<unknown>, key: string[], options: { tags: string[] }) => async () => {
      const id = JSON.stringify(key);
      if (entries.has(id)) return entries.get(id)!.value;
      const value = await read();
      entries.set(id, { value, tags: options.tags });
      return value;
    },
  updateTag: (tag: string) => {
    for (const [key, entry] of entries) if (entry.tags.includes(tag)) entries.delete(key);
  },
}));

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "首页按栏目独立限量，过滤下架商品，合并重复横幅查询",
  async () => {
    const pool = mysql.createPool({ uri: process.env.TEST_DATABASE_URL!, connectionLimit: 1 });
    const previous = globalThis.mishopDatabase;
    try {
      entries.clear();
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("DATABASE_URL", process.env.TEST_DATABASE_URL!);
      const calls: string[] = [];
      globalThis.mishopDatabase = drizzle({
        client: pool,
        schema,
        mode: "default",
        logger: {
          logQuery(sql) {
            calls.push(sql);
          },
        },
      });
      for (const table of [
        schema.layoutHeaderNavs,
        schema.layoutHeaderNavItems,
        schema.layoutHeroCategories,
        schema.layoutHeroCategoryItems,
        schema.productLabels,
        schema.productCategories,
        schema.products,
        schema.productSkus,
        schema.layoutBricks,
        schema.layoutBrickTabs,
        schema.layoutBrickTabItems,
        schema.banners,
      ]) {
        const { name, columns } = getTableConfig(table);
        const fields = columns.map((c) =>
          c.name === "id"
            ? "id INT AUTO_INCREMENT PRIMARY KEY"
            : `\`${c.name}\` ${c.getSQLType()} NULL`,
        );
        await pool.query(`CREATE TEMPORARY TABLE ${name} (${fields.join(",")}) ENGINE=InnoDB`);
      }
      await pool.query("INSERT INTO products(id,name,picture_url,price,enabled) VALUES ?", [
        Array.from({ length: 12 }, (_, i) => [i + 1, "商品" + i, "/a.png", 10, i !== 0]),
      ]);
      await pool.query(
        "INSERT INTO layout_header_navs(id,name,translations) VALUES (1,'Xiaomi手机',JSON_OBJECT('en',JSON_OBJECT('name','Xiaomi phones'))),(2,'REDMI手机',NULL)",
      );
      await pool.query(
        "INSERT INTO layout_bricks(id,name,translations) VALUES (1,'手机',JSON_OBJECT('zh-TW',JSON_OBJECT('name','手機'))),(2,'智能穿戴',NULL)",
      );
      await pool.query(
        "INSERT INTO layout_hero_categories(id,name,translations) VALUES (1,'手机',JSON_OBJECT('ar',JSON_OBJECT('name','هواتف'))),(2,'电视',NULL)",
      );
      await pool.query(
        "INSERT INTO layout_brick_tabs(id,parent_id,name,translations) VALUES (1,1,NULL,NULL),(2,2,'耳机',JSON_OBJECT('zh-TW',JSON_OBJECT('name','耳機')))",
      );
      for (const table of ["layout_header_nav_items", "layout_brick_tab_items"])
        await pool.query(`INSERT INTO ${table}(parent_id,product_id) VALUES ?`, [
          Array.from({ length: 12 }, (_, i) => [i === 11 ? 2 : 1, i + 1]),
        ]);
      await pool.query(
        "INSERT INTO product_categories(id,parent_id,name,picture_url,translations) VALUES (8,6,'箱包','/category.png',JSON_OBJECT('ar',JSON_OBJECT('name','حقائب')))",
      );
      await pool.query(
        "INSERT INTO product_labels(id,category_id,name,picture_url) VALUES (7,8,'标签','/label.png')",
      );
      await pool.query(
        "INSERT INTO layout_hero_category_items(parent_id,type,associated_id) VALUES (1,'label',7),(1,'product',1),(2,'category',8),(2,'product',2)",
      );
      await pool.query(
        "INSERT INTO banners(type,enabled,src) VALUES ('home_banner',1,'a'),('home_banner',0,'b')",
      );
      const navs = await findHeaderNavs();
      expect(navs.map((n) => n.children?.length)).toEqual([6, 1]);
      expect(navs[0].children?.[0].id).toBe(2);
      const categories = await findHeroCategories();
      expect(categories[0].children).toMatchObject([
        { categoryId: 8, parentCategoryId: 6, name: "标签" },
      ]);
      expect(categories[1].children.map((c) => c.name)).toEqual(["箱包", "商品1"]);
      const bricks = await findBricks();
      expect(bricks.map((b) => b.children[0].children.length)).toEqual([8, 1]);
      const banners = findBannersByType(BannerType.HOME_BANNER, 2);
      expect(await banners).toHaveLength(1);
      expect((await banners)[0].src).toBe("a");
      // Compatibility schema probes are separate from catalog data reads.
      // React request memoization does not apply when invoking directly in a test.
      expect(calls.filter((query) => /information_schema\.columns/i.test(query))).toHaveLength(3);
      expect(calls.filter((query) => !/information_schema\.columns/i.test(query))).toHaveLength(11);
      const cold = calls.length;
      expect((await findHeaderNavs("en")).map((n) => n.name)).toEqual([
        "Xiaomi phones",
        "REDMI手机",
      ]);
      const arabicCategories = await findHeroCategories("ar");
      expect(arabicCategories.map((c) => c.name)).toEqual(["هواتف", "电视"]);
      expect(arabicCategories[1].children[0].name).toBe("حقائب");
      const traditionalBricks = await findBricks("zh-TW");
      expect(traditionalBricks.map((b) => b.name)).toEqual(["手機", "智能穿戴"]);
      expect(traditionalBricks.map((b) => b.children[0].name)).toEqual([null, "耳機"]);
      expect(await findBannersByType(BannerType.HOME_BANNER, 2)).toHaveLength(1);
      expect(calls.length - cold).toBe(3);
      // Without touching cache: hide a product and change a price/stock immediately.
      await pool.query("UPDATE products SET enabled=0 WHERE id=2");
      await pool.query("UPDATE products SET price=22 WHERE id=3");
      await pool.query(
        "INSERT INTO product_skus(id, product_id,name,price,stocks,attributes,attribute_revision,gallery,picture_url) VALUES (300,3,'SKU',22,1,JSON_ARRAY(JSON_OBJECT('name','Color','value','Blue')),2,JSON_ARRAY(),'/a.png')",
      );
      expect((await findHeaderNavs())[0].children?.[0]).toMatchObject({ id: 3, price: "22.00" });
      expect((await findHeroCategories())[1].children.map((c) => c.name)).toEqual(["箱包"]);
      expect((await findBricks())[0].children[0].children[0]).toMatchObject({
        id: 3,
        price: "22.00",
        availability: "available",
      });
      const detail = await findProductDetails("3");
      expect(detail?.skus[0]).toMatchObject({
        id: 300,
        price: "22.00",
        stocks: 1,
        attributeRevision: 2,
      });
      await pool.query("UPDATE products SET description='edited introduction' WHERE id=3");
      await pool.query(
        "UPDATE product_skus SET price=23,stocks=0,attribute_revision=3 WHERE id=300",
      );
      const warm = await findProductDetails("3");
      expect(warm?.description).not.toBe("edited introduction");
      expect((await findProductIntroduction(3, "on-demand"))?.description).toBe(
        "edited introduction",
      );
      expect(warm?.skus[0]).toMatchObject({ price: "23.00", stocks: 0, attributeRevision: 3 });
      expirePublicTags([PUBLIC_TAGS.product(3)]);
      expect((await findProductDetails("3"))?.description).toBe("edited introduction");
      await pool.query("UPDATE products SET enabled=0 WHERE id=3");
      expect(await findProductDetails("3")).toBeNull();
      await pool.query("UPDATE banners SET src='edited banner' WHERE src='a'");
      expect((await findBannersByType(BannerType.HOME_BANNER, 2))[0].src).toBe("a");
      expirePublicTags(contentCacheTags("banner"));
      expect((await findBannersByType(BannerType.HOME_BANNER, 2))[0].src).toBe("edited banner");
    } finally {
      vi.unstubAllEnvs();
      entries.clear();
      globalThis.mishopDatabase = previous;
      await pool.end();
    }
  },
);
