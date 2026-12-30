const router = require("express").Router();
const { authenticate, authorize } = require("../middleware/auth");
const resources = require("../controllers/rbac");

router.use(authenticate);
function validateId(req, res, next, id) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
    return res.status(400).json({ message: "Invalid UUID" });
  }
  next();
}
router.param("id", validateId);
router.param("targetId", validateId);

const { listUsers, userRoles, rolePermissions } = require("../controllers/assignments");
const { updateUser, deleteUser } = require("../controllers/users");
router.get("/users", authorize("rbac.manage", "user.update", "user.delete"), listUsers);
router.post("/users", authorize("user.create"), require("../controllers/auth").createUser);
router.patch("/users/:id", authorize("user.update"), updateUser);
router.delete("/users/:id", authorize("user.delete"), deleteUser);

router.use(authorize("rbac.manage"));
for (const [path, handlers] of [
  ["/users/:id/roles", userRoles],
  ["/roles/:id/permissions", rolePermissions],
]) {
  router.get(path, handlers.list);
  router.route(`${path}/:targetId`).put(handlers.grant).delete(handlers.revoke);
}

const { roles, permissions } = resources;
router.route("/roles").get(roles.list).post(roles.save);
router.route("/roles/:id").get(roles.get).put(roles.save).delete(roles.remove);

// Permission definitions belong to migrations. Role assignments remain editable.
function readOnly(req, res) {
  res.set("Allow", "GET, HEAD, OPTIONS");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  res.status(405).json({ message: "Permissions are managed through migrations." });
}

router.route("/permissions").get(permissions.list).all(readOnly);
router.route("/permissions/:id").get(permissions.get).all(readOnly);

router.use((error, req, res, next) => {
  if (error.code === "23503") return res.sendStatus(404);
  if (error.code === "23505") return res.status(409).json({ message: "Name already exists" });
  console.error("RBAC error", error.code || error.name);
  res.status(500).json({ message: "RBAC unavailable" });
});

module.exports = router;
