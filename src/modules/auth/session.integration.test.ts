import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { expect, it, vi } from "vite-plus/test";
import mysql from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import bcrypt from "bcryptjs";
import * as schema from "@/lib/schema";
import * as database from "@/infrastructure/database";
import { issueCode } from "./verification-code";
import { authMutation, closeAuthCache } from "./session-cache";
import { closeRedis } from "@/infrastructure/redis";
import { eq, sql } from "drizzle-orm";

// 所有账号操作都使用同一连接上的临时表。不会修改持久化的用户数据。
it.skipIf(!process.env.TEST_DATABASE_URL || !process.env.TEST_REDIS_URL)(
  "真实数据库邮箱登录、拒绝手机号登录、会话撤销及账号删除",
  async () => {
    const connection = await mysql.createConnection(process.env.TEST_DATABASE_URL!);
    try {
      await connection.query(`CREATE TEMPORARY TABLE users (
 id INT PRIMARY KEY AUTO_INCREMENT, phone VARCHAR(11) UNIQUE NULL,
 email VARCHAR(254) UNIQUE, email_verified_at TIMESTAMP NULL,password VARCHAR(255) NULL, session_version INT NOT NULL DEFAULT 1, enabled BOOLEAN NOT NULL DEFAULT TRUE,
 name VARCHAR(255), avatar_url VARCHAR(255), gender VARCHAR(10), created_at TIMESTAMP NULL, updated_at TIMESTAMP NULL
) ENGINE=InnoDB`);
      await connection.query(
        "CREATE TEMPORARY TABLE customer_login_events (id INT PRIMARY KEY AUTO_INCREMENT,user_id INT,method VARCHAR(20),source_ip VARCHAR(45),ip_source VARCHAR(40),timezone VARCHAR(80),user_agent VARCHAR(500),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)",
      );
      await connection.query(`CREATE TEMPORARY TABLE auth_sessions (
        id VARCHAR(64) PRIMARY KEY,user_id INT NOT NULL,session_version INT NOT NULL,login_method VARCHAR(20) NOT NULL,
        browser_family VARCHAR(24) NOT NULL, os_family VARCHAR(24) NOT NULL,login_at TIMESTAMP NOT NULL,last_activity_at TIMESTAMP NOT NULL,expires_at TIMESTAMP NOT NULL
      ) ENGINE=InnoDB`);
      const db = drizzle({ client: connection, schema, mode: "default" });
      vi.spyOn(database, "getDatabase").mockReturnValue(
        db as ReturnType<typeof database.getDatabase>,
      );
      vi.stubEnv("AUTH_SECRET", randomUUID());
      vi.stubEnv("AUTH_TRUST_HOST", "true");
      vi.stubEnv("AUTH_URL", "http://localhost");
      vi.stubEnv("REDIS_URL", process.env.TEST_REDIS_URL);
      vi.stubEnv("DATABASE_URL", process.env.TEST_DATABASE_URL);
      const { handlers } = await import("@/auth");
      const root = "http://localhost/api/auth/";
      async function submitCredentials(provider: string, values: Record<string, string>) {
        const csrf = await handlers.GET(new NextRequest(root + "csrf"));
        const { csrfToken } = await csrf.json();
        const cookie = csrf.headers
          .getSetCookie()
          .map((c) => c.split(";")[0])
          .join("; ");
        return handlers.POST(
          new NextRequest(root + "callback/" + provider, {
            method: "POST",
            headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ csrfToken, agreed: "1", ...values }),
          }),
        );
      }
      async function login(provider: "email-code" | "password", values: Record<string, string>) {
        const result = await submitCredentials(provider, values);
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
      await connection.execute(
        "INSERT INTO users(phone,email,password,email_verified_at) VALUES (?,?,?,CURRENT_TIMESTAMP)",
        ["13800000001", email, await bcrypt.hash(password, 4)],
      );
      const byEmail = await login("password", { identifier: email, password });
      const secondEmail = await login("password", { identifier: email, password });
      expect((await byEmail()).sessionId).toMatch(/^[a-f0-9]{64}$/);
      expect((await secondEmail()).sessionId).not.toBe((await byEmail()).sessionId);
      expect((await byEmail()).sessionId).toBe((await byEmail()).sessionId);
      await connection.execute("INSERT INTO users(phone,password) VALUES (?,?)", [
        "13800000002",
        await bcrypt.hash(password, 4),
      ]);
      const rejected = [
        await submitCredentials("password", { identifier: "13800000002", password }),
        await submitCredentials("legacy-password", { identifier: "13800000002", password }),
      ];
      for (const result of rejected)
        expect(
          result.headers.getSetCookie().some((c) => c.startsWith("authjs.session-token=")),
        ).toBe(false);
      const providers = await (await handlers.GET(new NextRequest(root + "providers"))).json();
      expect(providers).not.toHaveProperty("legacy-password");
      expect((await byEmail()).user).toEqual({ id: "1" });
      const [oldRows] = await connection.query<mysql.RowDataPacket[]>(
        "SELECT phone, password FROM users WHERE id=2",
      );
      expect(oldRows[0].phone).toBe("13800000002");
      expect(await bcrypt.compare(password, oldRows[0].password)).toBe(true);
      const authDb = database.getDatabase();
      await authMutation(authDb, async (tx, fence) => {
        await fence(1);
        await tx
          .update(schema.users)
          .set({ sessionVersion: sql`${schema.users.sessionVersion} + 1` })
          .where(eq(schema.users.id, 1));
      });
      expect(await byEmail()).toBeNull();
      expect(await secondEmail()).toBeNull();
      const otpEmail = randomUUID() + "@example.invalid";
      await connection.execute(
        "INSERT INTO users(email,email_verified_at) VALUES (?,CURRENT_TIMESTAMP)",
        [otpEmail],
      );
      const verificationCode = "123456";
      expect(await issueCode(otpEmail, "login", verificationCode)).toBe(true);
      const byCode = await login("email-code", { email: otpEmail, verificationCode });
      expect((await byCode()).user).toEqual({ id: "3" });
      await authMutation(authDb, async (tx, fence) => {
        await fence(3);
        await tx.delete(schema.users).where(eq(schema.users.id, 3));
      });
      expect(await byCode()).toBeNull();
    } finally {
      await closeAuthCache();
      closeRedis();
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      await connection.end();
    }
  },
  15000,
);
