import { initializeLocalDatabase, InitializationError } from "../app/seed/initialize";
import { loadEnvironment } from "./runtime";

loadEnvironment();
try {
  const result = await initializeLocalDatabase();
  console.log(`MiShop database: ${result.status}; ${result.migrationCount} schema scripts.`);
} catch (error) {
  // Never emit arbitrary connection/SQL errors (they may contain credentials).
  console.error(
    error instanceof InitializationError
      ? error.message
      : "Database initialization failed. Check database connectivity, schema, and configuration.",
  );
  process.exitCode = 1;
}
