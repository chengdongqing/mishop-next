import { CredentialsSignin } from "next-auth";

/** Auth.js exposes only this generic code in redirects. The reason is returned by the
 * same-origin form action only after credential verification. It is not serialized in URLs. */
export class DisabledAccountError extends CredentialsSignin {
  code = "account_disabled";
  declare readonly reason: string;
  constructor(reason: string | null | undefined) {
    super();
    Object.defineProperty(this, "reason", {
      value: reason?.trim() || "请联系商城客服了解详情",
      enumerable: false,
    });
  }
}
