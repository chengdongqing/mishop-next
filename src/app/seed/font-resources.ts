import { sql } from "drizzle-orm";
import type { Transaction } from "@/infrastructure/database";
export const builtinFontCategories = [
  {
    name: "宠物手写字体",
    type: "2",
    fonts: [
      { name: "Gochi Hand", url: "/pod-fonts/builtin/gochihand/GochiHand-Regular.ttf" },
      { name: "Patrick Hand", url: "/pod-fonts/builtin/patrickhand/PatrickHand-Regular.ttf" },
    ],
  },
  {
    name: "活泼个性字体",
    type: "1",
    fonts: [
      { name: "Caveat", url: "/pod-fonts/builtin/caveat/Caveat.ttf" },
      { name: "Comic Neue", url: "/pod-fonts/builtin/comicneue/ComicNeue-Regular.ttf" },
    ],
  },
] as const;
/** Bundle the actual fonts and license texts in public/pod-fonts, usable offline. */
export async function seedFonts(db: Transaction) {
  const [result] = await db.execute(
    sql`SELECT next_id FROM customization_meta WHERE id=1 FOR UPDATE`,
  );
  let next = (result as unknown as { next_id: number }[])[0]?.next_id;
  if (!Number.isSafeInteger(next) || next < 1) throw Error("Invalid customization counter");
  for (const input of builtinFontCategories) {
    const id = next++,
      group = {
        id,
        name: input.name,
        pid: 0,
        type: input.type,
        json: { showThumbnails: "1", switch: true, placeholder: "" },
      };
    await db.execute(
      sql`INSERT INTO customization_records(collection,id,payload) VALUES('custom_font_category',${id},${JSON.stringify(group)})`,
    );
    for (const [index, font] of input.fonts.entries()) {
      const fontId = next++,
        record = {
          id: fontId,
          name: font.name,
          url: font.url,
          url_append: font.url,
          thumbnail: "",
          thumbnail_url: "",
        };
      const item = {
        id: next++,
        relation_id: id,
        type: "font",
        order: index + 1,
        name: font.name,
        origin_name: font.name,
        image: font.url,
        image_url: font.url,
        thumb_image: "",
        thumb_image_url: "",
      };
      await db.execute(
        sql`INSERT INTO customization_records(collection,id,payload) VALUES('custom_font',${fontId},${JSON.stringify(record)}),('custom_resource_relation',${item.id},${JSON.stringify(item)})`,
      );
    }
  }
  await db.execute(sql`UPDATE customization_meta SET next_id=${next} WHERE id=1`);
}
