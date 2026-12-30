const path = require("path");
const { pool, closePool, validateDatabaseConfig } = require("../config/db");
const { runMigrations } = require("../lib/migration-runner");

async function main() {
  try {
    validateDatabaseConfig();
    await runMigrations({
      pool,
      migrationsDirectory: path.resolve(__dirname, "../migrations"),
    });
    console.log("Migrations completed successfully.");
  } finally {
    await closePool();
  }
}

main().catch((error) => {
  console.error("Migration failed:", error.message);
  process.exitCode = 1;
});
