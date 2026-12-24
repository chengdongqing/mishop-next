import bcrypt from "bcryptjs";
import { passwordLogin, smsLogin } from "./schemas";
import { findPasswordAccount, findOrCreatePhoneAccount, findDisabledReason } from "./repository";
import { DisabledAccountError } from "./disabled-account";
import { consumeCode } from "./verification-code";

function identity(account: { id: number; sessionVersion: number }) {
  return { id: String(account.id), sessionVersion: account.sessionVersion };
}

export async function authenticateWithPassword(input: unknown) {
  const parsed = passwordLogin.safeParse(input);
  if (!parsed.success) return null;
  const { identifier, password } = parsed.data;
  const account = await findPasswordAccount(identifier);
  if (!account || !(await bcrypt.compare(password, account.password))) return null;
  if (!account.enabled) throw new DisabledAccountError(await findDisabledReason(account.id));
  return identity(account);
}
export async function authenticateWithSms(input: unknown) {
  const parsed = smsLogin.safeParse(input);
  if (!parsed.success) return null;
  const { phone, verificationCode } = parsed.data;
  if (!(await consumeCode(phone, "login", verificationCode))) return null;
  const account = await findOrCreatePhoneAccount(phone);
  if (!account) return null;
  if (!account.enabled) throw new DisabledAccountError(await findDisabledReason(account.id));
  return identity(account);
}
