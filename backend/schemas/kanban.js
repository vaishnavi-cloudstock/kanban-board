const { id, timestamp, reference } = require("./columns");

const position = { type: "INTEGER", nullable: false, default: 0 };
const positionCheck = {
  name: "position_nonnegative",
  column: "position",
  operator: ">=",
  value: 0,
};

module.exports = {
  boards: {
    columns: {
      id,
      name: { type: "TEXT", nullable: false },
      created_by: reference("users", "RESTRICT"),
      created_at: timestamp,
      updated_at: timestamp,
    },
    indexes: [["created_by"]],
  },
  board_columns: {
    columns: {
      id,
      board_id: reference("boards"),
      name: { type: "TEXT", nullable: false },
      position,
      created_at: timestamp,
    },
    checks: [positionCheck],
    indexes: [["board_id", "position"]],
  },
  cards: {
    columns: {
      id,
      column_id: reference("board_columns"),
      title: { type: "TEXT", nullable: false },
      description: { type: "TEXT" },
      position,
      created_at: timestamp,
      updated_at: timestamp,
    },
    checks: [positionCheck],
    indexes: [["column_id", "position"]],
  },
};