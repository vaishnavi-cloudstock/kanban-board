const path = require("path");
const { Pool } = require("pg");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const requiredDatabaseVariables = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER"];

function validateDatabaseConfig() {
  const missingVariables = requiredDatabaseVariables.filter(
    (variable) => !process.env[variable]
  );

  if (missingVariables.length > 0) {
    throw new Error(
      `Missing database environment variables: ${missingVariables.join(", ")}`
    );
  }
}

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
  max: Number(process.env.DB_POOL_MAX || 10),
});

pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

async function testConnection() {
  validateDatabaseConfig();

  const client = await pool.connect();

  try {
    const result = await client.query("SELECT NOW() AS current_time");
    return result.rows[0];
  } finally {
    client.release();
  }
}

async function closePool() {
  await pool.end();
}

let shutdownHandlersRegistered = false;

function registerPoolShutdownHandlers() {
  if (shutdownHandlersRegistered) {
    return;
  }

  shutdownHandlersRegistered = true;

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, async () => {
      try {
        await closePool();
      } finally {
        process.exit(0);
      }
    });
  }
}

module.exports = {
  pool,
  testConnection,
  closePool,
  validateDatabaseConfig,
  registerPoolShutdownHandlers,
};
