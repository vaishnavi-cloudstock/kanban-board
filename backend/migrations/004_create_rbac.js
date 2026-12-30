const { createTables } = require("../lib/schema-builder");
const schemas = require("../schemas/rbac");

module.exports = {
  id: "004_create_rbac",
  dependsOn: ["001_create_users"],
  up(client) {
    return createTables(client, schemas);
  },
};