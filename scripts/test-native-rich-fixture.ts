/** Add a rich synthetic design to the existing isolated native host fixture only. */
import mysql, { type RowDataPacket } from "mysql2/promise";
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import fixture from "@/docs/examples/pod-runtime-rich-fixture.json";
const value = process.env.EMPTY_CHECKOUT_DATABASE_URL;
if (process.env.MISHOP_NATIVE_TEST !== "1" || !value)
  throw Error("Requires isolated native test fixture");
const url = new URL(value);
if (
  url.protocol !== "mysql:" ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/mishop_test" ||
  !url.port ||
  url.port === "3306"
)
  throw Error("Invalid isolated test DB");
const db = await mysql.createConnection(value);
try {
  await db.beginTransaction();
  try {
    const [product] = await db.execute<RowDataPacket[]>(
      "SELECT id FROM products WHERE id=100 AND slug='native-fixture'",
    );
    if (product.length !== 1) throw Error("Wrong synthetic product fixture");
    const [meta] = await db.execute<(RowDataPacket & { next_id: number })[]>(
      "SELECT next_id FROM customization_meta WHERE id=1 FOR UPDATE",
    );
    if (meta.length !== 1) throw Error("Native schema unavailable");
    const artwork = JSON.parse(
      JSON.stringify(fixture.campaign.products[0].printAreas[0].artwork).replaceAll(
        "/api/media/",
        "/api/customization/media/",
      ),
    );
    // Print-proof fixture variant only, preserved normal preview regression.
    const printMode = process.env.MISHOP_NATIVE_CHECKOUT_TEST === "1";
    if (printMode) {
      const font = await readFile(
        "node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",
      );
      for (const template of artwork.document.templates)
        for (const layer of template.layers)
          if (layer.type === "text")
            Object.assign(layer.tools, {
              fontType: 2,
              fontFamily: "Geist",
              fontUrl: "/api/customization/media/runtime-demo-font",
            });
      for (const resource of artwork.resources)
        for (const option of resource.list ?? [])
          if (option.image || option.image_url) Object.assign(option, { width: 256, height: 256 });
      await db.execute("INSERT INTO customization_media(media_key,mime,bytes) VALUES(?,?,?)", [
        "runtime-demo-font",
        "font/woff2",
        font,
      ]);
    }
    const id = artwork.id;
    if (id < 1000) throw Error("Unexpected fixture design ID");
    const [existing] = await db.execute<RowDataPacket[]>(
      "SELECT id FROM customization_records WHERE collection='custom_template' AND id=?",
      [id],
    );
    if (existing.length) throw Error("Refusing to overwrite fixture design");
    const epoch = Math.floor(Date.now() / 1000);
    const row = {
      id,
      name: "合成原生多模板设计",
      category_id: 1,
      width: artwork.width,
      high: artwork.height,
      style: "PNG-RGB",
      type: "image",
      status: "0",
      publish: false,
      createtime: epoch,
      updatetime: epoch,
      templates: artwork.document.templates,
      clipart_categories: [],
    };
    await db.execute(
      "INSERT INTO customization_records(collection,id,payload) VALUES('custom_template',?,?)",
      [id, JSON.stringify(row)],
    );
    let max = id;
    for (const resource of artwork.resources) {
      const { list, ...category } = resource;
      const collection =
        category.category_type === "additional_options"
          ? "custom_additional_options"
          : "custom_cli_part_category";
      await db.execute("INSERT INTO customization_records(collection,id,payload) VALUES(?,?,?)", [
        collection,
        category.id,
        JSON.stringify(category),
      ]);
      max = Math.max(max, Number(category.id));
      for (const option of list ?? []) {
        await db.execute(
          "INSERT INTO customization_records(collection,id,payload) VALUES('custom_resource_relation',?,?)",
          [option.id, JSON.stringify(option)],
        );
        max = Math.max(max, Number(option.id));
      }
    }
    let i = 0;
    for (const asset of fixture.assets) {
      const key = asset.source.replace("/api/media/", "");
      if (!/^runtime-demo-[a-z]+$/.test(key)) throw Error("Unexpected synthetic media key");
      // Self-created synthetic solid-color raster fixtures, not vendor imagery.
      const bytes = await sharp({
        create: {
          width: printMode ? 256 : 128,
          height: printMode ? 256 : 128,
          channels: 4,
          background: i++ % 2 ? "#b5d4ef" : "#eab775",
        },
      })
        .png()
        .toBuffer();
      await db.execute("INSERT INTO customization_media(media_key,mime,bytes) VALUES(?,?,?)", [
        key,
        "image/png",
        bytes,
      ]);
    }
    await db.execute("UPDATE customization_meta SET next_id=? WHERE id=1", [
      Math.max(meta[0].next_id, max + 1),
    ]);
    await db.commit();
    console.log(
      "Synthetic rich native design id " + id + " seeded, no binding/publication/order created.",
    );
  } catch (error) {
    await db.rollback();
    throw error;
  }
} finally {
  await db.end();
}
