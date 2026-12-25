import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CalendarPlus, FolderPlus, ListPlus, Sparkles, UserPlus } from "lucide-react";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { useFeatures } from "../../hooks/useFeatures";
import EventModal from "../calendar/EventModal";
import { CreateProjectModal, CreateWorkspaceModal, InviteMemberModal } from "../modals";
import CommandPalette from "../shell/CommandPalette";
import QuickTaskModal from "../shell/QuickTaskModal";
import SideNav from "../shell/SideNav";
import TopBar from "../shell/TopBar";
import TaskPanel from "../task/TaskPanel";

/**
 * The signed-in app shell: top bar, sidebar, and a scrolling main area. Every
 * page renders inside it. Pass `fill` for full-height pages like chat. Pages
 * open its dialogs with
 * window.dispatchEvent(new CustomEvent("pc:modal", { detail: "invite" })), or
 * { name, ...props } for options such as a projectId.
 */
export default function Layout({ children, fill = false }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { currentWorkspace } = useWorkspace();
  const has = useFeatures();
  const [navOpen, setNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [modal, setModal] = useState({}); // { name: "task" | "project" | "event" | "workspace" | "invite", ...props }
  const close = useCallback(() => setModal({}), []);

  const { role } = currentWorkspace;
  const actions = useMemo(
    () =>
      [
        { name: "task", label: "Task", icon: ListPlus, on: has("projects") && role !== "client" },
        { name: "project", label: "Project", icon: FolderPlus, on: has("projects") && role !== "client" },
        { name: "event", label: "Event", icon: CalendarPlus, on: has("calendar") },
        { name: "invite", label: "Invitation", icon: UserPlus, on: ["owner", "admin"].includes(role) },
      ].filter((a) => a.on),
    [has, role]
  );
  const allowed = useCallback((name) => name === "workspace" || actions.some((a) => a.name === name), [actions]);
  const open = useCallback((detail) => {
    const next = typeof detail === "string" ? { name: detail } : detail;
    if (allowed(next.name)) setModal(next);
  }, [allowed]);

  // Close the mobile drawer whenever the route changes
  useEffect(() => setNavOpen(false), [pathname]);

  useEffect(() => {
    const onModal = (e) => open(e.detail);
    window.addEventListener("pc:modal", onModal);
    return () => window.removeEventListener("pc:modal", onModal);
  }, [open]);

  // Ctrl/Cmd+K opens search from anywhere; C starts a new task
  useEffect(() => {
    const onKey = (e) => {
      const busy = document.querySelector(".pc-overlay, .pc-menu");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((shown) => (shown ? false : !busy));
      } else if (e.key === "c" && !e.ctrlKey && !e.metaKey && !e.altKey && !busy && !e.target.closest?.("input, textarea, select, [contenteditable]")) {
        e.preventDefault();
        open("task");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const commands = [
    ...actions.map((a) => ({ label: `New ${a.label.toLowerCase()}`, icon: a.icon, run: () => open(a.name) })),
    ...(has("ai") ? [{ label: "Plan my day", icon: Sparkles, run: () => navigate("/ai-mode?tab=plan") }] : []),
  ];

  return (
    <div className="pc-app">
      <TopBar onToggleNav={() => setNavOpen((o) => !o)} onSearch={() => setPaletteOpen(true)} actions={actions} onAction={open} />
      <div className="pc-body">
        <SideNav open={navOpen} onNavigate={() => setNavOpen(false)} />
        <div className={`pc-scrim ${navOpen ? "open" : ""}`} onClick={() => setNavOpen(false)} />
        <main className={`pc-main ${fill ? "fill" : ""}`} id="main">{children}</main>
        {has("projects") && <TaskPanel />}
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} actions={commands} />
      <QuickTaskModal open={modal.name === "task"} onClose={close} projectId={modal.projectId} status={modal.status} title={modal.title} />
      <CreateProjectModal isOpen={modal.name === "project"} onClose={close} />
      <EventModal open={modal.name === "event"} onClose={close} event={null} onChanged={() => window.dispatchEvent(new Event("pc:events"))} />
      <CreateWorkspaceModal isOpen={modal.name === "workspace"} onClose={close} />
      <InviteMemberModal isOpen={modal.name === "invite"} onClose={close} />
    </div>
  );
}
