const router = require("express").Router();
const { authenticate, authorize } = require("../middleware/auth");
const kanban = require("../controllers/kanban");

router.use(authenticate);
const read = authorize("board.read");
const update = authorize("board.update");
function itemPermission(action) {
  const card = authorize("card." + action);
  return (req, res, next) =>
    req.params.collection === "cards"
      ? card(req, res, next)
      : update(req, res, next);
}
const editItem = itemPermission("update");

// A mixed patch must pass the content permission even when it includes position.
function authorizeItemPatch(req, res, next) {
  const fields = Object.keys(req.body || {});
  const moveOnly =
    fields.length > 0 &&
    fields.every(
      (field) =>
        field === "position" ||
        (req.params.collection === "cards" && field === "column_id"),
    );
  return (moveOnly ? read : editItem)(req, res, next);
}

router
  .route("/")
  .get(read, kanban.listBoards)
  .post(authorize("board.create"), kanban.createBoard);

router
  .route("/:boardId")
  .get(read, kanban.getBoard)
  .patch(update, kanban.renameBoard)
  .delete(authorize("board.delete"), kanban.deleteBoard);

router.param("collection", (req, res, next, value) => {
  if (!["columns", "cards"].includes(value)) return res.sendStatus(404);
  next();
});

router
  .route("/:boardId/:collection")
  .get(read, kanban.items)
  .post(itemPermission("create"), kanban.items);

router
  .route("/:boardId/:collection/:itemId")
  .get(read, kanban.items)
  .patch(authorizeItemPatch, kanban.items)
  .delete(itemPermission("delete"), kanban.items);

router.use((error, req, res, next) => {
  if (error.code === "22P02")
    return res.status(400).json({ message: "Invalid UUID" });
  if ([400, 403, 404].includes(error.status))
    return res.status(error.status).json({ message: error.message });
  console.error("Kanban error", error.code || error.name);
  res.status(500).json({ message: "Kanban unavailable" });
});

module.exports = router;
