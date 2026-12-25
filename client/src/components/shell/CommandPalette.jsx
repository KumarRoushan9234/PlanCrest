import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { CheckSquare, FileText, FolderKanban, Hash, Search, Settings, ShieldCheck, SlidersHorizontal, Target } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useChat } from "../../contexts/ChatContext";
import { useProject } from "../../contexts/ProjectContext";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { useFeatures } from "../../hooks/useFeatures";
import { taskService } from "../../services";
import chatService from "../../services/chatService";
import { channelName } from "../../utils/channelName";
import { projectPath, taskPath } from "../../utils/links";
import { cn, useDialog } from "../ui";
import { NAV, TEAM_TABS } from "./navConfig";

const LIMIT = 40;
const MIN_MESSAGE_QUERY = 3;

/** Ctrl/Cmd+K: find pages, projects, tasks, channels and messages, or run an action. */
export default function CommandPalette({ open, onClose, actions }) {
  return open ? <Palette onClose={onClose} actions={actions} /> : null;
}

function Palette({ onClose, actions }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { currentWorkspace } = useWorkspace();
  const { projects } = useProject();
  const { channels } = useChat();
  const has = useFeatures();
  const box = useDialog(true, onClose);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [tasks, setTasks] = useState([]);
  const [messages, setMessages] = useState([]);
  const workspaceId = currentWorkspace._id;
  const q = query.trim().toLowerCase();

  useEffect(() => {
    if (has("projects")) taskService.getWorkspaceTasks(workspaceId).then((r) => setTasks(r.data || [])).catch(() => {});
  }, [has, workspaceId]);

  useEffect(() => {
    setMessages([]);
    if (!has("chat") || q.length < MIN_MESSAGE_QUERY) return undefined;
    let live = true;
    const timer = setTimeout(() => chatService.searchMessages(workspaceId, { query: q }).then((r) => live && setMessages(r.data.slice(0, 8))).catch(() => {}), 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, has, workspaceId]);

  const entries = useMemo(() => {
    const go = (to) => () => navigate(to);
    const pages = [
      ...NAV.filter((i) => has(i.feature)).map((i) => ({ icon: i.icon, label: i.label, run: go(i.to) })),
      ...(has("goals") ? [{ icon: Target, label: "Goals", run: go("/goals") }] : []),
      ...TEAM_TABS.slice(1).filter((t) => has(t.feature)).map((t) => ({ icon: NAV.find((n) => n.label === "Team").icon, label: t.label, run: go(t.to) })),
      { icon: Settings, label: "Settings", run: go("/profile-settings") },
      ...(["owner", "admin"].includes(currentWorkspace.role) ? [{ icon: SlidersHorizontal, label: "Workspace settings", run: go("/workspace-settings") }] : []),
      ...(user.role === "admin" ? [{ icon: ShieldCheck, label: "Admin", run: go("/admin") }] : []),
    ].map((e) => ({ ...e, group: "Go to" }));
    const start = [...actions.map((a) => ({ ...a, group: "Actions" })), ...pages];
    if (!q) return start;
    const found = [
      ...start,
      ...projects.map((p) => ({ group: "Projects", icon: FolderKanban, label: p.name, hint: p.key, run: go(projectPath(p)) })),
      ...tasks.map((t) => ({ group: "Tasks", icon: CheckSquare, label: t.title, hint: [t.taskKey, t.project?.name].filter(Boolean).join(", "), run: go(taskPath(t)) })),
      ...(channels || []).map((c) => ({ group: "Channels", icon: Hash, label: channelName(c, user._id), run: go(`/chat?channel=${c._id}`) })),
    ].filter((e) => `${e.label} ${e.hint || ""}`.toLowerCase().includes(q));
    const said = messages.map((m) => ({ group: "Messages", icon: FileText, label: m.content, hint: m.sender?.name, run: go(`/chat?channel=${m.channel?._id}`) }));
    return [...found.slice(0, LIMIT), ...said];
  }, [q, projects, tasks, channels, messages, actions, navigate, has, user, currentWorkspace.role]);

  useEffect(() => setCursor(0), [q]);
  useEffect(() => {
    box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [cursor, box]);

  const choose = (entry) => {
    if (!entry) return;
    onClose();
    entry.run();
  };
  const onKeyDown = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && entries.length) {
      e.preventDefault();
      setCursor((c) => (c + step + entries.length) % entries.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(entries[cursor]);
    }
  };

  return createPortal(
    <div className="pc-overlay top" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pc-palette" role="dialog" aria-modal="true" aria-label="Search" ref={box} tabIndex={-1}>
        <div className="pc-pal-input">
          <Search size={16} />
          <input autoFocus role="combobox" aria-expanded="true" aria-controls="pc-found" aria-activedescendant={entries.length ? `pc-found-${cursor}` : undefined} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown} placeholder="Search" aria-label="Search" />
        </div>
        <div className="pc-pal-list" id="pc-found" role="listbox" aria-label="Results">
          {entries.length === 0 && <div className="pc-empty">Nothing found</div>}
          {entries.map((e, i) => {
            const Icon = e.icon;
            return (
              <div key={i} role="presentation">
                {e.group !== entries[i - 1]?.group && <div className="pc-pal-group" role="presentation">{e.group}</div>}
                <button id={`pc-found-${i}`} role="option" tabIndex={-1} aria-selected={i === cursor} className={cn("pc-pal-item", i === cursor && "on")} onMouseMove={() => setCursor(i)} onClick={() => choose(e)}>
                  <Icon size={16} className="pc-dim" />
                  <span className="grow">{e.label}</span>
                  {e.hint && <small>{e.hint}</small>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}
