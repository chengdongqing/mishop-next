import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "@/lib/schema";
import { databaseUrl } from "./config";

export type Database = MySql2Database<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

function connect() {
  const client = mysql.createPool({ uri: databaseUrl(), connectionLimit: 10 });
  return drizzle({ client, schema, mode: "default" });
}
declare global {
  var mishopDatabase: ReturnType<typeof connect> | undefined;
}
export function getDatabase() {
  return (globalThis.mishopDatabase ??= connect());
}
export async function closeDatabase() {
  const db = globalThis.mishopDatabase;
  globalThis.mishopDatabase = undefined;
  await db?.$client.end();
}
