import type { Database } from "@/infrastructure/database";
import type { PaymentMethod } from "@/enums/order";
import { confirmPaidTransaction } from "@/modules/orders/confirm-payment";
import { sql } from "drizzle-orm";
import { assertOutboxSchema, stagePaidPodEvents } from "./repository";
/** Test-only entry point not exposed through HTTP or the demo payment handler.
 * No real provider verification exists in this release, so production callers
 * must remain disabled. Requires a separately opted-in disposable database.
 */
export async function confirmIsolatedPodPayment(
  database: Database,
  id: number,
  method: PaymentMethod,
) {
  const raw = process.env.EMPTY_CHECKOUT_DATABASE_URL;
  if (process.env.NODE_ENV !== "test" || process.env.MISHOP_POD_EVENT_DB_TEST !== "1" || !raw)
    throw Error("isolated fixture only");
  const url = new URL(raw);
  if (
    url.protocol !== "mysql:" ||
    url.pathname !== "/mishop_test" ||
    !["localhost", "127.0.0.1"].includes(url.hostname)
  )
    throw Error("isolated fixture only");
  const [rows] = await database.execute(sql`SELECT DATABASE() name`);
  if ((rows as unknown as { name: string }[])[0]?.name !== "mishop_test")
    throw Error("isolated fixture only");
  await assertOutboxSchema(database);
  return confirmPaidTransaction(database, id, method, (tx) => stagePaidPodEvents(tx, id));
}
