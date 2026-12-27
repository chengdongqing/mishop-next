import { initializeLocalDatabase, InitializationError } from "../src/app/seed/initialize";
import { loadEnvironment } from "./runtime";

loadEnvironment();
try {
  const result = await initializeLocalDatabase();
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
