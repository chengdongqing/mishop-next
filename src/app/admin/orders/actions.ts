"use server";
import { publishRealtime } from "@/infrastructure/realtime";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";
import { cancelOrderSafely } from "@/modules/payments/service";
import { Result } from "@/lib/result";
import { fulfillOrder } from "@/modules/admin/fulfillment";
import { searchCustomerOptions } from "@/modules/admin/customers";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

export async function completeFulfillment(input: unknown) {
  const result = await fulfillOrder(input, await headers());
  if (result.ok) {
    revalidatePath("/admin");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/orders/[id]", "page");
    revalidatePath("/orders");
    revalidatePath("/orders/[id]", "page");
    await publishRealtime({ topic: "overview" });
  }
  return result;
}

export async function findCustomerOptions(keyword: unknown) {
  return searchCustomerOptions(keyword);
}

export async function closeUnpaidOrder(id: number) {
  const actorId = await currentUserId();
  if (!actorId) return Result.fail("请重新登录");
  if (!Number.isSafeInteger(id) || id < 1) return Result.fail("订单编号错误");
  const changed = await cancelOrderSafely(getDatabase(), id, { adminId: actorId });
  if (!changed) return Result.fail("仅有履约权限的管理员可以关闭待支付订单");
  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/orders/" + id);
  revalidatePath("/orders");
  revalidatePath("/orders/" + id);
  revalidatePath("/admin/products");
  return Result.ok<void>();
}
