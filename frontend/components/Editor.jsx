import { useEffect, useRef, useState } from "react";
import { X, Trash2 } from "lucide-react";
export default function Editor({ label, item, columns, save, remove, close }) {
  const ref = useRef(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    ref.current.showModal();
  }, []);
  async function run(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
      close();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  const card = label === "card",
    field = card ? "title" : "name";
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          if (data.position !== undefined) {
            data.position = Number(data.position);
            if (
              card &&
              data.column_id !== item.column_id &&
              data.position === item.position
            )
              delete data.position;
          }
          run(() => save(data));
        }}
      >
        <div className="row">
          <h2>
            {item?.id ? "Edit" : "New"} {label}
          </h2>
          <button
            disabled={busy}
            type="button"
            aria-label="Close"
            onClick={close}
          >
            <X />
          </button>
        </div>
        <label>
          {card ? "Title" : "Name"}
          <input required autoFocus name={field} defaultValue={item?.[field]} />
        </label>
        {label === "user" && !item && (
          <>
            <label>
              Email address
              <input
                type="email"
                name="email"
                autoComplete="off"
                required
                maxLength={255}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="At least 8 characters"
              />
            </label>
            <p>
              Share the password securely. The user will receive an email code
              when they sign in.
            </p>
          </>
        )}
        {["role", "permission", "card"].includes(label) && (
          <label>
            Description
            <textarea
              name="description"
              defaultValue={item?.description || ""}
            />
          </label>
        )}
        {card && (
          <label>
            Column
            <select name="column_id" defaultValue={item?.column_id}>
              {columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {item?.id && ["card", "column"].includes(label) && (
          <label>
            Position (starts at 0)
            <input
              type="number"
              name="position"
              min="0"
              required
              defaultValue={item.position}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="row actions">
          {item?.id && remove && (
            <button
              disabled={busy}
              type="button"
              className="danger"
              onClick={() => {
                if (confirm("Delete this " + label + " and its contents?"))
                  run(remove);
              }}
            >
              <Trash2 /> Delete
            </button>
          )}
          <button disabled={busy} className="primary">
            Save {label}
          </button>
        </div>
      </form>
    </dialog>
  );
}
