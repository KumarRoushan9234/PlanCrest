const id = (ref) => String(ref?._id ?? ref ?? "");

export const projectPath = (project) => `/project/${id(project)}`;
export const taskPath = (task, project = task.project) => `${projectPath(project)}/task/${id(task)}`;

// Links used to hide IDs behind base64. Old bookmarks and shared links still work.
const OLD_PREFIX = "plancrest_2024_";

/** The object ID in a URL parameter, in the current or the old format. */
export const readId = (param = "") => {
  if (/^[a-f0-9]{24}$/i.test(param)) return param;
  try {
    const text = atob(param.replace(/-/g, "+").replace(/_/g, "/"));
    return text.startsWith(OLD_PREFIX) ? text.slice(OLD_PREFIX.length) : param;
  } catch {
    return param;
  }
};
