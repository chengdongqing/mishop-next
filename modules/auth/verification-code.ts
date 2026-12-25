import { randomInt, randomUUID } from "node:crypto";
import { getRedis } from "@/infrastructure/redis";
import { deliverVerificationEmail, smtpConfig } from "./mail";
import { verificationCode } from "./schemas";

export type Purpose = "login" | "signup" | "reset" | `change-${number}`;
function codeKey(target: string, purpose: Purpose) {
  return `auth:code:${purpose}:${target}`;
}
const issueScript = `
if not redis.call('SET',KEYS[1],'sent','NX','EX',60) then return 0 end
redis.call('HSET',KEYS[2],'code',ARGV[1],'attempts',0,'nonce','fixture')
redis.call('EXPIRE',KEYS[2],300)
return 1`;
const consumeScript = `
local code=redis.call('HGET',KEYS[1],'code')
if not code then return 0 end
if code==ARGV[1] then redis.call('DEL',KEYS[1]); return 1 end
if redis.call('HINCRBY',KEYS[1],'attempts',1)>=5 then redis.call('DEL',KEYS[1]) end
return 0`;

export async function issueCode(target: string, purpose: Purpose, code: string) {
  return (
    (await getRedis().eval(
      issueScript,
      2,
      `auth:cooldown:${target}`,
      codeKey(target, purpose),
      code,
    )) === 1
  );
}

export async function consumeCode(target: string, purpose: Purpose, code: string) {
  if (!verificationCode.safeParse(code).success) return false;
  return (await getRedis().eval(consumeScript, 1, codeKey(target, purpose), code)) === 1;
}

// The reservation blocks overlapping sends; completion records the actual
// result and imposes a full 60s retry window, including SMTP failures.
const reserveScript = `
local cooldown=redis.call('GET',KEYS[1])
if cooldown then
  if string.sub(cooldown,1,8)=='pending:' then return 'pending' end
  if cooldown=='failed' then return 'failed' end
  if cooldown=='sent' then return 'sent' end
  return 'cooldown'
end
redis.call('SET',KEYS[1],'pending:'..ARGV[2],'EX',120)
redis.call('HSET',KEYS[2],'code',ARGV[1],'attempts',0,'nonce',ARGV[2])
redis.call('EXPIRE',KEYS[2],300)
return 'reserved'`;

const completeScript = `
if redis.call('GET',KEYS[1]) ~= 'pending:'..ARGV[1] then return 0 end
if ARGV[2]=='failed' and redis.call('HGET',KEYS[2],'nonce')==ARGV[1] then redis.call('DEL',KEYS[2]) end
redis.call('SET',KEYS[1],ARGV[2],'EX',60)
return 1`;

export async function sendCode(target: string, purpose: Purpose, locale?: string) {
  const isEmail = target.includes("@");
  // Validate configuration before reserving any cooldown. No fake deliveries.
  if (isEmail && !smtpConfig())
    return { success: false, message: "邮箱发送服务未配置或发信邮箱格式错误" };
  if (
    !isEmail &&
    !(process.env.NODE_ENV === "development" && process.env.AUTH_DEV_SMS_CODES === "true")
  )
    return { success: false, message: "验证码发送服务尚未配置" };
  const code = randomInt(100000, 1000000).toString();
  const nonce = randomUUID();
  const cooldown = `auth:cooldown:${target}`;
  const key = codeKey(target, purpose);
  try {
    const redis = getRedis();
    const status = await redis.eval(reserveScript, 2, cooldown, key, code, nonce);
    if (status === "pending") return { success: false, message: "验证码正在发送，请稍后重试" };
    if (status === "failed")
      return { success: false, message: "上次发送失败，请等待重试间隔结束后重试" };
    if (status === "sent") return { success: false, message: "验证码已发送，请等待60秒后再试" };
    if (status !== "reserved") return { success: false, message: "请求仍在重试间隔内，请稍后重试" };
    let delivered = false;
    try {
      if (isEmail) delivered = await deliverVerificationEmail(target, code, locale);
      else {
        console.info("[明确开启的本地短信调试] 验证码", purpose, code);
        delivered = true;
      }
    } catch {
      // Do not emit arbitrary error objects that may contain SMTP credentials.
      console.warn("[验证码] Delivery failed", { stage: "delivery", code: "UNKNOWN" });
    }
    const finalized = await redis.eval(
      completeScript,
      2,
      cooldown,
      key,
      nonce,
      delivered ? "sent" : "failed",
    );
    if (!delivered || finalized !== 1)
      return { success: false, message: "验证码发送失败，请稍后重试" };
    return { success: true };
  } catch {
    console.warn("[验证码] Delivery state unavailable", { stage: "redis", code: "UNAVAILABLE" });
    return { success: false, message: "验证码发送失败，请稍后重试" };
  }
}
