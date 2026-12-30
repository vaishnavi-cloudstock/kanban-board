const { buildCreateTable } = require("../lib/schema-builder");
const usersSchema = require("../schemas/users");

module.exports = {
  id: "001_create_users",
  dependsOn: [],
  async up(client) {
    await client.query(buildCreateTable("users", usersSchema));
  },
};
