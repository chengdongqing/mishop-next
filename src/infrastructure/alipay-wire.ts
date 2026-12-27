import { verify, type KeyLike } from "node:crypto";

export class AlipayWireError extends Error {
  constructor(readonly code: "invalid_provider_message" | "payment_verification_failed") {
    super(code);
  }
}

function requireEnvelope(condition: unknown): asserts condition {
  if (!condition) throw new AlipayWireError("payment_verification_failed");
}

export const isAlipaySignature = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 1024 &&
  value.length % 4 === 0 &&
  /^[A-Za-z0-9+/]+={0,2}$/.test(value);

export function alipayCanonical(params: Record<string, string>, notification = false) {
  return Object.keys(params)
    .sort()
    .filter((key) => key !== "sign" && (!notification || key !== "sign_type") && params[key] !== "")
    .map((key) => key + "=" + params[key])
    .join("&");
}
export function shanghaiTimestamp(date: Date) {
  // Alipay's API uses Asia/Shanghai wall-clock time, independent of server TZ.
  const shifted = new Date(date.getTime() + 8 * 3600_000);
  return shifted.toISOString().slice(0, 19).replace("T", " ");
}

function envelopeValues(raw: string) {
  const values: Record<string, { raw: string; value: unknown }> = Object.create(null);
  let i = 0;
  const skip = () => {
    while (i < raw.length && /[ \t\r\n]/.test(raw[i])) i++;
  };
  const string = () => {
    requireEnvelope(raw[i] === '"');
    const start = i++;
    for (; i < raw.length; i++) {
      if (raw[i] === "\\") {
        i++;
        continue;
      }
      if (raw[i] === '"') {
        i++;
        return raw.slice(start, i);
      }
    }
    throw new AlipayWireError("invalid_provider_message");
  };
  const value = () => {
    const start = i;
    if (raw[i] === '"') {
      string();
      return raw.slice(start, i);
    }
    let braces = 0,
      brackets = 0;
    for (; i < raw.length;) {
      const char = raw[i];
      if (char === '"') {
        string();
        continue;
      }
      if (char === "{") braces++;
      else if (char === "[") brackets++;
      else if (char === "}") {
        if (braces === 0 && brackets === 0) break;
        braces--;
      } else if (char === "]") brackets--;
      else if (char === "," && braces === 0 && brackets === 0) break;
      requireEnvelope(braces >= 0 && brackets >= 0);
      i++;
    }
    requireEnvelope(braces === 0 && brackets === 0 && i > start);
    return raw.slice(start, i).trimEnd();
  };
  try {
    skip();
    requireEnvelope(raw[i++] === "{");
    skip();
    while (raw[i] !== "}") {
      const key = JSON.parse(string()) as string;
      requireEnvelope(!Object.hasOwn(values, key));
      skip();
      requireEnvelope(raw[i++] === ":");
      skip();
      const rawValue = value();
      values[key] = { raw: rawValue, value: JSON.parse(rawValue) };
      skip();
      if (raw[i] === "}") break;
      requireEnvelope(raw[i++] === ",");
      skip();
      requireEnvelope(raw[i] !== "}");
    }
    requireEnvelope(raw[i++] === "}");
    skip();
    requireEnvelope(i === raw.length);
    return values;
  } catch {
    throw new AlipayWireError("invalid_provider_message");
  }
}
export function readVerifiedAlipayResponse(platformKey: KeyLike, method: string, raw: string) {
  const values = envelopeValues(raw),
    name = method.replaceAll(".", "_") + "_response";
  // An authenticated business error is useful for safe retry decisions.
  requireEnvelope(!(Object.hasOwn(values, name) && Object.hasOwn(values, "error_response")));
  const response = values[name] ?? values.error_response;
  const signature = values.sign?.value;
  requireEnvelope(
    response &&
      isAlipaySignature(signature) &&
      (!values.sign_type || values.sign_type.value === "RSA2"),
  );
  requireEnvelope(
    verify("RSA-SHA256", Buffer.from(response.raw), platformKey, Buffer.from(signature, "base64")),
  );
  const value = response.value;
  requireEnvelope(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}
