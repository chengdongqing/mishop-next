import { describe, expect, it } from "vite-plus/test";
import { describeError, validateErrorDetail, MAX_STACK_FRAMES } from "./error-details";
describe("safe error/cause projection", () => {
  it("retains recognized semantics, known code and project/vendor frames but removes inputs", () => {
    const cause = Object.assign(new Error("SECRET_CREDENTIAL"), { code: "ECONNRESET" });
    cause.stack =
      "Error: SECRET_CREDENTIAL\n at trigger (/application/src/modules/auth/session.ts:14:3)\n at package (/application/node_modules/@scope/package/index.js:2:1)";
    const error = new TypeError("Cannot read properties of undefined (reading 'PRIVATE_TOKEN')", {
      cause,
    });
    error.stack =
      "TypeError: PRIVATE_TOKEN\n at fixture (/application/src/app/admin/logs/page.tsx:1:2)\n at other (https://example.invalid/private.js?token=SECRET_TOKEN:1:2)";
    const detail = describeError(error, "/application");
    expect(detail).toMatchObject({
      error: "TypeError",
      message: "undefined-property",
      frames: ["src/app/admin/logs/page.tsx:1:2"],
      truncated: true,
      cause: {
        error: "Error",
        errorCode: "ECONNRESET",
        message: "hidden",
        frames: ["src/modules/auth/session.ts:14:3", "node_modules/@scope/package/index.js:2:1"],
      },
    });
    expect(JSON.stringify(detail)).not.toMatch(/PRIVATE_TOKEN|SECRET_|application|example.invalid/);
  });
  it("bounds overall cause frame budgets; rejects raw messages and malformed frames", () => {
    const frame = "src/modules/auth/session.ts:1:2";
    const value = {
      error: "TypeError",
      message: "undefined-property",
      frames: Array(MAX_STACK_FRAMES + 6).fill(frame),
      truncated: false,
      cause: { error: "Error", message: "hidden", frames: [frame], truncated: false },
    };
    const result = validateErrorDetail(value);
    expect(result?.frames).toHaveLength(MAX_STACK_FRAMES);
    expect(result?.cause?.frames).toHaveLength(0);
    expect(result?.truncated).toBe(true);
    expect(validateErrorDetail({ ...value, message: "raw private" })).toBeUndefined();
    expect(
      validateErrorDetail({
        ...value,
        frames: ["https://token.example/private?auth=secret", "src/modules/../private.ts:1:2"],
      })?.frames,
    ).toEqual([]);
  });
});
