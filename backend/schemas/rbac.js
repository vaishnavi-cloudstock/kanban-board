const { id, timestamp, reference } = require("./columns");

const namedColumns = {
  id,
  name: { type: "TEXT", nullable: false, unique: true },
  description: { type: "TEXT" },
  created_at: timestamp,
};

module.exports = {
  roles: { columns: { ...namedColumns } },
  permissions: { columns: { ...namedColumns } },
  user_roles: {
    columns: {
      user_id: reference("users"),
      role_id: reference("roles"),
    },
    primaryKey: ["user_id", "role_id"],
    indexes: [["role_id"]],
  },
  role_permissions: {
    columns: {
      role_id: reference("roles"),
      permission_id: reference("permissions"),
    },
    primaryKey: ["role_id", "permission_id"],
    indexes: [["permission_id"]],
  },
};