import { cache } from "react";
import { getDatabase } from "@/infrastructure/database";
import {
  users,
  orders,
  adminReaders,
  shippingAddresses,
  customerLoginEvents,
  customerStatusEvents,
} from "@/lib/schema";
import { OrderStatus } from "@/enums/order";
import { and, asc, count, desc, eq, gte, isNotNull, ne, or, sql } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { requireCatalogReader } from "./catalog";
import { maskPhone } from "@/lib/utils";

export type CustomerView = {
  keyword: string;
  filter: "all" | "buyers" | "repeat" | "new";
  sort: "registered" | "amount" | "orders";
  direction: "asc" | "desc";
};
const paid = and(
  isNotNull(orders.paymentTime),
  ne(orders.status, OrderStatus.CANCELED),
  ne(orders.status, OrderStatus.REFUNDED),
);
const size = 20;
export const requireCustomerReader = cache(async (callback: string) => {
  const reader = await requireCatalogReader(callback);
  if (!reader.canReadCustomers) forbidden();
  return reader;
});
const visiblePhone = (phone: string | null | undefined) =>
  phone && phone.length >= 7 ? maskPhone(phone) : "—";

export async function readCustomers(
  page: number,
  view: CustomerView,
  callback = "/admin/customers",
) {
  const reader = await requireCustomerReader(callback);
  const db = getDatabase();
  const stats = db
    .select({
      userId: orders.userId,
      count: count().as("paid_count"),
      amount: sql<string>`sum(${orders.payableAmount})`.as("paid_amount"),
      latest: sql<Date | null>`max(${orders.paymentTime})`.as("last_payment"),
    })
    .from(orders)
    .where(paid)
    .groupBy(orders.userId)
    .as("customer_stats");
  const paidCount = sql<number>`coalesce(${stats.count},0)`;
  const amount = sql<string>`coalesce(${stats.amount},0)`;
  const keyword = view.keyword.trim().slice(0, 80);
  const match = keyword
    ? or(
        sql`locate(${keyword}, ${users.name}) > 0`,
        /^[1-9]\d*$/.test(keyword) && Number.isSafeInteger(Number(keyword))
          ? eq(users.id, Number(keyword))
          : undefined,
        /^\d{4}$/.test(keyword) ? sql`right(${users.phone},4) = ${keyword}` : undefined,
      )
    : undefined;
  const filter =
    view.filter === "buyers"
      ? sql`${paidCount} > 0`
      : view.filter === "repeat"
        ? sql`${paidCount} > 1`
        : view.filter === "new"
          ? gte(users.createdAt, sql`date_sub(now(),interval 30 day)`)
          : undefined;
  const conditions = and(match, filter);
  const [{ total }] = await db
    .select({ total: count() })
    .from(users)
    .leftJoin(stats, eq(users.id, stats.userId))
    .where(conditions);
  const current = Math.max(1, Math.min(page, Math.ceil(total / size)));
  const direction = view.direction === "asc" ? asc : desc;
  const field =
    view.sort === "amount" ? amount : view.sort === "orders" ? paidCount : users.createdAt;
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      enabled: users.enabled,
      phone: users.phone,
      avatarUrl: users.avatarUrl,
      createdAt: users.createdAt,
      paidCount,
      amount,
      latest: stats.latest,
    })
    .from(users)
    .leftJoin(stats, eq(users.id, stats.userId))
    .where(conditions)
    .orderBy(direction(field), desc(users.id))
    .limit(size)
    .offset((current - 1) * size);
  const [summary] = await db
    .select({
      all: count(),
      buyers: sql<number>`coalesce(sum(case when ${paidCount}>0 then 1 else 0 end),0)`,
      repeat: sql<number>`coalesce(sum(case when ${paidCount}>1 then 1 else 0 end),0)`,
      new: sql<number>`coalesce(sum(case when ${users.createdAt}>=date_sub(now(),interval 30 day) then 1 else 0 end),0)`,
    })
    .from(users)
    .leftJoin(stats, eq(users.id, stats.userId));
  return {
    total,
    current,
    size,
    canViewPresence: reader.canManageCustomers === true,
    summary,
    rows: rows.map((row) => ({
      ...row,
      phone: visiblePhone(row.phone),
      paidCount: Number(row.paidCount),
    })),
  };
}
export async function readCustomer(id: number) {
  const reader = await requireCustomerReader("/admin/customers/" + id);
  const db = getDatabase();
  const [customer] = await db
    .select({
      id: users.id,
      name: users.name,
      phone: users.phone,
      email: users.email,
      avatarUrl: users.avatarUrl,
      gender: users.gender,
      enabled: users.enabled,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (!customer) return null;
  const [summary] = await db
    .select({
      count: count(),
      amount: sql<string>`coalesce(sum(${orders.payableAmount}),0)`,
      quantity: sql<number>`coalesce(sum(${orders.productsCount}),0)`,
    })
    .from(orders)
    .where(and(eq(orders.userId, id), paid));
  const recent = await db
    .select({
      id: orders.id,
      number: orders.orderNumber,
      quantity: orders.productsCount,
      amount: orders.payableAmount,
      status: orders.status,
      time: orders.createdAt,
    })
    .from(orders)
    .where(eq(orders.userId, id))
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(10);
  const canManage = reader.canManageCustomers === true;
  const [admin] = await db
    .select({ id: adminReaders.userId })
    .from(adminReaders)
    .where(eq(adminReaders.userId, id))
    .limit(1);
  const addresses = canManage
    ? await db
        .select({
          id: shippingAddresses.id,
          recipientName: shippingAddresses.recipientName,
          recipientPhone: shippingAddresses.recipientPhone,
          city: shippingAddresses.city,
          address: shippingAddresses.address,
          label: shippingAddresses.label,
        })
        .from(shippingAddresses)
        .where(eq(shippingAddresses.userId, id))
        .orderBy(shippingAddresses.id)
    : [];
  const logins = canManage
    ? await db
        .select()
        .from(customerLoginEvents)
        .where(eq(customerLoginEvents.userId, id))
        .orderBy(desc(customerLoginEvents.id))
        .limit(30)
    : [];
  const statusHistory = canManage
    ? await db
        .select()
        .from(customerStatusEvents)
        .where(eq(customerStatusEvents.userId, id))
        .orderBy(desc(customerStatusEvents.id))
        .limit(30)
    : [];
  return {
    ...customer,
    phone: canManage ? customer.phone : visiblePhone(customer.phone),
    email: canManage ? customer.email : null,
    canManage,
    canReadBehavior: reader.canReadBehavior,
    canRevoke: reader.canRevokeSessions && !admin && reader.id !== id,
    canChangeStatus: canManage && !admin && reader.id !== id,
    addresses,
    logins,
    statusHistory,
    summary,
    recent,
  };
}

export type CustomerOption = { id: number; name: string; phone: string };

export async function searchCustomerOptions(raw: unknown): Promise<CustomerOption[]> {
  await requireCustomerReader("/admin/orders");
  if (typeof raw !== "string") return [];
  const keyword = raw.trim().slice(0, 80);
  if (!keyword) return [];
  const matches = await getDatabase()
    .select({ id: users.id, name: users.name, phone: users.phone })
    .from(users)
    .where(
      /^\d+$/.test(keyword)
        ? keyword.length >= 4
          ? or(
              eq(users.phone, keyword),
              sql`right(${users.phone},4) = ${keyword}`,
              sql`locate(${keyword}, ${users.phone}) > 0`,
            )
          : sql`false`
        : sql`locate(${keyword},${users.name}) > 0`,
    )
    .orderBy(users.id)
    .limit(10);
  return matches.map((row) => ({
    id: row.id,
    name: row.name || "未设置昵称",
    phone: visiblePhone(row.phone),
  }));
}
