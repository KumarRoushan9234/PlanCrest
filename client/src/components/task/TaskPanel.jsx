import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import TaskDetail from "./TaskDetail";

/** The task in ?task=, beside whatever page is open. */
export default function TaskPanel() {
  const [params, setParams] = useSearchParams();
  const taskId = params.get("task");

  const close = useCallback(
    () =>
      setParams((p) => {
        p.delete("task");
        return p;
      }),
    [setParams]
  );

  useEffect(() => {
    if (!taskId) return undefined;
    // A menu or modal on top handles Escape first
    const onKey = (e) => e.key === "Escape" && !e.defaultPrevented && !document.querySelector(".pc-menu, .pc-overlay") && !e.target.closest?.("input, textarea, select") && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [taskId, close]);

  if (!taskId) return null;
  return (
    <aside className="pc-taskpanel" aria-label="Task">
      <TaskDetail key={taskId} taskId={taskId} onClose={close} />
    </aside>
  );
}
