module.exports = {
  id: "008_core_permissions",
  dependsOn: ["007_card_permissions"],
  async up(db) {
    await db.query(`
      INSERT INTO permissions (name, description) VALUES
        ('rbac.manage', 'Manage roles and permission assignments'),
        ('board.create', 'Create boards'),
        ('board.read', 'View boards and move cards and columns'),
        ('board.update', 'Rename boards and manage columns'),
        ('board.delete', 'Delete boards')
      ON CONFLICT (name) DO NOTHING
    `);
  },
};
