import { createContext, useContext } from "react";

const Permissions = createContext([]);

export function PermissionProvider({ permissions, children }) {
  return (
    <Permissions.Provider value={permissions}>{children}</Permissions.Provider>
  );
}

export function useCan() {
  const permissions = useContext(Permissions);
  return (name) => permissions.includes(name);
}

export function Allow({ permission, children }) {
  const can = useCan();
  return can(permission) ? children : null;
}
