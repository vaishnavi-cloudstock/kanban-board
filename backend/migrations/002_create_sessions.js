const { createTables } = require("../lib/schema-builder");
const schemas = require("../schemas/authentication");

module.exports = {
  id: "002_create_sessions",
  dependsOn: ["001_create_users"],
  up(client) {
    return createTables(client, schemas);
  },
};