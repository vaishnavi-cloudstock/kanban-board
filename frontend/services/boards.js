import { request } from "./http";
export const listBoards = () => request("/boards");
export const getBoard = (id) => request("/boards/" + id);
function resource(path) {
  return {
    create: (data) => request(path, "POST", data),
    update: (id, data) => request(path + "/" + id, "PATCH", data),
    remove: (id) => request(path + "/" + id, "DELETE"),
  };
}
export const boards = resource("/boards");
export const columns = (id) => resource("/boards/" + id + "/columns");
export const cards = (id) => resource("/boards/" + id + "/cards");
