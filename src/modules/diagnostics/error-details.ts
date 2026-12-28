/** Bounded error projections shared by server and browser. Never serialize arbitrary arguments. */
export const MAX_STACK_FRAMES = 20;
export const MAX_CAUSES = 4;
export const MAX_ERROR_INPUT = 16_384;
export const errorSources = [
  "next",
  "server-console",
  "uncaught",
  "rejection-warning",
  "browser-error",
  "browser-rejection",
  "browser-console",
] as const;
export type ErrorSource = (typeof errorSources)[number];
export const messageKinds = [
  "hidden",
  "undefined-property",
  "null-property",
  "reference",
  "not-function",
  "stack-overflow",
  "fetch",
  "network",
  "realtime-unavailable",
  "abort",
  "timeout",
  "syntax",
  "hydration",
  "chunk",
  "permission",
  "database",
  "redis",
  "worker",
  "payment",
  "render",
] as const;
export type MessageKind = (typeof messageKinds)[number];
export type ErrorDetail = {
  error: string;
  errorCode?: string;
  message: MessageKind;
  frames: string[];
  truncated: boolean;
  cause?: ErrorDetail;
};
const names = [
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "AbortError",
  "TimeoutError",
  "AggregateError",
  "ChunkLoadError",
  "ConsoleError",
  "UnhandledPromiseRejectionWarning",
  "Unknown",
];
export const allowedCodes = [
  "ETIMEDOUT",
  "ECONNREFUSED",
  "ECONNRESET",
  "EPIPE",
  "EHOSTUNREACH",
  "ENOTFOUND",
  "ER_LOCK_DEADLOCK",
  "ER_LOCK_WAIT_TIMEOUT",
  "ER_DUP_ENTRY",
  "ER_NO_SUCH_TABLE",
  "ER_BAD_FIELD_ERROR",
  "ERR_INVALID_ARG_TYPE",
  "ERR_INVALID_ARG_VALUE",
  "ERR_OUT_OF_RANGE",
];
function allowed(value: unknown, list: readonly string[]): value is string {
  return typeof value === "string" && list.includes(value);
}
function messageKind(raw: unknown): MessageKind {
  const text = typeof raw === "string" ? raw.slice(0, 512) : "";
  if (/^Cannot read properties of undefined(?: \(|$)/i.test(text)) return "undefined-property";
  if (/^Cannot read properties of null(?: \(|$)/i.test(text)) return "null-property";
  if (/^[\w.$]+ is not defined\b/i.test(text)) return "reference";
  if (/\bis not a function\b/i.test(text)) return "not-function";
  if (/^Maximum call stack size exceeded\b/i.test(text)) return "stack-overflow";
  if (/^(?:Failed to fetch|Load failed|NetworkError when attempting to fetch resource)/i.test(text))
    return "fetch";
  if (/^(?:NetworkError|Connection reset|Connection refused|Socket hang up)/i.test(text))
    return "network";
  if (/^(?:The operation was aborted|This operation was aborted|AbortError)/i.test(text))
    return "abort";
  if (/^(?:Timeout|Request timed out|The operation timed out)/i.test(text)) return "timeout";
  if (/^(?:Unexpected token|Unexpected end of JSON input|Invalid or unexpected token)/i.test(text))
    return "syntax";
  if (/^(?:Hydration failed|There was an error while hydrating)/i.test(text)) return "hydration";
  if (/^(?:Loading chunk|ChunkLoadError|Failed to load chunk)/i.test(text)) return "chunk";
  if (/^(?:Forbidden|Permission denied|Unauthorized)$/i.test(text)) return "permission";
  if (/^(?:数据库|Database)(?:连接| connection| query|查询| operation|操作)/i.test(text))
    return "database";
  if (/^Redis (?:连接异常|connection)/i.test(text)) return "redis";
  if (/^(?:订单 Worker 异常|订单队列连接异常|Order worker failed)/i.test(text)) return "worker";
  if (/^(?:支付|Payment )(?:失败|通知|回调|failed|callback)/i.test(text)) return "payment";
  if (/^(?:动态商品模板加载失败|Rendering failed)/i.test(text)) return "render";
  return "hidden";
}
export function safeStackFrame(frame: unknown): string | undefined {
  if (typeof frame !== "string" || frame.length > 200 || frame.includes("..")) return undefined;
  if (
    /^src\/(?:app|modules|services|infrastructure|lib|components|contexts|hooks|customization|jobs)\/[\w./()[\]-]+\.[cm]?[jt]sx?:\d+:\d+$/.test(
      frame,
    )
  )
    return frame;
  if (/^node_modules\/(?:@[-\w]+\/)?[-\w.]+\/[\w./-]+\.[cm]?[jt]sx?:\d+:\d+$/.test(frame))
    return frame;
  if (/^node:[\w/_-]+:\d+:\d+$/.test(frame)) return frame;
  if (/^\/_next\/static\/(?:chunks|runtime)\/[\w./-]+\.js:\d+:\d+$/.test(frame)) return frame;
  return undefined;
}
function extractFrame(raw: string, root?: string) {
  const line = raw.replaceAll("\\", "/").trim();
  if (!line.startsWith("at ") && !line.includes("@")) return undefined;
  const stripped = line.replace(/\)$/, "");
  const candidate = line.startsWith("at ")
    ? stripped.slice(stripped.lastIndexOf(" ") + 1).replace(/^\(/, "")
    : stripped.slice(stripped.indexOf("@") + 1);
  // Strip source-map virtual paths, machine-specific absolute prefixes and all URL query strings.
  const project = root ? candidate.indexOf(root.replaceAll("\\", "/") + "/src/") : -1;
  const virtual = /(?:webpack-internal:\/\/\/|webpack:\/\/|turbopack:\/\/).*?\/(src\/[^?#]+)$/.exec(
    candidate,
  )?.[1];
  if (project >= 0) return safeStackFrame(candidate.slice(project + root!.length + 1));
  if (virtual) return safeStackFrame(virtual);
  const vendor = candidate.lastIndexOf("/node_modules/");
  if (vendor >= 0) return safeStackFrame(candidate.slice(vendor + 1));
  const chunk = /(\/_next\/static\/(?:chunks|runtime)\/[^?#]+)$/.exec(candidate)?.[1];
  return safeStackFrame(chunk ?? candidate);
}
function shape(
  raw: unknown,
  root: string | undefined,
  depth: number,
  seen: Set<object>,
  budget: { remaining: number },
): ErrorDetail {
  const actual = raw instanceof Error ? raw : undefined;
  let stack = "",
    cause: unknown,
    message: unknown = typeof raw === "string" ? raw : undefined,
    error = "Unknown",
    code: unknown;
  if (actual && !seen.has(actual)) {
    seen.add(actual);
    try {
      error = allowed(actual.name, names) ? actual.name : "Error";
      message = actual.message;
      stack = typeof actual.stack === "string" ? actual.stack.slice(0, MAX_ERROR_INPUT) : "";
      cause = actual.cause;
      code = (actual as Error & { code?: unknown }).code;
    } catch {
      /* Never inspect arbitrary object getters. */
    }
  }
  const candidates = stack.split("\n").slice(1),
    frames = candidates.flatMap((line) => {
      const f = extractFrame(line, root);
      return f ? [f] : [];
    });
  const retained = frames.slice(0, budget.remaining);
  budget.remaining -= retained.length;
  return {
    error,
    ...(allowed(code, allowedCodes) ? { errorCode: code } : {}),
    message: messageKind(message),
    frames: retained,
    truncated:
      stack.length === MAX_ERROR_INPUT ||
      frames.length > retained.length ||
      candidates.some((line) => /^\s*at\s/.test(line) && !extractFrame(line, root)) ||
      !!(cause && (depth >= MAX_CAUSES - 1 || (typeof cause === "object" && seen.has(cause)))),
    ...(cause && depth < MAX_CAUSES - 1 && !(typeof cause === "object" && seen.has(cause))
      ? { cause: shape(cause, root, depth + 1, seen, budget) }
      : {}),
  };
}
export function describeError(value: unknown, root?: string): ErrorDetail {
  return shape(value, root, 0, new Set(), { remaining: MAX_STACK_FRAMES });
}
/** Validate untrusted browser reports again before retaining them; only fixed codes/frames. */
export function validateErrorDetail(
  value: unknown,
  depth = 0,
  budget = { remaining: MAX_STACK_FRAMES },
): ErrorDetail | undefined {
  if (!value || typeof value !== "object" || depth >= MAX_CAUSES) return undefined;
  const v = value as Partial<ErrorDetail>;
  if (!allowed(v.error, names) || !allowed(v.message, messageKinds) || !Array.isArray(v.frames))
    return undefined;
  const frames = v.frames.slice(0, budget.remaining).flatMap((frame) => {
    const f = safeStackFrame(frame);
    return f ? [f] : [];
  });
  budget.remaining -= frames.length;
  const cause = validateErrorDetail(v.cause, depth + 1, budget);
  return {
    error: v.error,
    message: v.message as MessageKind,
    ...(allowed(v.errorCode, allowedCodes) ? { errorCode: v.errorCode } : {}),
    frames,
    truncated: !!v.truncated || frames.length !== v.frames.length || !!(v.cause && !cause),
    ...(cause ? { cause } : {}),
  };
}
