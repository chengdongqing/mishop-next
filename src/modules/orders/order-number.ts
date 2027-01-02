import { randomInt } from "node:crypto";
import { isDuplicateMysqlKey } from "@/infrastructure/mysql-errors";

/** Fixed-width UTC timestamp plus six cryptographically random digits. */
export function createOrderNumber(now = new Date(), suffix = randomInt(1_000_000)) {
  return now.toISOString().slice(0, 19).replace(/\D/g, "") + String(suffix).padStart(6, "0");
}

/** The database unique index remains the final authority, even across workers. */
export async function insertWithOrderNumber<T>(insert: (number: string) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await insert(createOrderNumber());
    } catch (error) {
      if (attempt >= 4 || !isDuplicateMysqlKey(error)) throw error;
    }
  }
}
