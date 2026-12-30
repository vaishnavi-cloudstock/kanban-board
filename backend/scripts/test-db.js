const { testConnection, closePool } = require("../config/db");

async function main() {
  try {
    const result = await testConnection();
    console.log("Database connection successful:", result.current_time);
  } finally {
    await closePool();
  }
}

main().catch((error) => {
  console.error("Database connection failed:", error.message);
  process.exitCode = 1;
});
