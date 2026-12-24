import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { expect, it, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import bcrypt from "bcryptjs";
import * as schema from "@/lib/schema";
import * as database from "@/infrastructure/database";
import { issueCode } from "./verification-code";

// 所有账号操作都使用同一连接上的临时表。不会修改持久化的用户数据。
it.skipIf(!process.env.TEST_DATABASE_URL || !process.env.TEST_REDIS_URL)(
  "真实数据库登录、短信注册、会话撤销及账号删除",
  async () => {
    const connection = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      await connection.query(`CREATE TEMPORARY TABLE users (
 id INT PRIMARY KEY AUTO_INCREMENT, phone VARCHAR(11) UNIQUE NOT NULL,
 email VARCHAR(50) UNIQUE, password VARCHAR(255) NOT NULL, session_version INT NOT NULL DEFAULT 1, enabled BOOLEAN NOT NULL DEFAULT TRUE,
 name VARCHAR(255), avatar_url VARCHAR(255), gender VARCHAR(10), created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL
) ENGINE=InnoDB`);
      await connection.query(
        "CREATE TEMPORARY TABLE customer_login_events (id INT PRIMARY KEY AUTO_INCREMENT,user_id INT,method VARCHAR(20),source_ip VARCHAR(45),ip_source VARCHAR(40),timezone VARCHAR(80),user_agent VARCHAR(500),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)",
      );
      const db = drizzle({ client: connection, schema, mode: "default" });
      vi.spyOn(database, "getDatabase").mockReturnValue(
        db as ReturnType<typeof database.getDatabase>,
      );
      vi.stubEnv("AUTH_SECRET", randomUUID());
      vi.stubEnv("AUTH_TRUST_HOST", "true");
      vi.stubEnv("AUTH_URL", "http://localhost");
      vi.stubEnv("REDIS_URL", process.env.TEST_REDIS_URL);
      const { handlers } = await import("@/auth");
      const root = "http://localhost/api/auth/";
      async function login(provider: "sms" | "password", values: Record<string, string>) {
        const csrf = await handlers.GET(new NextRequest(root + "csrf"));
        const { csrfToken } = await csrf.json();
        const cookie = csrf.headers
          .getSetCookie()
          .map((c) => c.split(";")[0])
          .join("; ");
        const result = await handlers.POST(
          new NextRequest(root + "callback/" + provider, {
            method: "POST",
            headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ csrfToken, ...values }),
          }),
        );
        const session = result.headers
          .getSetCookie()
          .find((c) => c.startsWith("authjs.session-token="))
          ?.split(";")[0];
        if (!session) throw new Error("未创建登录会话");
        return async () =>
          (
            await handlers.GET(new NextRequest(root + "session", { headers: { cookie: session } }))
          ).json();
      }
      const email = "test@example.invalid";
      const password = "example123";
      await connection.execute("INSERT INTO users(phone,email,password) VALUES (?,?,?)", [
        "13800000001",
        email,
        await bcrypt.hash(password, 4),
      ]);
      const byEmail = await login("password", { identifier: email, password });
      const byPhone = await login("password", { identifier: "13800000001", password });
      expect((await byEmail()).user).toEqual({ id: "1" });
      expect((await byPhone()).user).toEqual({ id: "1" });
      await connection.execute("UPDATE users SET session_version=session_version+1 WHERE id=1");
      expect(await byEmail()).toBeNull();
      expect(await byPhone()).toBeNull();
      const phone = "139" + randomUUID().replace(/\D/g, "").slice(0, 8).padEnd(8, "0");
      const verificationCode = "123456";
      expect(await issueCode(phone, "login", verificationCode)).toBe(true);
      const byCode = await login("sms", { phone, verificationCode });
      expect((await byCode()).user).toEqual({ id: "2" });
      await connection.execute("DELETE FROM users WHERE id=2");
      expect(await byCode()).toBeNull();
    } finally {
      globalThis.mishopRedis?.disconnect();
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      await connection.end();
    }
  },
  15000,
);
