const { id, timestamp, reference } = require("./columns");

module.exports = {
  sessions: {
    columns: {
      id,
      user_id: reference("users"),
      expires_at: { type: "TIMESTAMPTZ", nullable: false },
      revoked_at: { type: "TIMESTAMPTZ" },
      created_at: timestamp,
    },
    indexes: [["user_id"], ["expires_at"]],
  },
};