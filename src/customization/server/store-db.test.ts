import { baselineStatements } from "@/tests/schema-fixture";
import { expect, it, vi } from "vite-plus/test";
import mysql, { type Pool } from "mysql2/promise";
import { accessState, getMedia, putMedia } from "./store";
import { exportDesignArchive, importDesignArchive } from "./portable/design-archive";
import { readDesignZip, writeDesignZip } from "./portable/design-zip";

const context = vi.hoisted(() => ({ pool: undefined as Pool | undefined }));
vi.mock("server-only", () => ({}));
vi.mock("@/infrastructure/database", () => ({ getDatabase: () => ({ $client: context.pool }) }));

it.skipIf(
  !process.env.EMPTY_CHECKOUT_DATABASE_URL || process.env.MISHOP_CUSTOMIZATION_DB_TEST !== "1",
)(
  "native customization 027 uses transactional MySQL records, stable IDs and binary isolation",
  async () => {
    const url = new URL(process.env.EMPTY_CHECKOUT_DATABASE_URL!);
    if (
      url.protocol !== "mysql:" ||
      url.pathname !== "/mishop_test" ||
      !["127.0.0.1", "localhost"].includes(url.hostname)
    )
      throw new Error("Require an explicitly isolated empty MySQL mishop_test database");
    const pool = mysql.createPool({ uri: url.href, multipleStatements: true, connectionLimit: 4 });
    context.pool = pool;
    try {
      const [tables] = await pool.query("SHOW TABLES");
      expect(tables).toEqual([]);
      await pool.query(
        "CREATE TABLE products (id INT PRIMARY KEY, title VARCHAR(100)); INSERT INTO products VALUES(1,'host fixture')",
      );
      const beforeHost = (await pool.query("SELECT * FROM products"))[0];
      await pool.query(
        baselineStatements(
          "customization_meta",
          "customization_records",
          "customization_media",
        ).join(";\n"),
      );
      expect(await accessState(false, (s) => s)).toEqual({ nextId: 1, records: {} });
      const ids = await Promise.all(
        Array.from({ length: 12 }, (_, i) =>
          accessState(
            true,
            (s) => {
              const id = s.nextId++;
              (s.records.custom_template ??= []).push({ id, title: "Fixture " + i });
              return id;
            },
            ["custom_template"],
          ),
        ),
      );
      expect([...ids].sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
      await expect(
        accessState(
          true,
          (s) => {
            s.records.custom_template.pop();
            s.nextId++;
            throw new Error("rollback marker");
          },
          ["custom_template"],
        ),
      ).rejects.toThrow("rollback marker");
      const state = await accessState(false, (s) => s, ["custom_template"]);
      expect(state.nextId).toBe(13);
      expect(state.records.custom_template).toHaveLength(12);
      await accessState(
        true,
        (s) => {
          s.records.custom_template[0].title = "Updated";
        },
        ["custom_template"],
      );
      expect(
        (await accessState(false, (s) => s.records.custom_template[0], ["custom_template"])).title,
      ).toBe("Updated");
      await accessState(
        true,
        (s) => {
          s.records.custom_template = s.records.custom_template.filter((x) => x.id !== 1);
        },
        ["custom_template"],
      );
      expect(
        await accessState(false, (s) => s.records.custom_template.length, ["custom_template"]),
      ).toBe(11);
      const data = Buffer.from([1, 2, 3, 4]);
      await putMedia("fixture", "image/png", data);
      expect(await getMedia("fixture")).toEqual({ mime: "image/png", bytes: data });
      const beforeArchive = await accessState(false, (s) => s, ["custom_template"]);
      await expect(
        accessState(
          true,
          async (s, media) => {
            await media.put("archive-rollback", "image/png", data);
            expect(await media.get("archive-rollback")).toEqual({ mime: "image/png", bytes: data });
            s.records.custom_template.push({ id: s.nextId++, title: "Incomplete archive" });
            throw new Error("archive transaction failed");
          },
          ["custom_template"],
        ),
      ).rejects.toThrow("archive transaction failed");
      expect(await getMedia("archive-rollback")).toBeUndefined();
      expect(await accessState(false, (s) => s, ["custom_template"])).toEqual(beforeArchive);
      await expect(
        accessState(
          false,
          async (_s, media) => {
            await media.put("readonly-forbidden", "image/png", data);
          },
          ["custom_template"],
        ),
      ).rejects.toThrow("Read-only customization transaction");
      expect(await getMedia("readonly-forbidden")).toBeUndefined();
      const imported = await accessState(
        true,
        async (s, media) => {
          await media.put("archive-committed", "image/png", data);
          const id = s.nextId++;
          s.records.custom_template.push({
            id,
            title: "Imported fixture",
            url: "/api/customization/media/archive-committed",
          });
          return id;
        },
        ["custom_template"],
      );
      expect(
        await accessState(
          false,
          async (s, media) => ({
            design: s.records.custom_template.find((x) => x.id === imported),
            asset: await media.get("archive-committed"),
          }),
          ["custom_template"],
        ),
      ).toEqual({
        design: {
          id: imported,
          title: "Imported fixture",
          url: "/api/customization/media/archive-committed",
        },
        asset: { mime: "image/png", bytes: data },
      });
      // Real portable ZIP transaction over the isolated MySQL storage. The
      // design category payload field is not a resource category.
      const imageBytes = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2E0AAAAASUVORK5CYII=",
        "base64",
      );
      const image = "/api/customization/media/category-test-image";
      const graphCollections = [
        "custom_template",
        "custom_cli_part_category",
        "custom_resource_relation",
        "media",
      ];
      const source = await accessState(
        true,
        async (state, media) => {
          const category = state.nextId++,
            option = state.nextId++,
            id = state.nextId++;
          (state.records.custom_cli_part_category ??= []).push({
            id: category,
            pid: 0,
            name: "Archive fixture",
          });
          (state.records.custom_resource_relation ??= []).push({
            id: option,
            relation_id: category,
            name: "Fixture image",
            image,
          });
          const layers = [
            {
              id: 1,
              layer_id: 1,
              type: "image",
              url: image,
              property: {
                clipart: { category: { valueCategoryId: category, valueDefault: option } },
              },
            },
          ];
          state.records.custom_template.push({
            id,
            category_id: 999,
            name: "Legacy design",
            width: 300,
            high: 300,
            preview_image: image,
            templates: [1, 2].map((tid) => ({ id: tid, tid, layers })),
          });
          await media.put("category-test-image", "image/png", imageBytes);
          return id;
        },
        graphCollections,
      );
      const archive = await exportDesignArchive(source);
      const { manifest, assets } = readDesignZip(archive);
      const legacy = JSON.parse(manifest);
      expect(legacy.design).not.toHaveProperty("category_id");
      legacy.design.category_id = 999;
      const restored = await importDesignArchive(writeDesignZip(JSON.stringify(legacy), assets));
      expect(restored.status).toBe("imported");
      const repeated = await importDesignArchive(archive);
      expect(repeated.status).toBe("imported");
      expect(repeated.id).not.toBe(restored.id);
      const restoredGraph = await accessState(
        false,
        (state) => ({
          design: state.records.custom_template.find((r) => r.id === restored.id),
          resources: state.records.custom_cli_part_category,
          options: state.records.custom_resource_relation,
        }),
        graphCollections,
      );
      expect(restoredGraph.design).not.toHaveProperty("category_id");
      expect(restoredGraph.design?.templates).toHaveLength(2);
      expect(restoredGraph.resources).toHaveLength(1);
      expect(restoredGraph.options).toHaveLength(1);
      expect(await getMedia("category-test-image")).toEqual({
        mime: "image/png",
        bytes: imageBytes,
      });
      expect((await pool.query("SELECT * FROM products"))[0]).toEqual(beforeHost);
    } finally {
      context.pool = undefined;
      await pool.end();
    }
  },
  30000,
);
