import dotenv from "dotenv";

export function loadEnvironment() {
  dotenv.config({ path: [".env.local", ".env"], quiet: true });
}

export function onShutdown(close: () => Promise<void>) {
  let closing = false;
  function shutdown() {
    if (closing) return;
    closing = true;
    void Promise.resolve()
      .then(close)
      .catch((error) => {
        console.error("关闭服务失败", error);
        process.exitCode = 1;
      })
      .finally(() => {
        process.off("SIGINT", shutdown);
        process.off("SIGTERM", shutdown);
      });
  }
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
