"use client";
import { useEffect, useState } from "react";
import * as auth from "../services/auth";
import AuthForm from "../components/AuthForm";
import { PermissionProvider } from "../components/Permissions";
import Workspace from "../components/Workspace";
export default function Home() {
  const [user, setUser] = useState(),
    [error, setError] = useState("");
  useEffect(() => {
    let latest = 0;
    let signedIn = false;
    async function refresh() {
      const ticket = ++latest;
      try {
        const { user } = await auth.currentUser();
        if (ticket !== latest) return;
        signedIn = true;
        setUser(user);
      } catch (e) {
        if (ticket !== latest) return;
        signedIn = false;
        setUser(e.status === 401 ? null : undefined);
        setError(e.status === 401 ? "" : e.message);
      }
    }
    function recheck() {
      if (signedIn && !document.hidden) refresh();
    }
    refresh();
    const timer = window.setInterval(recheck, 60000);
    window.addEventListener("focus", recheck);
    window.addEventListener("permissions-changed", recheck);
    return () => {
      clearInterval(timer);
      latest++;
      window.removeEventListener("focus", recheck);
      window.removeEventListener("permissions-changed", recheck);
    };
  }, []);
  if (user === undefined)
    return (
      <main className="empty">
        {error || "Opening workspace…"}
        {error && <button onClick={() => location.reload()}>Retry</button>}
      </main>
    );
  if (!user) return <AuthForm />;
  const permissions = Array.isArray(user.permissions) ? user.permissions : [];
  // Reset open editors and selected tabs when the account or its grants change.
  return (
    <PermissionProvider permissions={permissions}>
      <Workspace
        key={JSON.stringify([user.id, permissions.toSorted()])}
        user={user}
      />
    </PermissionProvider>
  );
}
