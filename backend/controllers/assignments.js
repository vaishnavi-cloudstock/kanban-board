const { pool } = require("../config/db");

// All identifiers come from the two fixed definitions below.
function assignments(parent, mapping, owner, target, key) {
  async function list(req, res) {
    const { rows } = await pool.query(
      `SELECT t.id, t.name, t.description FROM ${parent} p
       LEFT JOIN ${mapping} m ON m.${owner} = p.id
       LEFT JOIN ${target} t ON t.id = m.${key}
       WHERE p.id = $1 ORDER BY t.name`,
      [req.params.id],
    );
    if (!rows.length) {
      const label = parent === "users" ? "User" : "Role";
      return res
        .status(404)
        .json({ message: label + " no longer exists. Select another record." });
    }
    res.json(rows.filter((row) => row.id));
  }

  async function grant(req, res) {
    try {
      await pool.query(
        `INSERT INTO ${mapping} (${owner}, ${key}) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [req.params.id, req.params.targetId],
      );
    } catch (error) {
      if (error.code !== "23503") throw error;
      const labels = {
        user_id: "User",
        role_id: "Role",
        permission_id: "Permission",
      };
      const label = labels[error.constraint.includes(owner) ? owner : key];
      return res
        .status(404)
        .json({ message: label + " no longer exists. Select another record." });
    }
    res.sendStatus(204);
  }

  async function revoke(req, res) {
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      // Serialize removals to prevent concurrent requests removing all administrators.
      await db.query(
        "SELECT id FROM permissions WHERE name = 'rbac.manage' FOR UPDATE",
      );
      const removed = await db.query(
        `DELETE FROM ${mapping} WHERE ${owner} = $1 AND ${key} = $2`,
        [req.params.id, req.params.targetId],
      );
      if (!removed.rowCount) {
        await db.query("ROLLBACK");
        return res.sendStatus(404);
      }
      const managers = await db.query(
        `SELECT 1 FROM users u JOIN user_roles ur ON ur.user_id = u.id
         JOIN role_permissions rp ON rp.role_id = ur.role_id
         JOIN permissions p ON p.id = rp.permission_id
         WHERE u.is_active AND p.name = 'rbac.manage'
         AND EXISTS (SELECT 1 FROM sessions WHERE user_id = u.id) LIMIT 1`,
      );
      if (!managers.rowCount) {
        await db.query("ROLLBACK");
        return res
          .status(409)
          .json({ message: "Keep at least one active RBAC administrator" });
      }
      await db.query("COMMIT");
      res.sendStatus(204);
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
  }

  return { list, grant, revoke };
}

async function listUsers(req, res) {
  const result = await pool.query(
    "SELECT id, name, email FROM users ORDER BY name, email",
  );
  res.json(result.rows);
}

module.exports = {
  listUsers,
  userRoles: assignments("users", "user_roles", "user_id", "roles", "role_id"),
  rolePermissions: assignments(
    "roles",
    "role_permissions",
    "role_id",
    "permissions",
    "permission_id",
  ),
};
