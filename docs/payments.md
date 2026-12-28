# Verified payments (disabled by default)

## Scope

MiShop uses WeChat Native QR (`wechat_pay`) and Alipay PC cashier (`alipay`). Order creation reserves inventory; an authenticated provider response or verified notification settles the exact amount and records a unique merchant/provider reference in migration 031. Return URLs, browser QR scans, client polling state and legacy `order_paid` socket events are not payment proof. Old MiPay/demo notifications cannot change orders (HTTP 410). Historical orders are retained, not reclassified as verified.

Only CNY is supported. Refunds are whole-order, reviewed by authorized after-sales staff, and applied after provider confirmation. A shipped return requires receipt confirmation; returned goods are not automatically restocked. Never-shipped refunds restore inventory exactly once. Uncertain provider results are pending for reconciliation, not a claimed success. A verified payment received after order cancellation remains visible to the owner as requiring review; it cannot reopen the order. No partial refund, chargeback, cross-currency, or customized product production payments yet. Customized checkout remains fail closed until the real print/fulfillment contract is approved.

## Local configuration

No keys are needed for ordinary local development. Leave switches absent or `false`. Never use a merchant's actual private key in Git, test fixtures, screenshots, chat or logs.

| Variable                         | Required value for future merchant configuration                              |
| -------------------------------- | ----------------------------------------------------------------------------- |
| `MISHOP_PAYMENT_ENABLED`         | `true` only after acceptance and review                                       |
| `MISHOP_PAYMENT_SCHEMA_READY`    | `true` only after migration 031 completes                                     |
| `MISHOP_PAYMENT_PUBLIC_ORIGIN`   | Canonical public HTTPS origin, no path, no trailing slash                     |
| `MISHOP_WECHAT_PAY_ENABLED`      | `true` to use approved Native product                                         |
| `WECHAT_PAY_APP_ID`              | Actual linked application ID                                                  |
| `WECHAT_PAY_MCH_ID`              | Merchant ID                                                                   |
| `WECHAT_PAY_MERCHANT_SERIAL`     | Merchant signing certificate serial                                           |
| `WECHAT_PAY_PRIVATE_KEY`         | Merchant API signing RSA private PEM (escaped newlines supported)             |
| `WECHAT_PAY_PLATFORM_SERIAL`     | Trusted WeChat platform certificate serial or assigned platform public-key ID |
| `WECHAT_PAY_PLATFORM_PUBLIC_KEY` | Matching WeChat platform RSA public key PEM                                   |
| `WECHAT_PAY_API_V3_KEY`          | Merchant 32-byte API v3 key                                                   |
| `MISHOP_ALIPAY_ENABLED`          | `true` to use approved PC website payment product                             |
| `ALIPAY_APP_ID`                  | Merchant application ID                                                       |
| `ALIPAY_SELLER_ID`               | Linked merchant seller ID (PID)                                               |
| `ALIPAY_APP_PRIVATE_KEY`         | Application RSA2 signing private PEM                                          |
| `ALIPAY_PUBLIC_KEY`              | Alipay platform RSA2 public PEM, not application public key                   |

Use local ignored `.env.local` in development and a secret manager in production. Configure merchant callback URLs at the HTTPS origin: `/api/notify/wechat`, `/api/notify/wechat/refund`, `/api/notify/alipay`. Alipay's signed query reconciles refunds. Its return URL may display order status, never settle a payment. WeChat certificate/public-key rotation requires updating the trusted matching key and serial together before expiry. Callbacks must retain unmodified bytes. No outbound provider request is made if switches or required configuration are missing.

## Deployment and testing

Fresh databases include the payment ledger. For a legacy database missing the ledger, review its actual schema and back it up before applying historical migration `031-verified-payments.sql`. See the [database baseline](../ARCHITECTURE.md#数据库基线). The migration creates three ledger tables and adds the after-sales refunded enum state (orders.status already supports the value as VARCHAR). Do not fabricate/backfill provider receipts for legacy orders. In-place MySQL DDL is not one atomic transaction; verify all tables and the after-sales enum after migration. Never remove a live merchant attempt ledger when disabling payment. If a provider is unavailable, cancellation cannot release reserved stock until unpaid closure is confirmed.

Offline `src/modules/payments/providers.test.ts` uses generated RSA keys and injected fake transport; no provider requests. `src/modules/payments/ledger-db.test.ts` requires explicit `MISHOP_PAYMENT_LEDGER_DB_TEST=1`, a fresh disposable loopback non-3306 `/mishop_test` fixture with synthetic user and empty ledger. When seeding through the MySQL CLI, use `--default-character-set=utf8mb4` to preserve the Chinese sentinel name. Apply 031 only to that fixture for tests. Test concurrent confirmations, mismatches, duplicate notifications, closure races and stock once. Production readiness still requires merchant onboarding, sandbox/controlled merchant integration and refund reconciliation, monitoring, key rotation and independent security review. Never enable live funds just because local synthetic tests pass.

## Provider primary documentation

- WeChat [Native](https://pay.wechatpay.cn/doc/v3/merchant/4012791877), [signature verification](https://pay.wechatpay.cn/doc/v3/merchant/4012365342), [callback](https://pay.wechatpay.cn/doc/v3/merchant/4012791882), [close](https://pay.wechatpay.cn/doc/v3/merchant/4012791881), [refund](https://pay.wechatpay.cn/doc/v3/merchant/4012791883), [refund query](https://pay.wechatpay.cn/doc/v3/merchant/4012791884), [refund notification](https://pay.wechatpay.cn/doc/v3/merchant/4012791886).
- Alipay [PC product](https://developer.alibaba.com/docs/doc.htm?articleId=105899&docType=1&treeId=270), [official API list](https://developer.alibaba.com/docs/doc.htm?articleId=105900&docType=1&treeId=270), [official Node SDK](https://github.com/alipay/alipay-sdk-nodejs-all), [refund query](https://developer.alibaba.com/docs/api.htm?apiId=1049&docType=4).

## Local payment simulation

Migration 032 adds the distinct `simulated` ledger state. For local testing only, use `MISHOP_PAYMENT_SIMULATION_ENABLED=true` in ignored `.env.local` while all real payment enable flags remain off. The button is authenticated and owner-only; it locks the pending order and uses the persisted amount. The button constructs an internal provider-shaped signed callback using ephemeral in-process synthetic keys: WeChat RSA + AES-GCM, or Alipay RSA2. The synthetic `Request` passes the same `PaymentAdapter.paymentNotice` verification entry point used by real HTTP callbacks; it does not make an HTTP/network request or call the external provider. Only then may the guarded simulated transaction settle. It never creates a real verified transaction receipt or triggers a production fulfillment event; real refund creation rejects simulated payments. All simulated orders are marked `SIMULATED-...` for reconciliation, and cannot become verified by a provider callback. The gate accepts local `next dev` and local `next start` builds, requires a loopback `/mishop` database and exact same-origin loopback request, and rejects a non-loopback configured storefront origin, Vercel or any enabled real provider. Never deploy this setting as true.
