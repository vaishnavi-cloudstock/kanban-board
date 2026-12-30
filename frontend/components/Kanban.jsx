import { useState, useEffect, useRef } from "react";
import { Plus, Pencil, GripVertical, Columns3, Trash2 } from "lucide-react";
import {
  boards,
  columns,
  cards,
  listBoards,
  getBoard,
} from "../services/boards";
import { Allow, useCan } from "./Permissions";
import Editor from "./Editor";

export default function Kanban() {
  const can = useCan();
  const [list, setList] = useState([]),
    [board, setBoard] = useState(null),
    [editor, setEditor] = useState(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const drag = useRef(null),
    version = useRef(0);
  const read = can("board.read"),
    edit = read && can("board.update");
  const deleteCards = can("card.delete");
  const canRemoveBoard =
    can("board.delete") &&
    (deleteCards || !board?.columns.some((col) => col.cards.length));

  async function deleteCard(card) {
    if (!deleteCards || !confirm("Delete card " + card.title + "?")) return;
    try {
      await cards(board.id).remove(card.id);
      await load(board.id);
    } catch (e) {
      setError(e.message);
    }
  }
  async function deleteBoard() {
    if (
      !canRemoveBoard ||
      !confirm("Delete " + board.name + " and all its columns and cards?")
    )
      return;
    try {
      await boards.remove(board.id);
      await load();
    } catch (e) {
      setError(e.message);
    }
  }
  async function load(id) {
    const ticket = ++version.current;
    setLoading(true);
    setError("");
    try {
      const rows = read ? await listBoards() : [];
      const selected = rows.find((b) => b.id === id) || rows[0];
      const detail = selected ? await getBoard(selected.id) : null;
      if (ticket === version.current) {
        setList(rows);
        setBoard(detail);
      }
    } catch (e) {
      if (ticket === version.current) setError(e.message);
    } finally {
      if (ticket === version.current) setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  function open(label, item) {
    const api = {
      board: boards,
      column: columns(board?.id),
      card: cards(board?.id),
    }[label];
    setEditor({
      label,
      item,
      columns: board?.columns,
      save: async (data) => {
        const result = item?.id
          ? await api.update(item.id, data)
          : await api.create(data);
        await load(label === "board" ? result.id : board.id);
      },
      remove:
        label !== "column" || (!deleteCards && item?.cards?.length)
          ? null
          : async () => {
              await api.remove(item.id);
              await load(board.id);
            },
    });
  }
  function start(e, type, item) {
    e.stopPropagation();
    drag.current = { type, item };
    e.dataTransfer.setData("text/plain", item.id);
    e.dataTransfer.effectAllowed = "move";
  }
  async function drop(e, column, card) {
    e.preventDefault();
    e.stopPropagation();
    const source = drag.current;
    drag.current = null;
    if (!read || !source || loading) return;
    try {
      if (source.type === "column") {
        await columns(board.id).update(source.item.id, {
          position: column.position,
        });
      } else {
        const same = source.item.column_id === column.id;
        const position = card?.position ?? column.cards.length - (same ? 1 : 0);
        await cards(board.id).update(source.item.id, {
          column_id: column.id,
          position,
        });
      }
      await load(board.id);
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <section className="workspace" onDragEnd={() => (drag.current = null)}>
      <div className="row toolbar">
        <div className="tools">
          {board ? (
            <>
              <select
                className="title"
                aria-label="Board"
                value={board.id}
                onChange={(e) => load(e.target.value)}
              >
                {list.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              {edit && (
                <button title="Edit board" onClick={() => open("board", board)}>
                  <Pencil />
                </button>
              )}
              {canRemoveBoard && (
                <button
                  title="Delete board"
                  className="danger"
                  onClick={deleteBoard}
                >
                  <Trash2 />
                </button>
              )}
            </>
          ) : (
            <h1>Boards</h1>
          )}
        </div>
        <Allow permission="board.create">
          <button className="primary" onClick={() => open("board")}>
            <Plus />
            New board
          </button>
        </Allow>
      </div>
      {error && <p role="alert">{error}</p>}
      {!read ? (
        <div className="empty">
          Ask your administrator for board access, then refresh.
        </div>
      ) : loading ? (
        <div className="empty">Loading boards…</div>
      ) : !board ? (
        <div className="empty">
          <Columns3 size={40} />
          <h2>No boards yet</h2>
          {can("board.create")
            ? "Create a board to start organizing your work."
            : "No boards have been shared by an administrator yet."}
        </div>
      ) : (
        <div className="laneboard">
          {board.columns.map((col) => (
            <section
              className="lane"
              key={col.id}
              draggable={read}
              onDragStart={read ? (e) => start(e, "column", col) : undefined}
              onDragOver={read ? (e) => e.preventDefault() : undefined}
              onDrop={read ? (e) => drop(e, col) : undefined}
            >
              <div className="row">
                <b>
                  {read && <GripVertical />}
                  {col.name} <small>{col.cards.length}</small>
                </b>
                {edit && (
                  <button
                    title="Edit column"
                    onClick={() => open("column", col)}
                  >
                    <Pencil />
                  </button>
                )}
              </div>
              {col.cards.map((card) => (
                <div
                  className="task"
                  key={card.id}
                  draggable={read}
                  onDragStart={read ? (e) => start(e, "card", card) : undefined}
                  onDrop={read ? (e) => drop(e, col, card) : undefined}
                >
                  <div className="row">
                    <strong>{card.title}</strong>
                    <div className="card-actions">
                      <Allow permission="card.update">
                        <button
                          title="Edit card"
                          onClick={() => open("card", card)}
                        >
                          <Pencil />
                        </button>
                      </Allow>
                      <Allow permission="card.delete">
                        <button
                          title="Delete card"
                          className="danger"
                          onClick={() => deleteCard(card)}
                        >
                          <Trash2 />
                        </button>
                      </Allow>
                    </div>
                  </div>
                  {card.description && <span>{card.description}</span>}
                </div>
              ))}
              {can("card.create") && (
                <button
                  className="add"
                  onClick={() => open("card", { column_id: col.id })}
                >
                  <Plus />
                  Add card
                </button>
              )}
            </section>
          ))}
          {edit && (
            <button className="add outline" onClick={() => open("column")}>
              <Plus />
              Add column
            </button>
          )}
        </div>
      )}
      {editor && <Editor {...editor} close={() => setEditor(null)} />}
    </section>
  );
}
