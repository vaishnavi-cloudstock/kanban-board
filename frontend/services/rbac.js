import { request } from "./http";
export const users = () => request("/rbac/users");
export const createUser = (data) => request("/rbac/users", "POST", data);
function resource(name) {
  const path = "/rbac/" + name;
  return {
    list: () => request(path),
    save: (id, data) =>
      request(id ? path + "/" + id : path, id ? "PUT" : "POST", data),
    remove: (id) => request(path + "/" + id, "DELETE"),
  };
}
export const roles = resource("roles");
export const permissions = { list: () => request("/rbac/permissions") };
function mapping(path) {
  return {
    list: () => request(path),
    set: (id, enabled) => request(path + "/" + id, enabled ? "PUT" : "DELETE"),
  };
}
export const userRoles = (id) => mapping("/rbac/users/" + id + "/roles");
export const rolePermissions = (id) =>
  mapping("/rbac/roles/" + id + "/permissions");
export const updateUser = (id, data) =>
  request("/rbac/users/" + id, "PATCH", data);
export const deleteUser = (id) => request("/rbac/users/" + id, "DELETE");
