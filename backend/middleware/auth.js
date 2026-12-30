const { pool } = require("../config/db");

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

async function authenticate(req, res, next) {
  const id = req.cookies?.session;
  if (typeof id !== "string" || !uuid.test(id)) {
    return res.status(401).json({ message: "Login required" });
  }

  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.revoked_at IS NULL
       AND s.expires_at > NOW() AND u.is_active`,
    [id]
  );
  if (!rows.length) return res.status(401).json({ message: "Login required" });

  req.user = rows[0];
  next();
}

function authorize(...permissions) {
  if (!permissions.length || permissions.some(permission => typeof permission !== "string" || !permission.trim())) {
    throw new TypeError("A permission name is required");
  }

  return async function checkPermission(req, res, next) {
    if (!req.user?.id) return res.status(401).json({ message: "Login required" });

    const result = await pool.query(
      `SELECT 1 FROM user_roles ur
       JOIN role_permissions rp ON rp.role_id = ur.role_id
       JOIN permissions p ON p.id = rp.permission_id
       WHERE ur.user_id = $1 AND p.name = ANY($2::text[])
       LIMIT 1`,
      [req.user.id, permissions]
    );
    if (!result.rowCount) {
      return res.status(403).json({ message: "Permission denied" });
    }
    next();
  };
}

module.exports = { authenticate, authorize };
