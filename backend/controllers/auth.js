const bcrypt = require("bcrypt");
const { randomInt } = require("node:crypto");
const { pool } = require("../config/db");
const { sendOtp } = require("../config/mail");

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const cookie = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function credentials(body) {
  const { email, password } = body || {};
  if (typeof email !== "string" || typeof password !== "string") return;
  const normalized = email.trim().toLowerCase();
  if (normalized.length > 255 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(normalized)) return;
  if (!password || Buffer.byteLength(password) > 72) return;
  return { email: normalized, password };
}

function invalidCode(res) {
  return res.status(401).json({ message: "Invalid or expired challenge or code" });
}

async function challenge(user, res, previousId) {
  const otp = String(randomInt(100000, 1000000));
  const hash = await bcrypt.hash(otp, 10);
  const result = await transaction(async (db) => {
    // Serialize issuance with verification so only one code stays valid.
    await db.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [user.id]);
    const { rows } = await db.query(
      `SELECT id, created_at > NOW() - INTERVAL '60 seconds' AS recent
       FROM two_factor_codes WHERE user_id = $1 AND used_at IS NULL
       AND expires_at > NOW() AND attempts < 5 FOR UPDATE`, [user.id]
    );
    if (previousId && !rows.some(row => row.id === previousId)) return null;
    if (rows.some(row => row.recent)) return { limited: true };

    await db.query(
      "UPDATE two_factor_codes SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL",
      [user.id]
    );
    const inserted = await db.query(
      `INSERT INTO two_factor_codes (user_id, otp_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '5 minutes') RETURNING id`, [user.id, hash]
    );
    return inserted.rows[0];
  });

  if (!result) return invalidCode(res);
  if (result.limited) return res.status(429).json({ message: "Wait 60 seconds before requesting another code" });
  try {
    await sendOtp(user.email, otp);
  } catch (error) {
    console.error("OTP delivery failed", error.code || error.name);
    await pool.query("UPDATE two_factor_codes SET used_at = NOW() WHERE id = $1", [result.id]);
    return res.status(503).json({ message: "Email unavailable. Retry through login." });
  }
  res.status(202).json({ challengeId: result.id, expiresIn: 300 });
}

async function createAccount(req, res, onCreated) {
  const input = credentials(req.body);
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!input || input.password.length < 8 || !name || name.length > 100) {
    return res.status(400).json({ message: "Provide a name, valid email and password (8+ characters, max 72 bytes)" });
  }
  const hash = await bcrypt.hash(input.password, 12);
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING RETURNING id, name, email`,
    [name, input.email, hash]
  );
  if (!rows.length) return res.status(409).json({ message: "Email already registered." });
  return onCreated(rows[0]);
}

function register(req, res) {
  return createAccount(req, res, user => challenge(user, res));
}

function createUser(req, res) {
  return createAccount(req, res, user => res.status(201).json(user));
}

async function login(req, res) {
  const input = credentials(req.body);
  if (!input) return res.status(400).json({ message: "Email and password required" });
  const { rows } = await pool.query(
    "SELECT id, email, password_hash FROM users WHERE email = $1 AND is_active", [input.email]
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
    return res.status(401).json({ message: "Invalid credentials" });
  }
  return challenge(user, res);
}

async function resend(req, res) {
  const id = req.body?.challengeId;
  if (typeof id !== "string" || !uuid.test(id)) return invalidCode(res);
  const { rows } = await pool.query(
    "SELECT u.id, u.email FROM users u JOIN two_factor_codes c ON c.user_id = u.id WHERE c.id = $1 AND u.is_active",
    [id]
  );
  if (!rows.length) return invalidCode(res);
  return challenge(rows[0], res, id);
}

async function verify(req, res) {
  const { challengeId, otp } = req.body || {};
  if (typeof challengeId !== "string" || !uuid.test(challengeId) ||
      typeof otp !== "string" || !/^\d{6}$/.test(otp)) return invalidCode(res);

  const session = await transaction(async (db) => {
    const { rows } = await db.query(
      `SELECT u.id, u.name, u.email FROM users u JOIN two_factor_codes c ON c.user_id = u.id
       WHERE c.id = $1 AND u.is_active FOR UPDATE OF u`, [challengeId]
    );
    const user = rows[0];
    if (!user) return;
    const codes = await db.query(
      `UPDATE two_factor_codes SET attempts = attempts + 1
       WHERE id = $1 AND used_at IS NULL AND expires_at > clock_timestamp()
       AND attempts < 5 RETURNING otp_hash`, [challengeId]
    );
    if (!codes.rowCount || !(await bcrypt.compare(otp, codes.rows[0].otp_hash))) return;

    await db.query("UPDATE two_factor_codes SET used_at = NOW() WHERE id = $1", [challengeId]);
    const sessions = await db.query(
      "INSERT INTO sessions (user_id, expires_at) VALUES ($1, NOW() + INTERVAL '1 day') RETURNING id",
      [user.id]
    );
    return { id: sessions.rows[0].id, user };
  });
  if (!session) return invalidCode(res);
  res.cookie("session", session.id, { ...cookie, maxAge: 86400000 });
  res.json({ user: session.user });
}

async function me(req, res) {
  const { rows } = await pool.query(
    `SELECT DISTINCT p.name FROM user_roles ur
     JOIN role_permissions rp ON rp.role_id = ur.role_id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE ur.user_id = $1`, [req.user.id]
  );
  res.json({ user: { ...req.user, permissions: rows.map(row => row.name) } });
}

async function logout(req, res) {
  const id = req.cookies.session;
  if (typeof id === "string" && uuid.test(id)) {
    await pool.query("UPDATE sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL", [id]);
  }
  res.clearCookie("session", cookie).sendStatus(204);
}

module.exports = { register, createUser, login, resend, verify, me, logout };

