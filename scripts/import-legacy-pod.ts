/** Explicit, draft-only migration. Dry run reads source SQLite and never opens MySQL. */
import { parseArgs } from "node:util";
import { getDatabase, closeDatabase } from "../src/infrastructure/database";
import { databaseUrl } from "../src/infrastructure/config";
import {
  applyLegacyPodPlan,
  buildLegacyPodPlan,
  withLegacyPodSnapshot,
} from "../src/customization/server/imports/legacy-pod-migration";
const { values } = parseArgs({
  options: {
    source: { type: "string" },
    apply: { type: "boolean" },
    "expect-digest": { type: "string" },
    "target-db": { type: "string" },
  },
});
try {
  if (!values.source) throw Error("需要 --source <绝对路径/pod.sqlite>；默认只读预检");
  if (
    values.apply &&
    (!values["expect-digest"] ||
      !/^[a-f0-9]{64}$/.test(values["expect-digest"]) ||
      !values["target-db"])
  )
    throw Error("--apply 必须提供本次预检摘要 --expect-digest 与明确 --target-db");
  await withLegacyPodSnapshot(values.source, async (db) => {
    const plan = buildLegacyPodPlan(db);
    console.log(JSON.stringify({ dryRun: !values.apply, ...plan.report }, null, 2));
    if (plan.report.blockerCount) {
      process.exitCode = 1;
      return;
    }
    if (!values.apply) return;
    const target = new URL(databaseUrl()),
      name = decodeURIComponent(target.pathname.slice(1));
    if (name !== values["target-db"]) throw Error("目标数据库名与确认不符");
    const connection = await getDatabase().$client.getConnection();
    try {
      const result = await applyLegacyPodPlan(connection, db, plan, values["expect-digest"]!);
      console.log(JSON.stringify({ applied: true, targetDb: name, ...result }, null, 2));
    } finally {
      connection.release();
    }
  });
} catch {
  // Provider/database errors can contain URLs or statements; avoid exposing credentials/record text.
  console.error(
    "迁移失败或被安全检查拒绝；没有自动覆盖现有设计。请检查预检报告、目标 027 表、空定制命名空间及连接配置。",
  );
  process.exitCode = 1;
} finally {
  if (values.apply) await closeDatabase();
}
