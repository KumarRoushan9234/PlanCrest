/**
 * Every optional part of PlanCrest, in one list. The API refuses requests to a
 * feature that is off, background jobs skip it, and the web app reads the same
 * keys to hide its pages. Turning one off never deletes anything.
 *
 * paths match the request path after /api. A request must have every feature it matches.
 */
export const FEATURES = [
  {
    key: "projects",
    label: "Projects and tasks",
    paths: /^\/(workspaces\/[^/]+\/(projects|templates|tasks|overview)|projects|boards|columns|tasks|subtasks|assignments|labels|comments|templates|attachments)(\/|$)/,
  },
  { key: "chat", label: "Chat", paths: /^\/chat\// },
  { key: "calendar", label: "Calendar", paths: /^\/(workspaces\/[^/]+\/)?calendar\// },
  { key: "documents", label: "Documents", paths: /^\/uploads\/documents?(\/|$)/ },
  { key: "goals", label: "Goals", needs: "projects", paths: /^\/workspaces\/[^/]+\/goals(\/|$)/ },
  { key: "time", label: "Time tracking", needs: "projects", paths: /^\/(time|tasks\/[^/]+\/time|workspaces\/[^/]+\/(timesheet|analytics\/time-tracking))(\/|$)/ },
  { key: "automations", label: "Automations", needs: "projects", paths: /^\/projects\/[^/]+\/automations(\/|$)/ },
  { key: "reports", label: "Workload and reports", needs: "projects", paths: /^\/(workspaces|projects|users)\/[^/]+\/(workload|insights|analytics|reports|performance)(\/|$)/ },
  { key: "integrations", label: "Integrations", paths: /^\/integrations(\/|$)/ },
  { key: "ai", label: "AI assistant", needs: "projects", paths: /^\/ai\// },
];

const KEYS = FEATURES.map((f) => f.key);

/** Ready-made choices on the setup screen: the features each one switches off. */
export const PRESETS = [
  { key: "everything", label: "Everything", off: [] },
  { key: "projects", label: "Projects", off: ["chat"] },
  { key: "chat", label: "Team chat", off: ["projects", "integrations"] },
];

export const cleanFeatureKeys = (keys) => (Array.isArray(keys) ? KEYS.filter((key) => keys.includes(key)) : []);

/** The feature keys that work, given everything switched off for the installation and the workspace. */
export const enabledFeatures = (...disabledLists) => {
  const off = new Set(disabledLists.flatMap((list) => list || []));
  return FEATURES.filter((f) => !off.has(f.key) && !(f.needs && off.has(f.needs))).map((f) => f.key);
};

export const featuresForPath = (path) => FEATURES.filter((f) => f.paths.test(path)).map((f) => f.key);
