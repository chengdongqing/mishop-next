import { getDatabase } from "@/infrastructure/database";
import { customerBehaviorEvents } from "@/lib/schema";
import { lt, sql } from "drizzle-orm";
export async function purgeOldBehavior() {
  await getDatabase()
    .delete(customerBehaviorEvents)
    .where(lt(customerBehaviorEvents.createdAt, sql`date_sub(now(),interval 90 day)`));
}
