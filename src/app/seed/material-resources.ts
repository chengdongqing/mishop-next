import { sql } from "drizzle-orm";
import type { Transaction } from "@/infrastructure/database";
import { defaultMaterialCategory } from "@pod/utils/artwork/material";

/** Fresh installation only; allocate after optional demo IDs. */
export async function seedMaterials(db: Transaction) {
  const [result] = await db.execute(
    sql`SELECT next_id FROM customization_meta WHERE id=1 FOR UPDATE`,
  );
  const current = (result as unknown as { next_id: number }[])[0]?.next_id;
  if (!Number.isSafeInteger(current) || current < 1) throw Error("Invalid customization counter");
  let next = current;
  const input = defaultMaterialCategory(),
    id = next++;
  const group = {
    id,
    name: input.name,
    pid: 0,
    type: input.type,
    json: { showThumbnails: "1", switch: true, placeholder: "" },
  };
  await db.execute(
    sql`INSERT INTO customization_records(collection,id,payload) VALUES('custom_material_category',${id},${JSON.stringify(group)})`,
  );
  for (const [index, item] of input.items.entries()) {
    const row = {
      id: next++,
      relation_id: id,
      type: "material",
      order: index + 1,
      name: item.name,
      material: item.material,
    };
    await db.execute(
      sql`INSERT INTO customization_records(collection,id,payload) VALUES('custom_resource_relation',${row.id},${JSON.stringify(row)})`,
    );
  }
  await db.execute(sql`UPDATE customization_meta SET next_id=${next} WHERE id=1`);
}
