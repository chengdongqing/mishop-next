import bcrypt from "bcryptjs";
import { passwordLogin, legacyPasswordLogin, emailLogin } from "./schemas";
import { findPasswordAccount, findEmailAccount, findDisabledReason } from "./repository";
import { DisabledAccountError } from "./disabled-account";
import { consumeCode } from "./verification-code";

function identity(account: { id: number; sessionVersion: number }) {
  return { id: String(account.id), sessionVersion: account.sessionVersion };
}

export async function authenticateWithPassword(input: unknown, legacy = false) {
  const parsed = (legacy ? legacyPasswordLogin : passwordLogin).safeParse(input);
  if (!parsed.success) return null;
  const { identifier, password } = parsed.data;
  const account = await findPasswordAccount(identifier, legacy);
  // Avoid a fast path for an unknown account that reveals it through timing.
  const matched = await bcrypt.compare(
    password,
    account?.password || "$2b$10$6ewlS/7ZoA8cZfjQDyY0Qu5tXEUZpNNZL4tUx/zWvQatYG8RWPhEC",
  );
  if (!account?.password || !matched) return null;
  if (!account.enabled) throw new DisabledAccountError(await findDisabledReason(account.id));
  return identity(account);
}
export async function authenticateWithEmail(input: unknown) {
  const parsed = emailLogin.safeParse(input);
  if (!parsed.success) return null;
  const { email, verificationCode } = parsed.data;
  if (!(await consumeCode(email, "login", verificationCode))) return null;
  const account = await findEmailAccount(email);
  if (!account) return null;
  if (!account.enabled) throw new DisabledAccountError(await findDisabledReason(account.id));
  return identity(account);
}
