module.exports = {
  id: "006_user_permissions",
  dependsOn: ["004_create_rbac"],
  async up(db) {
    await db.query(`
      INSERT INTO permissions (name, description) VALUES
        ('user.create', 'Add new users'),
        ('user.update', 'Edit user names'),
        ('user.delete', 'Delete users without boards or RBAC management access')
      ON CONFLICT (name) DO NOTHING
    `);
    await db.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
      WHERE r.name = 'Admin' AND p.name IN ('user.create', 'user.update', 'user.delete')
      ON CONFLICT DO NOTHING
    `);
  },
};
