const { pool } = require("../config/db");

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function label(value) {
  if (typeof value !== "string" || !value.trim()) fail(400, "A nonempty name or title is required");
  return value.trim();
}

function boardScope(userParam) {
  return `(b.created_by = ${userParam} OR EXISTS (
    SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
    WHERE ur.user_id = b.created_by AND r.name = 'Admin'
  ))`;
}

async function listBoards(req, res) {
  const result = await pool.query(
    `SELECT b.* FROM boards b WHERE ${boardScope("$1")} ORDER BY updated_at DESC, id`,
    [req.user.id]
  );
  res.json(result.rows);
}

async function createBoard(req, res) {
  const result = await pool.query(
    "INSERT INTO boards (name, created_by) VALUES ($1, $2) RETURNING *",
    [label(req.body?.name), req.user.id]
  );
  res.status(201).json(result.rows[0]);
}

// Lock the owning board before reading positions or changing any child rows.
function onBoard(action) {
  return async (req, res) => {
    const db = await pool.connect();
    const write = !["GET", "HEAD"].includes(req.method);
    let data;
    try {
      await db.query("BEGIN");
      const result = await db.query(
        `SELECT b.* FROM boards b WHERE b.id = $1 AND ${boardScope("$2")}
         ${write ? "FOR UPDATE" : "FOR SHARE"}`,
        [req.params.boardId, req.user.id]
      );
      const board = result.rows[0];
      if (!board) fail(404, "Board not found");
      data = await action(db, board, req);
      if (write && req.params.collection) {
        await db.query("UPDATE boards SET updated_at = clock_timestamp() WHERE id = $1", [board.id]);
      }
      await db.query("COMMIT");
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
    if (req.method === "DELETE") return res.sendStatus(204);
    res.status(req.method === "POST" ? 201 : 200).json(data);
  };
}

async function getBoard(db, board) {
  const columns = await db.query(
    `SELECT c.*, COALESCE(
       (SELECT json_agg(k ORDER BY k.position, k.id) FROM cards k WHERE k.column_id = c.id),
       '[]'::json) AS cards
     FROM board_columns c WHERE c.board_id = $1 ORDER BY c.position, c.id`, [board.id]
  );
  return { ...board, columns: columns.rows };
}

async function renameBoard(db, board, req) {
  const result = await db.query(
    "UPDATE boards SET name = $1, updated_at = clock_timestamp() WHERE id = $2 RETURNING *",
    [label(req.body?.name), board.id]
  );
  return result.rows[0];
}

// Check cascades under the board lock so a concurrent card insert cannot bypass authorization.
async function checkCascade(db, boardId, columnId, userId) {
  const blocked = await db.query(
    `SELECT 1 FROM cards c JOIN board_columns col ON col.id = c.column_id
     WHERE col.board_id = $1 AND ($2::uuid IS NULL OR col.id = $2)
       AND NOT EXISTS (
         SELECT 1 FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id
         JOIN permissions p ON p.id = rp.permission_id
         WHERE ur.user_id = $3 AND p.name = 'card.delete'
       ) LIMIT 1`, [boardId, columnId, userId]
  );
  if (blocked.rowCount) fail(403, "Deleting this item would also delete cards. Card delete permission required.");
}

async function deleteBoard(db, board, req) {
  await checkCascade(db, board.id, null, req.user.id);
  await db.query("DELETE FROM boards WHERE id = $1", [board.id]);
}

const columns = { table: "board_columns", parent: "board_id", field: "name" };
const cards = { table: "cards", parent: "column_id", field: "title" };

async function findItems(db, board, type, id) {
  const scope = type === cards
    ? "column_id IN (SELECT id FROM board_columns WHERE board_id = $1)"
    : "board_id = $1";
  const result = await db.query(
    `SELECT * FROM ${type.table} WHERE ${scope}
     ${id ? "AND id = $2" : ""} ORDER BY ${type.parent}, position, id`,
    id ? [board.id, id] : [board.id]
  );
  if (id && !result.rowCount) fail(404, "Item not found");
  return id ? result.rows[0] : result.rows;
}

// Close the old gap first. The destination index refers to the final list.
async function shift(db, type, parentId, position, delta, excluded) {
  await db.query(
    `UPDATE ${type.table} SET position = position + $1
     ${type === cards ? ", updated_at = clock_timestamp()" : ""}
     WHERE ${type.parent} = $2 AND position >= $3 AND id IS DISTINCT FROM $4`,
    [delta, parentId, position, excluded]
  );
}

async function items(db, board, req) {
  const { collection, itemId } = req.params;
  const type = collection === "cards" ? cards : columns;
  const { table, parent, field } = type;
  if (["GET", "HEAD"].includes(req.method)) return findItems(db, board, type, itemId);

  const old = itemId ? await findItems(db, board, type, itemId) : null;
  if (req.method === "DELETE") {
    if (type === columns) await checkCascade(db, board.id, itemId, req.user.id);
    await db.query(`DELETE FROM ${table} WHERE id = $1`, [itemId]);
    await shift(db, type, old[parent], old.position + 1, -1, itemId);
    return;
  }

  const body = req.body || {};
  const allowed = type === cards ? ["title", "description", "column_id", "position"] : ["name", "position"];
  if (!Object.keys(body).length || Object.keys(body).some(key => !allowed.includes(key))) {
    fail(400, "Invalid fields");
  }
  const text = label(body[field] === undefined ? old?.[field] : body[field]);
  const description = body.description === undefined ? old?.description ?? null : body.description;
  if (description !== null && typeof description !== "string") fail(400, "Invalid description");

  let target = board.id;
  if (type === cards) {
    const columnId = body.column_id === undefined ? old?.column_id : body.column_id;
    if (typeof columnId !== "string" || !columnId) fail(400, "column_id required");
    target = (await findItems(db, board, columns, columnId)).id;
  }

  let position = old?.position;
  if (!old || target !== old[parent] || body.position !== undefined) {
    const count = await db.query(
      `SELECT count(*)::int AS size FROM ${table} WHERE ${parent} = $1 AND id IS DISTINCT FROM $2`,
      [target, itemId]
    );
    const size = count.rows[0].size;
    position = body.position === undefined ? size : body.position;
    if (!Number.isInteger(position) || position < 0 || position > size) fail(400, "Position out of range");
    if (old) await shift(db, type, old[parent], old.position + 1, -1, itemId);
    await shift(db, type, target, position, 1, itemId);
  }

  const values = [target, text, position];
  if (type === cards) values.push(description);
  let sql;
  if (old) {
    values.push(itemId);
    sql = `UPDATE ${table} SET ${parent} = $1, ${field} = $2, position = $3
           ${type === cards ? ", description = $4, updated_at = clock_timestamp()" : ""}
           WHERE id = $${values.length} RETURNING *`;
  } else {
    sql = type === cards
      ? "INSERT INTO cards (column_id, title, position, description) VALUES ($1, $2, $3, $4) RETURNING *"
      : "INSERT INTO board_columns (board_id, name, position) VALUES ($1, $2, $3) RETURNING *";
  }
  return (await db.query(sql, values)).rows[0];
}

module.exports = {
  listBoards, createBoard,
  getBoard: onBoard(getBoard),
  renameBoard: onBoard(renameBoard),
  deleteBoard: onBoard(deleteBoard),
  items: onBoard(items),
};

