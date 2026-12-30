const { createTables } = require("../lib/schema-builder");
const schemas = require("../schemas/kanban");

module.exports = {
  id: "005_create_kanban",
  dependsOn: ["001_create_users"],
  up(client) {
    return createTables(client, schemas);
  },
};