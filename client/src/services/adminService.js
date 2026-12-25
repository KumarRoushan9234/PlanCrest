import axios from "axios";
import { API_BASE_URL } from "../config/api";

const url = (path) => `${API_BASE_URL}/admin${path}`;

/** Every call resolves to the response body and throws `{ error }`. */
const send = async (method, path, data) => {
  try {
    return (await axios({ method, url: url(path), data, withCredentials: true })).data;
  } catch (error) {
    throw { error: error.response?.data?.error || "Couldn't reach the server" };
  }
};

export const adminService = {
  people: () => send("get", "/people"),
  addPerson: (form) => send("post", "/people", form),
  updatePerson: (id, changes) => send("patch", `/people/${id}`, changes),
  newLink: (id) => send("post", `/people/${id}/link`),
  signOut: (id) => send("post", `/people/${id}/sign-out`),
  settings: () => send("get", "/settings"),
  updateSettings: (changes) => send("patch", "/settings", changes),
  updateService: (key, values) => send("put", `/services/${key}`, { values }),
  testService: (key) => send("post", `/services/${key}/test`),
  system: () => send("get", "/system"),
  backupUrl: url("/backup"),
};
