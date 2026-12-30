module.exports = {
  id: "007_card_permissions",
  dependsOn: ["006_user_permissions"],
  async up(db) {
    await db.query(`
      INSERT INTO permissions (name, description) VALUES
        ('card.create', 'Add cards to a board'),
        ('card.update', 'Edit card titles and descriptions'),
        ('card.delete', 'Delete cards, including cards inside deleted columns or boards')
      ON CONFLICT (name) DO NOTHING
    `);
    await db.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
      WHERE r.name = 'Admin' AND p.name IN ('card.create', 'card.update', 'card.delete')
      ON CONFLICT DO NOTHING
    `);
  },
};
