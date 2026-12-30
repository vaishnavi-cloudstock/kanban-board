import { useEffect, useRef, useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import * as api from "../services/rbac";
import { useCan } from "./Permissions";
import Editor from "./Editor";

function Assignments({ mapping, items, title, onMissing }) {
  const [selected, setSelected] = useState([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true);
  useEffect(() => {
    mapping
      .list()
      .then((rows) => setSelected(rows.map((r) => r.id)))
      .catch(handleError)
      .finally(() => setBusy(false));
  }, []);
  function handleError(e) {
    if (e.status === 404) onMissing(e.message);
    else setError(e.message);
  }
  async function toggle(id, enabled) {
    setBusy(true);
    setError("");
    try {
      await mapping.set(id, enabled);
      window.dispatchEvent(new Event("permissions-changed"));
      setSelected(
        enabled ? [...selected, id] : selected.filter((v) => v !== id),
      );
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article>
      <h2>{title}</h2>
      {error && <p role="alert">{error}</p>}
      {items.map((item) => (
        <label className="check" key={item.id}>
          <input
            type="checkbox"
            checked={selected.includes(item.id)}
            disabled={busy}
            onChange={(e) => toggle(item.id, e.target.checked)}
          />
          {item.name}
        </label>
      ))}
    </article>
  );
}
export default function Admin({ userId }) {
  const can = useCan();
  const manage = can("rbac.manage");
  const listUsers = manage || can("user.update") || can("user.delete");
  async function removeUser(item) {
    if (
      !confirm(
        "Permanently delete " +
          item.email +
          "? This removes their sessions and roles.",
      )
    )
      return;
    try {
      await api.deleteUser(item.id);
      setId("");
      await load();
    } catch (e) {
      setError(e.message);
    }
  }
  const [data, setData] = useState(null),
    [tab, setTab] = useState("users"),
    [id, setId] = useState(""),
    [editor, setEditor] = useState(null),
    [error, setError] = useState("");
  const revision = useRef(0);
  async function load(message = "") {
    const current = ++revision.current;
    try {
      const [users, roles, permissions] = await Promise.all([
        listUsers ? api.users() : [],
        manage ? api.roles.list() : [],
        manage ? api.permissions.list() : [],
      ]);
      if (current !== revision.current) return;
      setData({ users, roles, permissions });
      setError(message);
    } catch (e) {
      if (current !== revision.current) return;
      setData(null);
      setError(e.message);
    }
  }
  useEffect(() => {
    load();
    const refresh = () => load();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  const active = id
    ? data?.[tab].find((item) => item.id === id)
    : data?.[tab][0];
  const label = { users: "user", roles: "role", permissions: "permission" }[
    tab
  ];
  function open(item) {
    if (tab === "users") {
      setEditor({
        label,
        item,
        save: async (fields) => {
          if (item) {
            await api.updateUser(item.id, fields);
            await load();
            setId(item.id);
            return;
          }
          const user = await api.createUser(fields);
          revision.current++;
          setData((prev) => ({ ...prev, users: [user, ...prev.users] }));
          setId(user.id);
          setError("");
        },
      });
      return;
    }
    if (tab !== "roles") return;
    const service = api.roles;
    setEditor({
      label,
      item,
      save: async (fields) => {
        const result = await service.save(item?.id, fields);
        setId(result.id);
        await load();
      },
      remove: async () => {
        await service.remove(item.id);
        setId("");
        await load();
      },
    });
  }
  return (
    <section className="workspace">
      <h1>{manage ? "Access management" : "Users"}</h1>
      {manage && (
        <nav>
          {["users", "roles", "permissions"].map((name) => (
            <button
              key={name}
              className={name === tab ? "selected" : ""}
              onClick={() => {
                setTab(name);
                load();
                setId("");
              }}
            >
              {name}
            </button>
          ))}
        </nav>
      )}
      {error && <p role="alert">{error}</p>}
      {data && (
        <div className="admin">
          <article>
            {(tab === "roles" || (tab === "users" && can("user.create"))) && (
              <button className="primary" onClick={() => open()}>
                <Plus />
                New {label}
              </button>
            )}
            {data[tab].map((item) => (
              <div className="row" key={item.id}>
                <button
                  className={active?.id === item.id ? "selected" : ""}
                  onClick={() => setId(item.id)}
                >
                  {item.name} {item.email && " · " + item.email}
                </button>
                {tab === "users" &&
                  can("user.delete") &&
                  item.id !== userId && (
                    <button
                      className="danger"
                      title="Delete user"
                      onClick={() => removeUser(item)}
                    >
                      <Trash2 />
                    </button>
                  )}
                {(tab === "roles" ||
                  (tab === "users" && can("user.update"))) && (
                  <button title="Edit" onClick={() => open(item)}>
                    <Pencil />
                  </button>
                )}
              </div>
            ))}
          </article>
          {manage &&
            active &&
            (tab === "permissions" ? (
              <article>
                <h2>{active.name}</h2>
                <p>{active.description || "No description"}</p>
              </article>
            ) : (
              <Assignments
                key={tab + active.id}
                onMissing={load}
                title={
                  (tab === "users" ? "Roles for " : "Permissions for ") +
                  active.name
                }
                mapping={
                  tab === "users"
                    ? api.userRoles(active.id)
                    : api.rolePermissions(active.id)
                }
                items={tab === "users" ? data.roles : data.permissions}
              />
            ))}
        </div>
      )}
      {editor && <Editor {...editor} close={() => setEditor(null)} />}
    </section>
  );
}
