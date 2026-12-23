function connectionUrl(name: "DATABASE_URL" | "REDIS_URL", protocols: string[]) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`缺少环境变量 ${name}`);
  const url = URL.parse(value);
  if (
    !url ||
    !protocols.includes(url.protocol) ||
    !url.hostname ||
    url.port === "0" ||
    (name === "DATABASE_URL" ? !/^\/[^/]+$/.test(url.pathname) : !/^\/?[0-9]*$/.test(url.pathname))
  ) {
    throw new Error(`${name} 格式无效`);
  }
  return value;
}
export function databaseUrl() {
  return connectionUrl("DATABASE_URL", ["mysql:"]);
}
export function redisUrl() {
  return connectionUrl("REDIS_URL", ["redis:", "rediss:"]);
}
export function paymentTimeoutMinutes() {
  const minutes = Number(process.env.PAYMENT_TIMEOUT ?? 30);
  if (!Number.isFinite(minutes) || minutes <= 0 || !Number.isSafeInteger(minutes * 60000))
    throw new Error("PAYMENT_TIMEOUT 必须为正数，单位为分钟");
  return minutes;
}
