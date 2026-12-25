import { publicUrl } from "../config/env.js";

const id = (ref) => String(ref?._id ?? ref);

/** Paths the web app serves. Keep in step with client/src/App.jsx. */
export const projectPath = (project) => `/project/${id(project)}`;
export const taskPath = (project, task) => `${projectPath(project)}/task/${id(task)}`;

export const absoluteUrl = (path) => `${publicUrl()}${path}`;
