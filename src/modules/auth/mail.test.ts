import { createServer } from "node:net";
import { expect, it, vi } from "vite-plus/test";
import { deliverVerificationEmail, smtpConfig } from "./mail";

it("标准 SMTP 等待收到 DATA 250，生产必需 TLS", async () => {
  const messages: string[] = [];
  const server = createServer((socket) => {
    socket.write("220 fixture ESMTP\r\n");
    let buffer = "",
      data = false,
      message = "";
    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      for (let end; (end = buffer.indexOf("\r\n")) >= 0;) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data) {
          if (line === ".") {
            messages.push(message);
            data = false;
            socket.write("250 queued\r\n");
          } else message += line + "\n";
        } else if (/^EHLO/i.test(line)) socket.write("250 fixture\r\n");
        else if (/^(MAIL FROM|RCPT TO)/i.test(line)) socket.write("250 OK\r\n");
        else if (line === "DATA") {
          data = true;
          socket.write("354 end with dot\r\n");
        } else if (line === "QUIT") socket.end("221 bye\r\n");
        else socket.write("500 unexpected\r\n");
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("missing port");
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("MISHOP_SMTP_TEST", "1");
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", String(address.port));
    vi.stubEnv("SMTP_SECURE", "false");
    vi.stubEnv("SMTP_FROM", "sender@example.invalid");
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_PASSWORD", "");
    expect(await deliverVerificationEmail("recipient@example.invalid", "123456", "en")).toBe(true);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain("123456");
    expect(messages[0]).toContain("recipient@example.invalid");
    expect(messages[0]).toContain("multipart/alternative");
    expect(messages[0]).toContain("text/plain");
    expect(messages[0]).toContain("text/html");
    expect(messages[0]).toContain("Your MiShop verification code");
    expect(messages[0]).toContain("Verify your email");
    vi.stubEnv("NODE_ENV", "production");
    expect(smtpConfig()?.requireTLS).toBe(true);
    vi.stubEnv("SMTP_HOST", "");
    expect(await deliverVerificationEmail("recipient@example.invalid", "123456")).toBe(false);
  } finally {
    vi.unstubAllEnvs();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}, 10000);
