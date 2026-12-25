import nodemailer from "nodemailer";
import { z } from "zod";
import { createVerificationMail } from "./verification-mail-template";

/** Accept exactly one mailbox, optionally a display name. Never let a header
 * string be interpreted as an address list or as a control sequence. */
export function smtpMailbox(raw: string | undefined) {
  if (!raw || Array.from(raw).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127))
    return null;
  const value = raw.trim();
  const simple = z.email().safeParse(value);
  if (simple.success) return { address: simple.data };
  const match = /^([^<>;,@"]{1,100})\s*<([^<>]+)>$/.exec(value);
  if (!match) return null;
  const name = match[1].trim();
  const address = z.email().safeParse(match[2].trim());
  return name && address.success ? { name, address: address.data } : null;
}

const smtpCodes = new Set([
  "EAUTH",
  "EENVELOPE",
  "EMESSAGE",
  "ECONNECTION",
  "ETIMEDOUT",
  "ESOCKET",
  "EDNS",
  "ETLS",
  "EPROTOCOL",
  "ESTREAM",
]);
export function safeSmtpDiagnostic(error: unknown) {
  const detail =
    typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  const code =
    typeof detail.code === "string" && smtpCodes.has(detail.code) ? detail.code : "UNKNOWN";
  const command =
    typeof detail.command === "string" ? detail.command.toUpperCase().split(/\s/)[0] : "";
  const stage = [
    "CONN",
    "EHLO",
    "HELO",
    "STARTTLS",
    "AUTH",
    "MAIL",
    "RCPT",
    "DATA",
    "QUIT",
  ].includes(command)
    ? command
    : "UNKNOWN";
  const responseCode =
    typeof detail.responseCode === "number" &&
    Number.isInteger(detail.responseCode) &&
    detail.responseCode >= 100 &&
    detail.responseCode <= 599
      ? detail.responseCode
      : undefined;
  return { code, stage, responseCode };
}

export function smtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const from = smtpMailbox(process.env.SMTP_FROM);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASSWORD;
  const secure = process.env.SMTP_SECURE === "true";
  if (
    !host ||
    !from ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    Boolean(user) !== Boolean(pass)
  )
    return null;
  // Plaintext SMTP allowed exclusively for isolated loopback test fixture.
  const fixture =
    process.env.NODE_ENV === "test" &&
    process.env.MISHOP_SMTP_TEST === "1" &&
    ["127.0.0.1", "localhost", "::1"].includes(host);
  return {
    host,
    port,
    secure,
    requireTLS: !secure && !fixture,
    from,
    auth: user && pass ? { user, pass } : undefined,
  };
}

export async function deliverVerificationEmail(target: string, code: string, locale?: string) {
  const config = smtpConfig();
  if (!config) return false;
  const { from, ...connection } = config;
  const transport = nodemailer.createTransport({
    ...connection,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    tls: { minVersion: "TLSv1.2" },
  });
  try {
    const result = await transport.sendMail({
      from,
      to: target,
      ...createVerificationMail(code, locale),
    });
    const delivered = result.accepted.length > 0 && !result.rejected.length;
    if (!delivered) console.warn("[SMTP] Delivery failed", { code: "EENVELOPE", stage: "RCPT" });
    return delivered;
  } catch (error) {
    console.warn("[SMTP] Delivery failed", safeSmtpDiagnostic(error));
    return false;
  } finally {
    transport.close();
  }
}
