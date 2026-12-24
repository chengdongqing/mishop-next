import { it, expect } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { getTableConfig } from "drizzle-orm/mysql-core";
import * as schema from "@/lib/schema";
import { findBricks, findHeaderNavs, findHeroCategories } from "./layout";
import { findBannersByType } from "./banners";
import { BannerType } from "@/enums/banner";

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "首页按栏目独立限量，过滤下架商品，合并重复横幅查询",
  async () => {
    const pool = mysql.createPool({ uri: process.env.TEST_DATABASE_URL!, connectionLimit: 1 });
    const previous = globalThis.mishopDatabase;
    try {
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
      for (const table of ["layout_header_navs", "layout_bricks", "layout_hero_categories"])
        await pool.query(`INSERT INTO ${table}(id,name) VALUES (1,'A'),(2,'B')`);
      await pool.query(
        "INSERT INTO layout_brick_tabs(id,parent_id,name) VALUES (1,1,'A'),(2,2,'B')",
      );
      for (const table of ["layout_header_nav_items", "layout_brick_tab_items"])
        await pool.query(`INSERT INTO ${table}(parent_id,product_id) VALUES ?`, [
          Array.from({ length: 12 }, (_, i) => [i === 11 ? 2 : 1, i + 1]),
        ]);
      await pool.query(
        "INSERT INTO product_categories(id,parent_id,name,picture_url) VALUES (8,6,'分类','/category.png')",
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
      expect(categories[1].children.map((c) => c.name)).toEqual(["分类", "商品1"]);
      const bricks = await findBricks();
      expect(bricks.map((b) => b.children[0].children.length)).toEqual([8, 1]);
      const banners = findBannersByType(BannerType.HOME_BANNER, 2);
      expect(await banners).toHaveLength(1);
      expect((await banners)[0].src).toBe("a");
      expect(calls).toHaveLength(8);
    } finally {
      globalThis.mishopDatabase = previous;
      await pool.end();
    }
  },
);
