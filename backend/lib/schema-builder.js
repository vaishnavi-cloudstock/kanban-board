const IDENTIFIER_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_$]*$/;
const FOREIGN_KEY_ACTIONS = new Set([
  "NO ACTION",
  "RESTRICT",
  "CASCADE",
  "SET NULL",
  "SET DEFAULT",
]);
const CHECK_OPERATORS = new Set(["=", "<>", "!=", ">", ">=", "<", "<="]);
const ALLOWED_TYPE_PATTERN =
  /^(UUID|TEXT|BOOLEAN|INTEGER|BIGINT|SMALLINT|DATE|TIMESTAMPTZ|TIMESTAMP|JSONB|BYTEA|SERIAL|BIGSERIAL|VARCHAR|CHAR|NUMERIC|DECIMAL)(\s*\(\s*\d+(?:\s*,\s*\d+)?\s*\))?$/i;

function validateIdentifier(identifier, label) {
  if (typeof identifier !== "string" || !IDENTIFIER_PATTERN.test(identifier)) {
    throw new Error(`Invalid ${label}: ${identifier}`);
  }

  return `"${identifier}"`;
}

function validateType(type) {
  if (typeof type !== "string" || !ALLOWED_TYPE_PATTERN.test(type.trim())) {
    throw new Error(`Unsupported or invalid PostgreSQL data type: ${type}`);
  }

  return type.trim().toUpperCase();
}

function escapeLiteral(value) {
  if (typeof value === "string") {
    return `'${value.replace(/'/g, "''")}'`;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  if (typeof value === "boolean") {
    return value ? "TRUE" : "FALSE";
  }

  if (value === null) {
    return "NULL";
  }

  throw new Error(`Unsupported default or check value: ${String(value)}`);
}

function validateDefault(defaultValue) {
  if (typeof defaultValue !== "string") {
    return escapeLiteral(defaultValue);
  }

  if (/;|--|\/\*|\*\/|[\r\n]/.test(defaultValue)) {
    throw new Error(`Unsafe PostgreSQL default expression: ${defaultValue}`);
  }

  return defaultValue;
}

function validateSchema(tableName, schema) {
  validateIdentifier(tableName, "table name");

  if (!schema || typeof schema !== "object" || !schema.columns) {
    throw new Error(`Schema for ${tableName} must define columns`);
  }

  if (
    typeof schema.columns !== "object" ||
    Array.isArray(schema.columns) ||
    Object.keys(schema.columns).length === 0
  ) {
    throw new Error(`Schema for ${tableName} must define at least one column`);
  }

  for (const [columnName, column] of Object.entries(schema.columns)) {
    validateIdentifier(columnName, `column name in ${tableName}`);

    if (!column || typeof column !== "object") {
      throw new Error(`Invalid definition for ${tableName}.${columnName}`);
    }

    validateType(column.type);

    if (column.foreignKey) {
      validateIdentifier(column.foreignKey.table, "foreign key table");
      validateIdentifier(column.foreignKey.column, "foreign key column");

      for (const action of [column.foreignKey.onDelete, column.foreignKey.onUpdate]) {
        if (action && !FOREIGN_KEY_ACTIONS.has(action.toUpperCase())) {
          throw new Error(`Unsupported foreign key action: ${action}`);
        }
      }
    }
  }
}

function buildColumnDefinition(tableName, columnName, column) {
  const parts = [validateIdentifier(columnName, `column name in ${tableName}`)];

  parts.push(validateType(column.type));

  if (column.primaryKey) {
    parts.push("PRIMARY KEY");
  }

  if (column.unique) {
    parts.push("UNIQUE");
  }

  if (column.nullable === false || column.primaryKey) {
    parts.push("NOT NULL");
  }

  if (Object.prototype.hasOwnProperty.call(column, "default")) {
    parts.push(`DEFAULT ${validateDefault(column.default)}`);
  }

  if (column.foreignKey) {
    const foreignKey = column.foreignKey;
    const foreignTable = validateIdentifier(foreignKey.table, "foreign key table");
    const foreignColumn = validateIdentifier(foreignKey.column, "foreign key column");

    parts.push(`REFERENCES ${foreignTable} (${foreignColumn})`);

    if (foreignKey.onDelete) {
      parts.push(`ON DELETE ${foreignKey.onDelete.toUpperCase()}`);
    }

    if (foreignKey.onUpdate) {
      parts.push(`ON UPDATE ${foreignKey.onUpdate.toUpperCase()}`);
    }
  }

  return parts.join(" ");
}

function buildCheckConstraint(tableName, check) {
  if (!check || typeof check !== "object") {
    throw new Error(`Invalid check constraint for ${tableName}`);
  }

  const name = validateIdentifier(check.name, "check constraint name");
  const column = validateIdentifier(check.column, "check constraint column");

  if (!CHECK_OPERATORS.has(check.operator)) {
    throw new Error(`Unsupported check operator: ${check.operator}`);
  }

  return `CONSTRAINT ${name} CHECK (${column} ${check.operator} ${escapeLiteral(check.value)})`;
}

function columnList(schema, names) {
  if (!Array.isArray(names) || !names.length || new Set(names).size !== names.length) {
    throw new Error("Expected a nonempty list of distinct columns");
  }

  return names.map((name) => {
    const identifier = validateIdentifier(name, "column name");
    if (!Object.hasOwn(schema.columns, name)) {
      throw new Error(`Unknown column: ${name}`);
    }
    return identifier;
  }).join(", ");
}

function buildCreateTable(tableName, schema) {
  validateSchema(tableName, schema);

  const definitions = Object.entries(schema.columns).map(([columnName, column]) =>
    buildColumnDefinition(tableName, columnName, column)
  );

  if (schema.primaryKey) {
    definitions.push(`PRIMARY KEY (${columnList(schema, schema.primaryKey)})`);
  }

  for (const check of schema.checks || []) {
    definitions.push(buildCheckConstraint(tableName, check));
  }

  return `CREATE TABLE IF NOT EXISTS ${validateIdentifier(
    tableName,
    "table name"
  )} (\n  ${definitions.join(",\n  ")}\n);`;
}

async function createTables(client, schemas) {
  for (const [name, schema] of Object.entries(schemas)) {
    await client.query(buildCreateTable(name, schema));
    const table = validateIdentifier(name, "table name");
    for (const columns of schema.indexes || []) {
      const list = columnList(schema, columns);
      const index = validateIdentifier(`${name}_${columns.join("_")}_idx`, "index name");
      await client.query(`CREATE INDEX IF NOT EXISTS ${index} ON ${table} (${list})`);
    }
  }
}

module.exports = {
  createTables,
  buildCreateTable,
};
