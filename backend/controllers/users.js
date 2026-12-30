const { pool } = require("../config/db");

async function updateUser(req, res) {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 100 || Object.keys(req.body).length !== 1) {
    return res.status(400).json({ message: "Only a name of 1 to 100 characters is allowed" });
  }
  const { rows } = await pool.query(
    "UPDATE users SET name = $1, updated_at = NOW() WHERE id = $2 RETURNING id, name, email",
    [name, req.params.id]
  );
  if (!rows.length) return res.sendStatus(404);
  res.json(rows[0]);
}

async function deleteUser(req, res) {
  const id = req.params.id.toLowerCase();
  if (id === req.user.id) return res.status(409).json({ message: "You cannot delete your own account" });
  try {
    const result = await pool.query(
      `DELETE FROM users WHERE id = $1 AND NOT EXISTS (
        SELECT 1 FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id
        JOIN permissions p ON p.id = rp.permission_id
        WHERE ur.user_id = $1 AND p.name = 'rbac.manage'
      )`, [id]
    );
    if (!result.rowCount) {
      return res.status(409).json({ message: "User missing or protected by RBAC management access" });
    }
    res.sendStatus(204);
  } catch (err) {
    if (["23503", "23001"].includes(err.code)) {
      return res.status(409).json({ message: "This user still owns boards and cannot be deleted" });
    }
    throw err;
  }
}

module.exports = { updateUser, deleteUser };
