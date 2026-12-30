const router = require("express").Router();
const { home } = require("../controllers/home");

router.get("/", home);
router.use(require("cookie-parser")());
router.use("/auth", require("./auth"));

router.use("/rbac", require("./rbac"));

router.use("/boards", require("./kanban"));

module.exports = router;
