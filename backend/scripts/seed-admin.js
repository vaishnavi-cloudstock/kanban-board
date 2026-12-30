const { pool, closePool } = require("../config/db");

async function seedAdmin(db, email) {
  await db.query("BEGIN");
  try {
    await db.query("INSERT INTO roles (name) VALUES ('Admin') ON CONFLICT DO NOTHING");

    const { rows: [role] } = await db.query("SELECT id FROM roles WHERE name = 'Admin' FOR UPDATE");
    const { rows: [permission] } = await db.query("SELECT id FROM permissions WHERE name = 'rbac.manage' FOR UPDATE");
    if (!permission) throw new Error("Run npm run migrate before seeding Admin.");
    const linked = await db.query(
      "INSERT INTO role_permissions VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [role.id, permission.id]
    );
    if (linked.rowCount && (await db.query("SELECT 1 FROM user_roles WHERE role_id = $1 LIMIT 1", [role.id])).rowCount) {
      throw new Error("Existing Admin role has members. Review before granting rbac.manage.");
    }

    const names = ["board.create", "board.read", "board.update", "board.delete", "card.create", "card.update", "card.delete", "user.create", "user.update", "user.delete"];
    await db.query(
      `INSERT INTO role_permissions (role_id, permission_id)
       SELECT $1, id FROM permissions WHERE name = ANY($2::text[]) ON CONFLICT DO NOTHING`,
      [role.id, names]
    );

    if (email) {
      const result = await db.query(
        `SELECT id FROM users u WHERE email = $1 AND is_active
         AND EXISTS (SELECT 1 FROM sessions WHERE user_id = u.id)
         FOR UPDATE`, [email.trim().toLowerCase()]
      );
      if (!result.rowCount) throw new Error("Register and complete OTP verification first.");
      await db.query("INSERT INTO user_roles VALUES ($1, $2) ON CONFLICT DO NOTHING", [result.rows[0].id, role.id]);
    }
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}

async function main() {
  const db = await pool.connect();
  try {
    const email = process.argv[2] || process.env.ADMIN_EMAIL;
    await seedAdmin(db, email);
    console.log(email ? "Admin assigned." : "Admin role ready. No account assigned.");
  } finally {
    db.release();
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  }).finally(closePool);
}

module.exports = { seedAdmin };
