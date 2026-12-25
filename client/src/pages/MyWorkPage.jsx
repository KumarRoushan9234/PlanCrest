import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertTriangle, LayoutGrid, List, Plus, Sparkles } from "lucide-react";
import Layout from "../components/common-afterauth/Layout";
import KanbanBoard from "../components/board/KanbanBoard";
import TaskList from "../components/task/TaskList";
import { groupByDue } from "../components/task/taskDates";
import { announceTaskChange, useOpenTask, useTaskChanges } from "../components/task/useOpenTask";
import { useWorkspace } from "../contexts/WorkspaceContext";
import { taskService } from "../services";
import { Banner, Button, EmptyState, PageHead, SearchBox, Seg, Skeleton } from "../components/ui";

const SCOPES = [{ value: "mine", label: "Mine" }, { value: "all", label: "Everyone" }];
const VIEWS = [{ value: "list", label: "List", icon: <List size={14} /> }, { value: "board", label: "Board", icon: <LayoutGrid size={14} /> }];

const openModal = (name) => window.dispatchEvent(new CustomEvent("pc:modal", { detail: name }));

const useSaved = (key, fallback) => {
  const [value, setValue] = useState(() => localStorage.getItem(key) || fallback);
  useEffect(() => localStorage.setItem(key, value), [key, value]);
  return [value, setValue];
};

export default function MyWorkPage() {
  const navigate = useNavigate();
  const openTask = useOpenTask();
  const { currentWorkspace } = useWorkspace();
  const workspaceId = currentWorkspace?._id;
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [project, setProject] = useState("all");
  const [showDone, setShowDone] = useState(false);
  const [scope, setScope] = useSaved("pc:workScope", "mine");
  const [view, setView] = useSaved("pc:workView", "list");

  const load = useCallback(async () => {
    if (!workspaceId) return;
    try {
      const res = await taskService.getWorkspaceTasks(workspaceId, scope === "mine" ? { assignedToMe: "true" } : {});
      setTasks(res.data || []);
      setError("");
    } catch (e) {
      setError(e?.error || "Couldn't load tasks.");
    }
  }, [workspaceId, scope]);

  useEffect(() => {
    setTasks(null);
    load();
  }, [load]);
  useTaskChanges(load);

  const projects = useMemo(() => [...new Map((tasks || []).filter((t) => t.project).map((t) => [t.project._id, t.project])).values()], [tasks]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (tasks || []).filter(
      (t) => t.status !== "cancelled" && (project === "all" || t.project?._id === project) && (!q || `${t.title} ${t.taskKey}`.toLowerCase().includes(q))
    );
  }, [tasks, query, project]);
  const listed = showDone ? visible : visible.filter((t) => t.status !== "done");

  const changeStatus = async (task, status) => {
    setTasks((list) => list.map((t) => (t._id === task._id ? { ...t, status } : t)));
    try {
      await taskService.updateTaskStatus(task._id, status);
    } catch (e) {
      toast.error(e?.error || "Couldn't move the task");
    }
    announceTaskChange();
  };

  const newTask = <Button variant="primary" icon={Plus} onClick={() => openModal("task")}>New task</Button>;

  return (
    <Layout>
      <div className="pc-page">
        <PageHead title="My work">
          <Button variant="ghost" icon={Sparkles} onClick={() => navigate("/ai-mode?tab=plan")}>Plan my day</Button>
        </PageHead>

        <div className="pc-toolbar">
          <Seg value={scope} onChange={setScope} options={SCOPES} label="Whose tasks" />
          {projects.length > 1 && (
            <select className="pc-select auto" value={project} onChange={(e) => setProject(e.target.value)} aria-label="Project">
              <option value="all">All projects</option>
              {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          )}
          <SearchBox value={query} onChange={setQuery} placeholder="Filter" />
          <span className="grow" />
          <Seg value={view} onChange={setView} options={VIEWS} label="View" />
        </div>

        {error ? (
          <Banner tone="error" icon={AlertTriangle} action={<Button size="sm" onClick={load}>Retry</Button>}>{error}</Banner>
        ) : !tasks ? (
          <Skeleton h={320} />
        ) : tasks.length === 0 ? (
          <EmptyState title={scope === "mine" ? "Nothing assigned to you" : "No tasks yet"} action={newTask} />
        ) : view === "board" ? (
          <KanbanBoard tasks={visible} onMove={changeStatus} onOpen={openTask} showProject />
        ) : (
          <>
            {listed.length > 0 ? <TaskList groups={groupByDue(listed)} onOpen={openTask} onStatus={changeStatus} showProject /> : <EmptyState title={query || project !== "all" ? "No matching tasks" : "All done"} />}
            {listed.length < visible.length && <button className="pc-link" onClick={() => setShowDone(true)}>Show {visible.length - listed.length} done</button>}
          </>
        )}
      </div>
    </Layout>
  );
}
