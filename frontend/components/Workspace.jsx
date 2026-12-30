import { useState } from "react";
import { Columns3, Shield, LogOut } from "lucide-react";
import { logout } from "../services/auth";
import Brand from "./Brand";
import Kanban from "./Kanban";
import { useCan } from "./Permissions";
import Admin from "./Admin";
export default function Workspace({ user }) {
  const can = useCan();
  const boards = can("board.read") || can("board.create");
  const manage = can("rbac.manage");
  const access = [
    "rbac.manage",
    "user.create",
    "user.update",
    "user.delete",
  ].some(can);
  const [admin, setAdmin] = useState(!can("board.read") && access);
  return (
    <main>
      <header>
        <Brand />
        <nav>
          {boards && (
            <button
              className={!admin ? "selected" : ""}
              onClick={() => setAdmin(false)}
            >
              <Columns3 />
              Boards
            </button>
          )}
          {access && (
            <button
              className={admin ? "selected" : ""}
              onClick={() => setAdmin(true)}
            >
              <Shield />
              {manage ? "Admin" : "Users"}
            </button>
          )}
        </nav>
        <div className="account" title={user.email}>
          {user.name}
        </div>
        <button
          title="Sign out"
          aria-label="Sign out"
          onClick={async () => {
            try {
              await logout();
              location.reload();
            } catch (e) {
              alert(e.message);
            }
          }}
        >
          <LogOut />
        </button>
      </header>
      {admin && access ? (
        <Admin userId={user.id} />
      ) : boards ? (
        <Kanban />
      ) : (
        <section className="empty">
          No workspace access yet. Ask your administrator to assign a role.
        </section>
      )}
    </main>
  );
}
