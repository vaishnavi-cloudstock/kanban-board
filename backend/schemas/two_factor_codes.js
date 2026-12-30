const { id, timestamp, reference } = require("./columns");

module.exports = {
  two_factor_codes: {
    columns: {
      id,
      user_id: reference("users"),
      otp_hash: { type: "TEXT", nullable: false },
      expires_at: { type: "TIMESTAMPTZ", nullable: false },
      attempts: { type: "INTEGER", nullable: false, default: 0 },
      used_at: { type: "TIMESTAMPTZ" },
      created_at: timestamp,
    },
    checks: [
      { name: "attempts_nonnegative", column: "attempts", operator: ">=", value: 0 },
    ],
    indexes: [["user_id", "created_at"], ["expires_at"]],
  },
};