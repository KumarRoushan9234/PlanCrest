import { useCallback } from "react";
import { useInstance } from "../contexts/InstanceContext";
import { useWorkspace } from "../contexts/WorkspaceContext";

/** These are about tasks, so they go when projects do. Mirrors server/utils/features.js. */
export const NEED_PROJECTS = ["goals", "time", "automations", "reports", "ai"];

export const FEATURE_LABELS = {
  projects: "Projects and tasks",
  chat: "Chat",
  calendar: "Calendar",
  documents: "Documents",
  goals: "Goals",
  time: "Time tracking",
  automations: "Automations",
  reports: "Workload and reports",
  integrations: "Integrations",
  ai: "AI assistant",
};

/** `const has = useFeatures(); has("chat")`: on for this installation and this workspace. */
export const useFeatures = () => {
  const { config } = useInstance();
  const { currentWorkspace } = useWorkspace();
  const on = config?.features;
  const off = currentWorkspace?.settings?.disabledFeatures;

  return useCallback(
    (key) => {
      if (!key) return true;
      const works = (k) => Boolean(on?.includes(k)) && !off?.includes(k);
      return works(key) && (!NEED_PROJECTS.includes(key) || works("projects"));
    },
    [on, off]
  );
};
