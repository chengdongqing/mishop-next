import { loadEnvironment } from "./runtime";
import { getDatabase, closeDatabase } from "@/infrastructure/database";
import { databaseUrl } from "@/infrastructure/config";
import { seedLegalDocuments } from "@/modules/legal/repository";
loadEnvironment();
try {
  const url = new URL(databaseUrl());
  if (
    process.env.NODE_ENV === "production" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  )
    throw Error("Local development database required");
  await getDatabase().transaction(seedLegalDocuments);
  console.log("12 default legal documents ensured; existing content preserved.");
} catch {
  console.error("Legal document seed failed. Check the local database and migration 034.");
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
