import { expect, it, vi } from "vite-plus/test";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { temporaryTables } from "@/tests/temporary-tables";
import { getDatabase } from "@/infrastructure/database";
import { readAdminVideos, readHomeContent, saveContent } from "./content";
import { findQuickLinks, findVideos } from "@/modules/storefront/content";

vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 42 }));
vi.mock("@/infrastructure/database", () => ({ getDatabase: vi.fn() }));
it.skipIf(!process.env.TEST_DATABASE_URL)(
  "内容编辑使用既有实体、授权、关联校验及发布状态",
  async () => {
    const client = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      const db = drizzle({ client, schema, mode: "default" });
      vi.mocked(getDatabase).mockReturnValue(db as unknown as ReturnType<typeof getDatabase>);
      await temporaryTables(
        client,
        schema.adminReaders,
        schema.banners,
        schema.layoutQuickLinks,
        schema.videos,
        schema.contentEditEvents,
        schema.layoutBricks,
        schema.layoutBrickTabs,
        schema.layoutBrickTabItems,
        schema.layoutHeaderNavs,
        schema.layoutHeaderNavItems,
        schema.layoutHeroCategories,
        schema.layoutHeroCategoryItems,
        schema.products,
        schema.productCategories,
        schema.productLabels,
      );
      await client.query("INSERT INTO admin_readers(user_id,can_manage_content) VALUES(42,1)");
      await client.query("INSERT INTO products(id,name,enabled) VALUES(9,'商品',1)");
      const video = {
        kind: "video",
        title: "演示视频",
        videoUrl: "/v.mp4",
        coverUrl: "/cover.png",
        description: "演示",
        translations: { en: { title: "Demo", description: "Explanation" }, ar: { title: "عرض" } },
        sortNo: 0,
        enabled: true,
      };
      expect((await saveContent(video)).ok).toBe(false);
      await client.query("UPDATE admin_readers SET can_manage_videos=1");
      expect((await saveContent(video)).ok).toBe(true);
      const [row] = await readAdminVideos();
      expect(row.title).toBe("演示视频");
      expect(await findVideos()).toHaveLength(1);
      expect((await findVideos(undefined, "en"))[0]).toMatchObject({
        title: "Demo",
        description: "Explanation",
      });
      expect(
        (
          await saveContent({
            ...video,
            id: row.id,
            expectedLocalizedBase: { title: "旧默认中文" },
          })
        ).ok,
      ).toBe(false);
      expect((await findVideos(undefined, "ar"))[0]).toMatchObject({
        title: "عرض",
        description: "演示",
      });
      expect(
        (
          await saveContent({
            ...video,
            id: row.id,
            expectedTranslations: { en: { title: "stale" } },
          })
        ).ok,
      ).toBe(false);
      expect(
        (
          await saveContent({
            ...video,
            id: row.id,
            enabled: false,
            expectedTranslations: video.translations,
          })
        ).ok,
      ).toBe(true);
      expect(await findVideos()).toHaveLength(0);
      expect((await saveContent({ kind: "nav", name: "导航", href: "", items: [9] })).ok).toBe(
        true,
      );
      expect((await saveContent({ kind: "nav", name: "错误", href: "", items: [99] })).ok).toBe(
        false,
      );
      expect(
        (await saveContent({ kind: "nav", name: "错误", href: "javascript:alert(1)", items: [] }))
          .ok,
      ).toBe(false);
      const data = await readHomeContent();
      expect(data.navs).toHaveLength(1);
      expect(data.navItems[0].productId).toBe(9);
      const quick = {
        kind: "quickLink",
        title: "快捷入口",
        translations: { en: { title: "Quick link" }, "zh-TW": { title: "快捷入口" } },
        icon: "/icon.png",
        href: "/search",
        target: "_self",
        sortNo: 1,
        enabled: true,
      };
      expect((await saveContent(quick)).ok).toBe(true);
      const [link] = await findQuickLinks();
      expect(link.title).toBe("快捷入口");
      expect((await findQuickLinks("en"))[0].title).toBe("Quick link");
      expect((await saveContent({ ...quick, id: link.id, enabled: false })).ok).toBe(true);
      expect(await findQuickLinks()).toHaveLength(0);
      expect(await db.select().from(schema.contentEditEvents)).toHaveLength(5);
      const banner = {
        kind: "banner",
        type: "home_hero",
        src: "/cover.png",
        href: "/search",
        target: "_self",
        associatedId: null,
      };
      expect((await saveContent({ ...banner, enabled: false })).ok).toBe(true);
      const [ad] = await db.select().from(schema.banners);
      expect(
        (await saveContent({ ...banner, id: ad.id, href: "/products", enabled: true })).ok,
      ).toBe(true);
      const [updated] = await db.select().from(schema.banners);
      expect(updated).toMatchObject({ href: "/products", enabled: false, sortNo: ad.sortNo });
      expect((await saveContent({ ...banner, enabled: true })).ok).toBe(true);
      const advertisements = await db.select().from(schema.banners);
      expect(advertisements).toHaveLength(2);
      expect(advertisements[1].sortNo).toBe(ad.sortNo + 1);

      await client.query("UPDATE admin_readers SET can_manage_videos=0");
      expect((await saveContent(video)).ok).toBe(false);
      await expect(readAdminVideos()).rejects.toThrow();
    } finally {
      await client.end();
    }
  },
);
