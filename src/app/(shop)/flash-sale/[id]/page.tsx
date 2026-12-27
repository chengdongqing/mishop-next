import { notFound, redirect } from "next/navigation";
import { getDatabase } from "@/infrastructure/database";
import { readFlashOfferTarget } from "@/modules/flash-sale/read";
import { flashBuyHref } from "@/modules/flash-sale/inline-purchase";
import { localizedPublicHref } from "@/modules/storefront/locale-path";
import { parseLocale } from "@/i18n/locales";
import { getLocale } from "next-intl/server";

export default async function FlashSalePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  const target = await readFlashOfferTarget(getDatabase(), Number(id));
  if (!target) notFound();
  redirect(
    localizedPublicHref(
      flashBuyHref(target.productId, target.skuId),
      parseLocale(await getLocale()),
    ),
  );
}
