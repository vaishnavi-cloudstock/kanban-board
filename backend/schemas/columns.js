const id = { type: "UUID", primaryKey: true, default: "gen_random_uuid()" };
const timestamp = { type: "TIMESTAMPTZ", nullable: false, default: "NOW()" };

function reference(table, onDelete = "CASCADE") {
  return {
    type: "UUID",
    nullable: false,
    foreignKey: { table, column: "id", onDelete },
  };
}

module.exports = { id, timestamp, reference };