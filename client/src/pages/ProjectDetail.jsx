import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Activity, AlertTriangle, CalendarRange, FolderKanban, LayoutGrid, List, Plus, Settings, Users, Zap } from "lucide-react";
import { useWorkspace } from "../contexts/WorkspaceContext";
import Layout from "../components/common-afterauth/Layout";
import KanbanBoard from "../components/board/KanbanBoard";
import { groupByStatus } from "../components/board/statusGroups";
import TaskList from "../components/task/TaskList";
import { announceTaskChange, useOpenTask, useTaskChanges } from "../components/task/useOpenTask";
import ActivityFeed from "../components/activity/ActivityFeed";
import MembersTab from "../components/project/MembersTab";
import AutomationsTab from "../components/project/AutomationsTab";
import TimelineView from "../components/board/TimelineView";
import SettingsTab from "../components/project/SettingsTab";
import { projectService } from "../services/projectService";
import { taskService } from "../services";
import { readId } from "../utils/links";
import { Badge, Banner, Button, Card, EmptyState, PRIORITY_META, PageHead, SearchBox, Seg, Skeleton, STATUS_META, Tabs } from "../components/ui";

const PROJECT_STATUS = { active: ["Active", "green"], on_hold: ["On hold", "amber"], completed: ["Completed", "blue"], archived: ["Archived", ""] };

const ProjectDetail = () => {
  const { workspaceMembers } = useWorkspace();
  const projectId = readId(useParams().projectId);
  const openTask = useOpenTask();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "board";

  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("board");
  const [query, setQuery] = useState("");
  const [priority, setPriority] = useState("all");

  const canEdit = project?.userRole !== "viewer";
  const canManage = project?.userRole === "owner" || project?.userRole === "admin";
  const setTab = (value) => setParams(value === "board" ? {} : { tab: value }, { replace: true });

  const loadProject = useCallback(async () => {
    try {
      const res = await projectService.getProject(projectId);
      setProject(res.data);
    } catch (e) {
      setError(e?.error || "This project doesn't exist or you don't have access to it.");
    }
  }, [projectId]);

  const loadTasks = useCallback(async () => {
    try {
      const res = await taskService.getProjectTasks(projectId);
      setTasks(res.data || []);
    } catch (e) {
      toast.error(e?.error || "Couldn't load tasks");
    }
  }, [projectId]);

  useTaskChanges(loadTasks);

  useEffect(() => {
    setLoading(true);
    setError("");
    Promise.all([loadProject(), loadTasks()]).finally(() => setLoading(false));
  }, [loadProject, loadTasks]);

  useEffect(() => {
    if (tab !== "activity" || activity) return;
    projectService.getProjectActivity(projectId, "30d").then((r) => setActivity(r.data || [])).catch(() => setActivity([]));
  }, [tab, activity, projectId]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter(
      (t) => t.status !== "cancelled" && (priority === "all" || t.priority === priority) && (!q || `${t.title} ${t.taskKey || ""}`.toLowerCase().includes(q))
    );
  }, [tasks, query, priority]);

  const changeStatus = async (task, status) => {
    setTasks((list) => list.map((t) => (t._id === task._id ? { ...t, status } : t)));
    try {
      await taskService.updateTaskStatus(task._id, status);
    } catch (e) {
      toast.error(e?.error || "Couldn't move the task");
    }
    announceTaskChange();
  };

  const newTask = () => window.dispatchEvent(new CustomEvent("pc:modal", { detail: { name: "task", projectId } }));

  if (error) {
    return (
      <Layout>
        <div className="pc-page narrow">
          <Banner tone="error" icon={AlertTriangle} action={<Button size="sm" onClick={() => navigate("/projects")}>Back to projects</Button>}>{error}</Banner>
        </div>
      </Layout>
    );
  }

  if (loading && !project) {
    return (
      <Layout>
        <div className="pc-page">
          <Skeleton h={56} w="40%" />
          <Skeleton h={78} />
          <Skeleton h={300} />
        </div>
      </Layout>
    );
  }

  const [statusLabel, statusTone] = PROJECT_STATUS[project.status] || PROJECT_STATUS.active;
  const color = project.color || "#2563eb";

  return (
    <Layout>
      <div className="pc-page">
        <PageHead
          crumbs={[{ label: "Projects", to: "/projects" }, { label: project.name }]}
          title={
            <span className="inline-flex items-center gap-3" style={{ flexWrap: "wrap" }}>
              <span className="pc-dot lg" style={{ background: color }} />
              {project.name}
              <span className="pc-mono pc-dim" style={{ fontSize: 14, fontWeight: 400 }}>{project.key}</span>
              {project.status !== "active" && <Badge tone={statusTone}>{statusLabel}</Badge>}
            </span>
          }
        >
          {canEdit && <Button variant="primary" icon={Plus} onClick={newTask}>New task</Button>}
        </PageHead>

        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "board", label: "Tasks" },
            { value: "members", label: "Members" },
            { value: "activity", label: "Activity" },
            { value: "automations", label: "Automations" },
            ...(canManage ? [{ value: "settings", label: "Settings" }] : []),
          ]}
        />

        {tab === "board" && (
          <>
            <div className="pc-toolbar">
              <SearchBox value={query} onChange={setQuery} placeholder="Filter" />
              <select className="pc-select auto" value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Filter by priority">
                <option value="all">Any priority</option>
                {Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              <span style={{ flex: 1 }} />
              <Seg value={view} onChange={setView} options={[{ value: "board", label: "Board", icon: <LayoutGrid size={13} /> }, { value: "list", label: "List", icon: <List size={13} /> }, { value: "timeline", label: "Timeline", icon: <CalendarRange size={13} /> }]} />
            </div>
            {tasks.length === 0 ? (
              <Card>
                <EmptyState icon={FolderKanban} title="No tasks in this project yet" action={canEdit && <Button variant="primary" icon={Plus} onClick={newTask}>Add the first task</Button>} />
              </Card>
            ) : view === "board" ? (
              <KanbanBoard tasks={visible} onMove={canEdit ? changeStatus : undefined} onOpen={openTask} />
            ) : view === "timeline" ? (
              <TimelineView tasks={visible} onOpen={openTask} />
            ) : (
              <TaskList groups={groupByStatus(visible).filter((g) => g.tasks.length)} onOpen={openTask} onStatus={canEdit ? changeStatus : undefined} />
            )}
          </>
        )}

        {tab === "members" && <MembersTab project={project} canManage={canManage} />}

        {tab === "activity" && (
          <Card>
            {activity === null ? <Skeleton h={160} /> : activity.length === 0 ? <EmptyState icon={Activity} title="No recent activity" /> : <ActivityFeed items={activity} />}
          </Card>
        )}

        {tab === "automations" && (
          <AutomationsTab project={project} members={workspaceMembers.map((m) => m.user).filter(Boolean)} canManage={canManage} onProjectChanged={loadProject} />
        )}

        {tab === "settings" && canManage && (
          <SettingsTab project={project} onSaved={loadProject} onArchived={() => navigate("/projects", { replace: true })} />
        )}
      </div>
    </Layout>
  );
};

export default ProjectDetail;
