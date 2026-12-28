import "server-only";
import { z } from "zod";
import { OrderStatus } from "@/enums/order";
import { cartInput, checkoutInput, cartPrice } from "@/modules/cart/rules";
import { getDatabase } from "@/infrastructure/database";
import { hasOwnedOrder, readOwnedPaymentStatus } from "@/modules/orders/read";
import {
  findCartItems,
  addToCart,
  modifyCartItem,
  removeFromCart,
  removeSelected,
  modifyAllChecked,
  getCheckoutData,
  acceptCartPrice,
} from "@/services/cart";
import {
  findOrders,
  findOrder,
  createOrder,
  cancelOrder,
  receiveOrder,
  hideBuyerOrder,
} from "@/services/orders";
import {
  findShippingAddresses,
  submitShippingAddress,
  deleteShippingAddress,
} from "@/services/shipping-address";
import {
  findFavoriteProducts,
  addFavoriteProduct,
  deleteFavoriteProduct,
} from "@/services/favorite-products";
import { customerAfterSales } from "@/modules/after-sales/service";
import { submitAfterSale, operateAfterSale } from "@/modules/after-sales/actions";
import {
  findPendingReviewOrders,
  findOrderReview,
  createOrderReview,
} from "@/services/order-reviews";
import { createProductReview } from "@/services/product-reviews";
import { orderReviewInput, productReviewInput, reviewPhotoLimits } from "@/modules/reviews/rules";
import { boundedMultipart, imageFile } from "./multipart";
import { admitted } from "@/modules/mobile-api/admission";
import { availablePaymentProviders } from "@/modules/payments/adapters";
import type { Order } from "@/types/order";
import { placeOnce } from "@/modules/mobile-api/order-idempotency";
import { mergeInput, mergeOnce } from "@/modules/mobile-api/cart-merge";
import {
  ApiError,
  privateApi,
  json,
  id,
  idNumber,
  page,
  pageParam,
  query,
  form,
  empty,
  result,
} from "./http";

export const cartGet = privateApi(async () => ({ items: await findCartItems() }));
export const cartPost = privateApi(async (request) => {
  const input = await json(request, cartInput.strict());
  result(await addToCart(input));
  return { ok: true };
});
export const cartMergePost = privateApi(async (request, _params, principal) => {
  if (!principal || !(await admitted("cart-merge", String(principal.userId), 10, 60)))
    throw new ApiError(429, "rate_limited");
  const { items } = await json(request, mergeInput, 32 * 1024);
  return {
    items: await mergeOnce(
      principal.userId,
      request.headers.get("idempotency-key"),
      items,
      addToCart,
    ),
  };
});
export const cartPatch = privateApi(async (request, params) => {
  const input = await json(
    request,
    z
      .strictObject({
        quantity: cartInput.shape.quantity.optional(),
        checked: z.boolean().optional(),
      })
      .refine((v) => v.quantity !== undefined || v.checked !== undefined),
  );
  result(await modifyCartItem({ id: id(params), ...input }));
  return { ok: true };
});
export const cartDelete = privateApi(async (_request, params) => {
  await removeFromCart(id(params));
  return { ok: true };
});
export const cartSelectionPatch = privateApi(async (request) => {
  const { checked } = await json(request, z.strictObject({ checked: z.boolean() }));
  await modifyAllChecked(checked);
  return { ok: true };
});
export const cartSelectionDelete = privateApi(async () => {
  await removeSelected();
  return { ok: true };
});
export const cartPricePost = privateApi(async (request, params) => {
  const input = await json(
    request,
    z.strictObject({
      previousItemId: idNumber,
      previousPrice: cartPrice,
      nextItemId: idNumber.nullable(),
      nextPrice: cartPrice,
    }),
  );
  return result(await acceptCartPrice({ id: id(params), ...input }));
});
export const checkoutGet = privateApi(async () => getCheckoutData());
function orderDto(order: Order) {
  // Explicit buyer-facing fields only. Internal payment/fulfillment audit data
  // and unapproved storage paths are not part of the mobile contract.
  const {
    id,
    orderNumber,
    productsCount,
    productsAmount,
    shippingFee,
    discountAmount,
    payableAmount,
    recipientName,
    recipientPhone,
    recipientAddress,
    paymentMethod,
    paymentTime,
    expressCompany,
    expressNumber,
    isReviewed,
    afterSaleActive,
    status,
    createdAt,
    items,
  } = order;
  return {
    id,
    orderNumber,
    productsCount,
    productsAmount,
    shippingFee,
    discountAmount,
    payableAmount,
    recipientName,
    recipientPhone,
    recipientAddress,
    paymentMethod,
    paymentTime,
    expressCompany,
    expressNumber,
    isReviewed,
    afterSaleActive,
    status,
    createdAt,
    items: items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      productSlug: item.productSlug,
      skuId: item.skuId,
      skuName: item.skuName,
      skuAttributes: item.skuAttributes,
      pictureUrl: item.pictureUrl,
      price: item.price,
      quantity: item.quantity,
      subtotal: item.subtotal,
      lineKey: item.lineKey,
      customization: item.customization,
      customizationEffectPreviewUrl: item.customizationEffectPreviewUrl,
      customizationFee: item.customizationFee,
      printTestOnly: item.printTestOnly,
      printTestReason: item.printTestReason,
    })),
  };
}
export const ordersGet = privateApi(async (request) => {
  const {
    q,
    status,
    page: number,
  } = query(
    request,
    z.strictObject({
      q: z.string().trim().max(100).optional(),
      status: z.enum(OrderStatus).optional(),
      page: pageParam,
    }),
  );
  const orders = await findOrders({ keyword: q, status, page: number, size: 20 });
  return page({ ...orders, data: orders.data.map(orderDto) });
});
export const ordersPost = privateApi(async (request, _params, principal) => {
  const input = await json(
    request,
    z.strictObject({ addressId: idNumber, expected: checkoutInput.max(100) }),
  );
  if (!principal) throw new ApiError(401, "authentication_required");
  const orderId = await placeOnce(
    principal.userId,
    request.headers.get("idempotency-key"),
    input,
    async () => result(await createOrder(input.addressId, input.expected)).data,
  );
  return { id: orderId };
});
export const orderGet = privateApi(async (_request, params) => ({
  order: orderDto(await findOrder(id(params))),
}));
async function ownOrder(orderId: number, principal: { userId: number } | undefined) {
  if (!principal || !(await hasOwnedOrder(getDatabase(), principal.userId, orderId)))
    throw new ApiError(404, "order_not_found");
}
export const orderCancel = privateApi(async (request, params, principal) => {
  await json(request, empty);
  const orderId = id(params);
  await ownOrder(orderId, principal);
  if (!(await cancelOrder(orderId))) throw new ApiError(409, "order_state_conflict");
  return { ok: true };
});
export const orderReceive = privateApi(async (request, params, principal) => {
  await json(request, empty);
  const orderId = id(params);
  await ownOrder(orderId, principal);
  if (!(await receiveOrder(orderId))) throw new ApiError(409, "order_state_conflict");
  return { ok: true };
});
export const orderHide = privateApi(async (request, params, principal) => {
  await json(request, empty);
  const orderId = id(params);
  await ownOrder(orderId, principal);
  result(await hideBuyerOrder(orderId));
  return { ok: true };
});

const addressInput = z.strictObject({
  recipientName: z.string().trim().min(2).max(16),
  recipientPhone: z.string().max(20),
  city: z
    .array(
      z.strictObject({ name: z.string().trim().min(1).max(80), code: z.string().min(1).max(32) }),
    )
    .min(1)
    .max(3),
  address: z.string().trim().min(1).max(50),
  label: z.string().max(10).nullish(),
});
export const addressesGet = privateApi(async () => ({ items: await findShippingAddresses() }));
async function submitAddress(request: Request, addressId?: number) {
  const input = await json(request, addressInput);
  const outcome = await submitShippingAddress({}, form({ ...input, id: addressId }));
  if (!outcome.success)
    throw new ApiError(
      400,
      "invalid_address",
      Object.values(outcome.errors ?? {})
        .flat()
        .join("；") || outcome.message,
    );
  return { ok: true };
}
export const addressPost = privateApi(async (request) => submitAddress(request));
export const addressPatch = privateApi(async (request, params) =>
  submitAddress(request, id(params)),
);
export const addressDelete = privateApi(async (_request, params) => {
  await deleteShippingAddress(id(params));
  return { ok: true };
});
export const favoritesGet = privateApi(async () => ({ items: await findFavoriteProducts() }));
export const favoritePost = privateApi(async (request) => {
  const { skuId } = await json(request, z.strictObject({ skuId: idNumber }));
  result(await addFavoriteProduct(skuId));
  return { ok: true };
});
export const favoriteDelete = privateApi(async (_request, params) => {
  result(await deleteFavoriteProduct(id(params)));
  return { ok: true };
});

export const afterSalesGet = privateApi(async (_request, params, principal) => {
  const orderId = id(params);
  await ownOrder(orderId, principal);
  return { items: await customerAfterSales(orderId) };
});
export const afterSalesPost = privateApi(async (request, params, principal) => {
  const orderId = id(params);
  await ownOrder(orderId, principal);
  const body = await json(
    request,
    z.strictObject({
      reason: z.string().trim().min(2).max(500),
      expectedKind: z.enum(["refund", "return_refund"]),
    }),
  );
  const requestId = result(await submitAfterSale({ orderId, ...body })).data;
  return { id: requestId };
});
export const afterSalePatch = privateApi(async (request, params) => {
  const body = await json(
    request,
    z.discriminatedUnion("action", [
      z.strictObject({ action: z.literal("withdraw") }),
      z.strictObject({
        action: z.literal("ship-return"),
        company: z.string().trim().min(1).max(100),
        tracking: z.string().trim().min(3).max(100),
      }),
    ]),
  );
  result(await operateAfterSale({ requestId: id(params), ...body }));
  return { ok: true };
});
export const pendingReviewsGet = privateApi(async () => ({
  items: await findPendingReviewOrders(),
}));
export const orderReviewGet = privateApi(async (_request, params) => findOrderReview(id(params)));
export const orderReviewPost = privateApi(async (request, params) => {
  // Do not accept arbitrary client photo URLs, use controlled upload endpoints only.
  const body = await json(request, orderReviewInput.omit({ photoUrls: true }).strict());
  result(await createOrderReview(id(params), body));
  return { ok: true };
});
export const productReviewPost = privateApi(async (request, params, principal) => {
  // JSON remains backwards-compatible; a multipart review delegates the
  // exact same ownership, file decoding/storage and review transaction to
  // the existing service.
  let body: z.infer<typeof productReviewInput>;
  let photos: FormData | undefined;
  if (/^multipart\/form-data\s*;/i.test(request.headers.get("content-type") ?? "")) {
    if (!principal || !(await admitted("review-photo-upload", String(principal.userId), 6, 60)))
      throw new ApiError(429, "rate_limited");
    const input = await boundedMultipart(request, reviewPhotoLimits.totalBytes + 128 * 1024);
    if (
      [...input.keys()].some((key) => key !== "payload" && key !== "photo") ||
      input.getAll("payload").length !== 1
    )
      throw new ApiError(400, "invalid_multipart");
    const payload = input.get("payload");
    if (typeof payload !== "string" || Buffer.byteLength(payload) > 64 * 1024)
      throw new ApiError(400, "invalid_input");
    let value: unknown;
    try {
      value = JSON.parse(payload);
    } catch {
      throw new ApiError(400, "invalid_json");
    }
    body = productReviewInput.strict().parse(value);
    photos = new FormData();
    const files = input.getAll("photo");
    if (files.length > reviewPhotoLimits.count) throw new ApiError(413, "body_too_large");
    let size = 0;
    for (const raw of files) {
      const file = imageFile(raw);
      size += file.size;
      if (file.size > reviewPhotoLimits.fileBytes || size > reviewPhotoLimits.totalBytes)
        throw new ApiError(413, "body_too_large");
      photos.append("photo", file);
    }
  } else body = await json(request, productReviewInput.strict());
  result(await createProductReview(id(params), id(params, "productId"), body, photos));
  return { ok: true };
});
export const orderPaymentGet = privateApi(async (_request, params, principal) => {
  const orderId = id(params);
  const order =
    principal && (await readOwnedPaymentStatus(getDatabase(), principal.userId, orderId));
  if (!order) throw new ApiError(404, "order_not_found");
  // Read-only status. Payment initiation remains in the existing browser
  // checkout; never create a financial transaction from this API.
  return {
    providers: availablePaymentProviders(),
    payment: {
      status: order.status,
      paymentTime: order.paymentTime,
      paymentMethod: order.paymentMethod,
    },
    webPath: "/orders/pay?id=" + orderId,
  };
});
