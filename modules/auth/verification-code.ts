import { randomInt } from "node:crypto";
import { getRedis } from "@/infrastructure/redis";
import { verificationCode } from "./schemas";

export type Purpose = "login" | "signup" | "reset" | `change-${number}`;
function codeKey(target: string, purpose: Purpose) {
  return `auth:code:${purpose}:${target}`;
}
const issueScript = `
if not redis.call('SET',KEYS[1],'1','NX','EX',60) then return 0 end
redis.call('HSET',KEYS[2],'code',ARGV[1],'attempts',0)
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

export async function sendCode(target: string, purpose: Purpose) {
  if (process.env.NODE_ENV !== "development")
    return { success: false, message: "验证码发送服务尚未配置" };
  const code = randomInt(100000, 1000000).toString();
  try {
    if (!(await issueCode(target, purpose, code)))
      return { success: false, message: "发送过于频繁，请稍后重试" };
    console.info("[开发环境] 验证码", purpose, code);
    return { success: true };
  } catch {
    return { success: false, message: "验证码发送失败，请稍后重试" };
  }
}
