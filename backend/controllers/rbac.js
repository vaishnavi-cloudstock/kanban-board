const { pool } = require("../config/db");

function resource(table, inUse) {
  const fields = "id, name, description, created_at";

  async function list(req, res) {
    const result = await pool.query(`SELECT ${fields} FROM ${table} ORDER BY name`);
    res.json(result.rows);
  }

  async function get(req, res) {
    const result = await pool.query(`SELECT ${fields} FROM ${table} WHERE id = $1`, [req.params.id]);
    if (!result.rowCount) return res.sendStatus(404);
    res.json(result.rows[0]);
  }

  async function save(req, res) {
    const { name, description = null } = req.body || {};
    if (typeof name !== "string" || !name.trim() ||
        (description !== null && typeof description !== "string")) {
      return res.status(400).json({ message: "Provide a name and optional text description" });
    }

    const values = [name.trim(), description];
    if (!req.params.id) {
      const result = await pool.query(
        `INSERT INTO ${table} (name, description) VALUES ($1, $2) RETURNING ${fields}`, values
      );
      return res.status(201).json(result.rows[0]);
    }
    return change(req.params.id, res, values);
  }

  async function change(id, res, values) {
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      const current = await db.query(`SELECT name FROM ${table} WHERE id = $1 FOR UPDATE`, [id]);
      if (!current.rowCount) {
        await db.query("ROLLBACK");
        return res.sendStatus(404);
      }
      // Prevent cascading assignment loss and renaming an assigned permission.
      if ((!values || (table === "permissions" && current.rows[0].name !== values[0])) &&
          (await db.query(inUse, [id])).rowCount) {
        await db.query("ROLLBACK");
        return res.status(409).json({ message: "Remove existing assignments first" });
      }
      const result = values
        ? await db.query(`UPDATE ${table} SET name = $1, description = $2 WHERE id = $3 RETURNING ${fields}`, [...values, id])
        : await db.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
      await db.query("COMMIT");
      return values ? res.json(result.rows[0]) : res.sendStatus(204);
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
  }

  return { list, get, save, remove: (req, res) => change(req.params.id, res) };
}

module.exports = {
  roles: resource("roles", "SELECT 1 FROM user_roles WHERE role_id = $1 UNION ALL SELECT 1 FROM role_permissions WHERE role_id = $1 LIMIT 1"),
  permissions: resource("permissions", "SELECT 1 FROM role_permissions WHERE permission_id = $1 LIMIT 1"),
};
