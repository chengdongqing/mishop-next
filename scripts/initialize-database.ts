import { initializeLocalDatabase, InitializationError } from "../src/app/seed/initialize";
import { loadEnvironment } from "./runtime";

loadEnvironment();
try {
  const args = process.argv.slice(2).filter((arg) => arg !== "--");
  if (args.length > 1 || (args.length === 1 && args[0] !== "--production")) {
    throw new InitializationError("Usage: pnpm run db:init [--production]");
  }
  const result = await initializeLocalDatabase({ production: args[0] === "--production" });
  console.log(`MiShop database: ${result.status}; ${result.migrationCount} schema scripts.`);
  if (result.status === "initialized" && result.demoData) {
    console.log(
      "Local demo data added: demo-cup, demo-personalized-mug (draft), demo-flash-sale, demo-product-launch, and DEMO- orders.",
    );
  }
} catch (error) {
  // Never emit arbitrary connection/SQL errors (they may contain credentials).
  console.error(
    error instanceof InitializationError
      ? error.message
      : "Database initialization failed. Check database connectivity, schema, and configuration.",
  );
  process.exitCode = 1;
}
