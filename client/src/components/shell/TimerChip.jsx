import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Square } from "lucide-react";
import { productivityService, formatClock } from "../../services/productivityService";
import { taskPath } from "../../utils/links";

/** Shows the running task timer anywhere in the app, with a one-click stop. */
export default function TimerChip() {
  const navigate = useNavigate();
  const [entry, setEntry] = useState(null);
  const [now, setNow] = useState(Date.now());

  const refresh = useCallback(() => productivityService.getRunningTimer().then((r) => setEntry(r.data)).catch(() => setEntry(null)), []);

  useEffect(() => {
    refresh();
    window.addEventListener("pc:timer", refresh);
    return () => window.removeEventListener("pc:timer", refresh);
  }, [refresh]);

  useEffect(() => {
    if (!entry) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [entry]);

  if (!entry) return null;

  const stop = async () => {
    await productivityService.stopTimer().catch(() => {});
    window.dispatchEvent(new Event("pc:timer"));
  };
  const task = entry.task;
  const what = task ? `Timing ${task.taskKey}: ${task.title}` : "Timer running";

  return (
    <span className="pc-timer">
      <button onClick={() => task && navigate(taskPath(task))} title={what} aria-label={what}>
        <i aria-hidden />
        <span className="pc-mono">{formatClock((now - new Date(entry.startTime)) / 1000)}</span>
      </button>
      <button onClick={stop} aria-label="Stop timer"><Square size={12} /></button>
    </span>
  );
}
