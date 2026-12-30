const { createTables } = require("../lib/schema-builder");
const schemas = require("../schemas/two_factor_codes");

module.exports = {
  id: "003_create_two_factor_codes",
  dependsOn: ["001_create_users"],
  up(client) {
    return createTables(client, schemas);
  },
};