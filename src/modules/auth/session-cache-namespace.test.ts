import { expect, it } from "vite-plus/test";
import { authCacheNamespace as ns } from "./session-cache-namespace";
it("separates shared Redis databases without including passwords, and supports explicit logical deployment aliases", () => {
  const a = ns("mysql://alice:secret@localhost:3306/mishop", "");
  expect(a).toMatch(/^[a-f0-9]{64}$/);
  expect(ns("mysql://bob:newSecret@127.0.0.1/mishop", "")).toBe(a);
  expect(ns("mysql://bob:newSecret@localhost:3307/mishop", "")).not.toBe(a);
  expect(ns("mysql://bob:newSecret@localhost:3306/another", "")).not.toBe(a);
  expect(ns("mysql://alice:secret@db-primary/mishop", "same-shop")).toBe(
    ns("mysql://bob:password@db-alias/mishop", "same-shop"),
  );
  expect(ns("mysql://alice:secret@db-primary/mishop", "different-shop")).not.toBe(
    ns("mysql://alice:secret@db-primary/mishop", "same-shop"),
  );
  expect(ns("mysql://alice:secret@db-primary/another", "same-shop")).not.toBe(
    ns("mysql://alice:secret@db-primary/mishop", "same-shop"),
  );
});
