const fs = require("fs");
const path = require("path");

function loadMigrations(migrationsDirectory) {
  if (!fs.existsSync(migrationsDirectory)) {
    throw new Error(`Migrations directory does not exist: ${migrationsDirectory}`);
  }

  return fs
    .readdirSync(migrationsDirectory)
    .filter((file) => file.endsWith(".js"))
    .map((file) => {
      const migration = require(path.join(migrationsDirectory, file));

      if (!migration.id || typeof migration.up !== "function") {
        throw new Error(`Invalid migration file: ${file}`);
      }

      return migration;
    });
}

function validateAndOrderMigrations(migrations) {
  const migrationById = new Map();

  for (const migration of migrations) {
    if (migrationById.has(migration.id)) {
      throw new Error(`Duplicate migration id: ${migration.id}`);
    }

    migrationById.set(migration.id, migration);
  }

  const ordered = [];
  const visiting = new Set();
  const visited = new Set();

  function visit(migration) {
    if (visited.has(migration.id)) {
      return;
    }

    if (visiting.has(migration.id)) {
      throw new Error(`Circular migration dependency at: ${migration.id}`);
    }

    visiting.add(migration.id);

    for (const dependencyId of migration.dependsOn || []) {
      const dependency = migrationById.get(dependencyId);

      if (!dependency) {
        throw new Error(
          `Migration ${migration.id} depends on missing migration ${dependencyId}`
        );
      }

      visit(dependency);
    }

    visiting.delete(migration.id);
    visited.add(migration.id);
    ordered.push(migration);
  }

  for (const migration of migrations) {
    visit(migration);
  }

  return ordered;
}

async function ensureMigrationHistoryTable(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "schema_migrations" (
      "id" VARCHAR(255) PRIMARY KEY,
      "executed_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function runMigrations({ pool, migrationsDirectory }) {
  const migrations = validateAndOrderMigrations(loadMigrations(migrationsDirectory));

  await ensureMigrationHistoryTable(pool);

  const completedResult = await pool.query(
    'SELECT "id" FROM "schema_migrations"'
  );
  const completedIds = new Set(completedResult.rows.map((row) => row.id));

  for (const migration of migrations) {
    if (completedIds.has(migration.id)) {
      continue;
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [migration.id]);

      const alreadyApplied = await client.query(
        'SELECT 1 FROM "schema_migrations" WHERE "id" = $1',
        [migration.id]
      );

      if (alreadyApplied.rowCount === 0) {
        await migration.up(client);
        await client.query(
          'INSERT INTO "schema_migrations" ("id") VALUES ($1)',
          [migration.id]
        );
      }

      await client.query("COMMIT");
      completedIds.add(migration.id);
    } catch (error) {
      await client.query("ROLLBACK");
      throw new Error(`Migration ${migration.id} failed: ${error.message}`);
    } finally {
      client.release();
    }
  }
}

module.exports = {
  runMigrations,
};
