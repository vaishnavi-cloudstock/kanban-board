const usersSchema = {
  columns: {
    id: {
      type: "UUID",
      primaryKey: true,
      nullable: false,
      default: "gen_random_uuid()",
    },
    name: {
      type: "VARCHAR(100)",
      nullable: false,
    },
    email: {
      type: "VARCHAR(255)",
      nullable: false,
      unique: true,
    },
    password_hash: {
      type: "TEXT",
      nullable: false,
    },
    is_active: {
      type: "BOOLEAN",
      nullable: false,
      default: true,
    },
    created_at: {
      type: "TIMESTAMPTZ",
      nullable: false,
      default: "NOW()",
    },
    updated_at: {
      type: "TIMESTAMPTZ",
      nullable: false,
      default: "NOW()",
    },
  },
};

module.exports = usersSchema;
