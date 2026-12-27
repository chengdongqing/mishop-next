import { ButtonLink } from "@/components/ui/button";
import { localizeCheckoutIssue } from "@/i18n/shop/errors";
import { createShopT } from "@/i18n/shop/messages";
import { localeDirection, parseLocale } from "@/i18n/locales";
import type { CheckoutIssue } from "@/modules/cart/checkout-feedback";

/** The server supplies only diagnostics for checked, owned cart lines.
 * This panel never changes selection, quantities, prices, or cart contents. */
export default function CheckoutIssues({
  issues,
  locale,
}: {
  issues: readonly CheckoutIssue[];
  locale: string;
}) {
  const t = createShopT(locale);
  const rows = issues.length ? issues : [{ reason: "结算暂不可用，请稍后重试" }];
  return (
    <section dir={localeDirection(parseLocale(locale))} aria-labelledby="checkout-issues-title">
      <div role="alert" className="space-y-5">
        <div>
          <h1 id="checkout-issues-title" className="text-xl font-semibold">
            {t("shop.checkoutBlocked")}
          </h1>
          <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
            {t("shop.checkoutReviewCart")}
          </p>
        </div>
        <ul className="divide-y divide-[var(--color-border)] rounded-[var(--shop-card-radius)] border border-[var(--color-border)]">
          {rows.map((issue, index) => {
            const named = issue.productName || issue.skuName || issue.skuId;
            return (
              <li
                key={`${issue.lineId ?? "general"}-${index}`}
                className="space-y-2 p-4"
                data-checkout-issue
              >
                {named && (
                  <div className="space-y-1">
                    {issue.productName && (
                      <p className="break-words font-medium">
                        <bdi>{issue.productName}</bdi>
                      </p>
                    )}
                    {issue.skuName ? (
                      <p className="break-words text-sm text-[var(--color-text-secondary)]">
                        {t("shop.checkoutVariant")}: <bdi>{issue.skuName}</bdi>
                      </p>
                    ) : issue.skuId ? (
                      <p className="text-sm text-[var(--color-text-secondary)]">
                        {t("shop.checkoutVariantId", { id: issue.skuId })}
                      </p>
                    ) : null}
                  </div>
                )}
                <p className="break-words text-sm text-[var(--color-error)]">
                  {localizeCheckoutIssue(t, issue.reason)}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt-6 flex justify-end">
        <ButtonLink href="/cart" storefrontStyle>
          {t("shop.backCart")}
        </ButtonLink>
      </div>
    </section>
  );
}
