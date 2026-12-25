import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { FolderKanban, LayoutGrid, List, Plus } from "lucide-react";
import Layout from "../components/common-afterauth/Layout";
import { PROJECT_ICONS } from "../components/project/projectLook";
import { useProject } from "../contexts/ProjectContext";
import { useWorkspace } from "../contexts/WorkspaceContext";
import SectionTabs from "../components/shell/SectionTabs";
import { PROJECT_TABS } from "../components/shell/navConfig";
import { useTaskChanges } from "../components/task/useOpenTask";
import { projectService } from "../services";
import { projectPath } from "../utils/links";
import { AvatarStack, Badge, Button, Card, EmptyState, PageHead, Progress, SearchBox, Seg, Skeleton, timeAgo } from "../components/ui";

const STATUS = {
  active: { label: "Active", tone: "green" },
  on_hold: { label: "On hold", tone: "amber" },
  completed: { label: "Completed", tone: "blue" },
  archived: { label: "Archived", tone: "" },
};

const FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "on_hold", label: "On hold" },
  { value: "completed", label: "Completed" },
  { value: "archived", label: "Archived" },
];

function ProjectMark({ project, size = 36 }) {
  const Icon = PROJECT_ICONS[project.icon] || FolderKanban;
  const color = project.color || "#2563eb";
  return (
    <span className="pc-ico" style={{ width: size, height: size, borderRadius: 9, color, background: `${color}22`, boxShadow: `inset 0 0 0 1px ${color}33` }}>
      <Icon size={size * 0.5} />
    </span>
  );
}

function ProjectCard({ project, onOpen }) {
  const status = STATUS[project.status] || STATUS.active;
  return (
    <button className="pc-card pad hover" style={{ display: "grid", gap: 14, cursor: "pointer", font: "inherit", color: "inherit", textAlign: "left" }} onClick={onOpen}>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <ProjectMark project={project} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <b style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{project.name}</b>
            <span className="pc-mono pc-dim">{project.key}</span>
          </div>
          <p className="pc-muted" style={{ margin: "3px 0 0", fontSize: 12, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: 36 }}>
            {project.description}
          </p>
        </div>
        {project.status !== "active" && <Badge tone={status.tone}>{status.label}</Badge>}
      </div>
      <div style={{ display: "grid", gap: 6 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--sub)" }}>
          <span>{project.doneCount ?? 0} of {project.taskCount ?? 0} tasks done</span>
          <span className="pc-tabular">{project.progress ?? 0}%</span>
        </div>
        <Progress value={project.progress ?? 0} />
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <AvatarStack users={project.memberPreview || []} max={4} />
        <span style={{ display: "inline-flex", gap: 8, alignItems: "center", fontSize: 12 }}>
          {project.overdueCount > 0 && <Badge tone="red">{project.overdueCount} overdue</Badge>}
          <span className="pc-dim">{timeAgo(project.lastActivity)}</span>
        </span>
      </div>
    </button>
  );
}

function ProjectRow({ project, onOpen }) {
  const status = STATUS[project.status] || STATUS.active;
  return (
    <tr className="click" onClick={onOpen}>
      <td>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
          <ProjectMark project={project} size={30} />
          <span>
            <button className="pc-plain">{project.name}</button> <span className="pc-mono pc-dim">{project.key}</span>
          </span>
        </span>
      </td>
      <td><Badge tone={status.tone}>{status.label}</Badge></td>
      <td style={{ minWidth: 160 }}>
        <div style={{ display: "grid", gap: 4 }}>
          <Progress value={project.progress ?? 0} />
          <span className="pc-dim" style={{ fontSize: 12 }}>{project.doneCount ?? 0}/{project.taskCount ?? 0} done</span>
        </div>
      </td>
      <td>{project.overdueCount > 0 ? <Badge tone="red">{project.overdueCount} overdue</Badge> : <span className="pc-dim">None</span>}</td>
      <td><AvatarStack users={project.memberPreview || []} max={4} /></td>
      <td className="r pc-dim">{timeAgo(project.lastActivity)}</td>
    </tr>
  );
}

const Projects = () => {
  const navigate = useNavigate();
  const { projects, loading, fetchWorkspaceProjects } = useProject();
  const { currentWorkspace } = useWorkspace();
  const workspaceId = currentWorkspace._id;
  const [archived, setArchived] = useState([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [view, setView] = useState(() => localStorage.getItem("pc:projectsView") || "grid");

  useTaskChanges(fetchWorkspaceProjects);

  const loadArchived = useCallback(() => projectService.getArchivedProjects(workspaceId).then((r) => setArchived(r.data || [])).catch((e) => toast.error(e?.error || "Couldn't load archived projects")), [workspaceId]);
  useEffect(() => {
    if (status === "archived") loadArchived();
  }, [status, loadArchived]);
  const restore = async (project) => {
    try {
      await projectService.restoreProject(project._id);
      setArchived((l) => l.filter((p) => p._id !== project._id));
      fetchWorkspaceProjects();
    } catch (e) {
      toast.error(e?.error || "Couldn't restore it");
    }
  };

  useEffect(() => {
    localStorage.setItem("pc:projectsView", view);
  }, [view]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => (status === "all" || p.status === status) && (!q || `${p.name} ${p.key} ${p.description || ""}`.toLowerCase().includes(q)));
  }, [projects, query, status]);

  const open = (p) => navigate(projectPath(p));
  const canCreate = currentWorkspace.role !== "client";
  const create = () => window.dispatchEvent(new CustomEvent("pc:modal", { detail: "project" }));

  return (
    <Layout>
      <div className="pc-page">
        <PageHead title="Projects">
          {canCreate && <Button variant="primary" icon={Plus} onClick={create}>New project</Button>}
        </PageHead>
        <SectionTabs tabs={PROJECT_TABS} label="Projects" />

        <div className="pc-toolbar">
          <SearchBox value={query} onChange={setQuery} placeholder="Search projects" className="" />
          <Seg value={status} onChange={setStatus} options={FILTERS} />
          <span className="grow" style={{ flex: 1 }} />
          <Seg
            value={view}
            onChange={setView}
            options={[
              { value: "grid", label: "Grid", icon: <LayoutGrid size={13} /> },
              { value: "list", label: "List", icon: <List size={13} /> },
            ]}
          />
        </div>

        {status === "archived" ? (
          <Card>
            {archived.length === 0 ? <EmptyState icon={FolderKanban} title="Nothing archived" /> : (
              <ul className="pc-list flush">
                {archived.map((p) => <li key={p._id} className="pc-row still"><ProjectMark project={p} size={28} /><span className="grow"><b>{p.name}</b></span><Button size="sm" onClick={() => restore(p)}>Restore</Button></li>)}
              </ul>
            )}
          </Card>
        ) : loading && projects.length === 0 ? (
          <div className="pc-grid pc-cols-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} h={170} />)}
          </div>
        ) : projects.length === 0 ? (
          <Card>
            <EmptyState icon={FolderKanban} title="No projects yet" action={canCreate && <Button variant="primary" icon={Plus} onClick={create}>New project</Button>} />
          </Card>
        ) : list.length === 0 ? (
          <Card>
            <EmptyState icon={FolderKanban} title="No projects match" action={<Button onClick={() => { setQuery(""); setStatus("all"); }}>Clear filters</Button>} />
          </Card>
        ) : view === "grid" ? (
          <div className="pc-grid pc-cols-3">
            {list.map((p) => <ProjectCard key={p._id} project={p} onOpen={() => open(p)} />)}
          </div>
        ) : (
          <Card pad={false} flush>
            <div className="pc-table-wrap">
              <table className="pc-table">
                <thead>
                  <tr><th>Project</th><th>Status</th><th>Progress</th><th>Overdue</th><th>Team</th><th className="r">Activity</th></tr>
                </thead>
                <tbody>
                  {list.map((p) => <ProjectRow key={p._id} project={p} onOpen={() => open(p)} />)}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </Layout>
  );
};

export default Projects;
