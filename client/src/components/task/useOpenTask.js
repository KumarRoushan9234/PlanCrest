import { useCallback, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { TAB_ID, useLive } from "../../hooks/useLive";

const SETTLE_MS = 300; // one drag on a board can be several changes

/** Open a task in the side panel. It lives in the URL, so Back closes it and the link can be shared. */
export const useOpenTask = () => {
  const [, setParams] = useSearchParams();
  return useCallback(
    (task) =>
      setParams((params) => {
        params.set("task", task._id);
        return params;
      }),
    [setParams]
  );
};

/** Tell every list on screen that a task was created or changed. */
export const announceTaskChange = () => window.dispatchEvent(new Event("pc:tasks"));

/** Reload when someone else changes something in a project, or in this one project. */
export const useOthersChanges = (reload, projectId) => {
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  useLive((event) => {
    const theirs = event.type === "project_changed" && event.tab !== TAB_ID && (!projectId || event.projectId === projectId);
    if (!theirs && event.type !== "reconnected") return;
    clearTimeout(timer.current);
    timer.current = setTimeout(reload, SETTLE_MS);
  });
};

export const useTaskChanges = (reload) => {
  useEffect(() => {
    window.addEventListener("pc:tasks", reload);
    return () => window.removeEventListener("pc:tasks", reload);
  }, [reload]);
  useOthersChanges(reload);
};
