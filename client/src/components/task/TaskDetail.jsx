import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertTriangle, Archive, ExternalLink, Maximize2, MessageSquare, MoreHorizontal, Plus, Share2, Sparkles, X } from "lucide-react";
import TaskChatSidebar from "../sidebar/TaskChatSidebar";
import ActivityFeed from "../activity/ActivityFeed";
import { CustomFields, Dependencies, RepeatSetting, TimeTracker } from "../work/TaskWorkPanels";
import SendToModal from "../integrations/SendToModal";
import ProviderIcon from "../integrations/ProviderIcon";
import { aiService, projectService, taskService } from "../../services";
import { useAuth } from "../../contexts/AuthContext";
import { useInstance } from "../../contexts/InstanceContext";
import { useFeatures } from "../../hooks/useFeatures";
import { projectPath, taskPath } from "../../utils/links";
import { Avatar, Banner, Button, Card, CardHead, Menu, PRIORITY_META, Skeleton, timeAgo, confirm } from "../ui";
import Attachments from "./Attachments";
import CommentBox from "./CommentBox";
import LabelPicker from "./LabelPicker";
import StatusSelect from "./StatusSelect";
import { daysUntil } from "./taskDates";
import { announceTaskChange, useOthersChanges } from "./useOpenTask";

const dateValue = (value) => (value ? new Date(value).toISOString().slice(0, 10) : "");

function Property({ label, children }) {
  return (
    <div className="pc-prop">
      <span>{label}</span>
      <div>{children}</div>
    </div>
  );
}

/** A field that saves when you leave it. */
function EditableText({ value, onSave, multiline = false, ...props }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const save = () => text !== value && onSave(text);
  const onKeyDown = (e) => {
    if (e.key === "Escape") setText(value);
    if (e.key === "Enter" && !multiline) {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };
  return <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={onKeyDown} {...props} />;
}

function Subtasks({ task, setTask, reload, aiEnabled }) {
  const [text, setText] = useState("");
  const [suggestions, setSuggestions] = useState(null);
  const [suggesting, setSuggesting] = useState(false);
  const items = task.subtasks || [];
  const done = items.filter((s) => s.isCompleted).length;

  const replace = (update) => setTask((t) => ({ ...t, subtasks: update(t.subtasks || []) }));
  const attempt = async (action, message) => {
    try {
      await action();
      announceTaskChange();
    } catch (e) {
      reload();
      toast.error(e?.error || message);
    }
  };

  const toggle = (s) => {
    replace((list) => list.map((x) => (x._id === s._id ? { ...x, isCompleted: !x.isCompleted } : x)));
    attempt(() => projectService.updateSubtask(s._id, { isCompleted: !s.isCompleted }), "Couldn't update the subtask");
  };
  const remove = (s) => {
    replace((list) => list.filter((x) => x._id !== s._id));
    attempt(() => projectService.deleteSubtask(s._id), "Couldn't delete the subtask");
  };
  const add = (e) => {
    e.preventDefault();
    const title = text.trim();
    if (!title) return;
    setText("");
    attempt(async () => {
      const res = await projectService.createSubtask(task._id, { title });
      replace((list) => [...list, res.data]);
    }, "Couldn't add the subtask");
  };
  const suggest = async () => {
    setSuggesting(true);
    try {
      setSuggestions((await aiService.breakdownTask(task._id)).subtasks);
    } catch (e) {
      toast.error(e?.error || "The assistant couldn't suggest subtasks");
    } finally {
      setSuggesting(false);
    }
  };
  const accept = () =>
    attempt(async () => {
      for (const s of suggestions) await projectService.createSubtask(task._id, { title: s.title, description: s.description });
      setSuggestions(null);
      reload();
    }, "Couldn't add the subtasks");

  return (
    <Card>
      <CardHead title="Subtasks">
        {items.length > 0 && <span className="pc-dim pc-tabular">{done} of {items.length}</span>}
        {aiEnabled && <Button size="sm" variant="ghost" icon={Sparkles} loading={suggesting} onClick={suggest}>Suggest</Button>}
      </CardHead>
      <ul className="pc-list flush">
        {items.map((s) => (
          <li key={s._id} className="pc-row still">
            <label className={`pc-check grow ${s.isCompleted ? "done" : ""}`}>
              <input type="checkbox" checked={Boolean(s.isCompleted)} onChange={() => toggle(s)} /> <span>{s.title}</span>
            </label>
            <button className="pc-iconbtn" onClick={() => remove(s)} aria-label={`Delete ${s.title}`}><X size={14} /></button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="pc-inline-add">
        <Plus size={16} />
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a subtask" aria-label="Add a subtask" maxLength={200} />
      </form>
      {suggestions && (
        <div className="pc-suggest">
          <ul>{suggestions.map((s) => <li key={s.title}><b>{s.title}</b> {s.description}</li>)}</ul>
          <div className="pc-actions">
            <Button size="sm" variant="primary" onClick={accept}>Add all {suggestions.length}</Button>
            <Button size="sm" variant="ghost" onClick={() => setSuggestions(null)}>Dismiss</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function Assignees({ task, members, onChanged }) {
  const [open, setOpen] = useState(false);
  const assignments = task.assignments || [];
  const taken = new Set(assignments.map((a) => a.user?._id));
  const available = members.filter((m) => !taken.has(m._id));

  const change = async (action, message) => {
    try {
      await action();
      await onChanged();
    } catch (e) {
      toast.error(e?.error || message);
    }
  };

  return (
    <div className="pc-people">
      {assignments.map((a) => (
        <span key={a._id} className="pc-person">
          <Avatar user={a.user} size="sm" /> {a.user?.name}
          <button onClick={() => change(() => projectService.unassignTask(a._id), "Couldn't remove that person")} aria-label={`Unassign ${a.user?.name}`}><X size={12} /></button>
        </span>
      ))}
      {available.length > 0 && (
        <span className="pc-menubtn">
          <button className="pc-iconbtn" onClick={() => setOpen((o) => !o)} aria-label="Assign someone" aria-expanded={open}><Plus size={16} /></button>
          <Menu open={open} onClose={() => setOpen(false)}>
            {available.map((m) => (
              <button key={m._id} onClick={() => change(() => projectService.assignTask(task._id, { userId: m._id, role: "assignee" }), "Couldn't assign that person")}>
                <Avatar user={m} size="sm" /> {m.name}
              </button>
            ))}
          </Menu>
        </span>
      )}
    </div>
  );
}

/** One task: a side panel when `onClose` is given, otherwise the full page. */
export default function TaskDetail({ taskId, onClose }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { config } = useInstance();
  const [task, setTask] = useState(null);
  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [comments, setComments] = useState([]);
  const [activity, setActivity] = useState([]);
  const [error, setError] = useState("");
  const has = useFeatures();
  const [menuOpen, setMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);

  const load = useCallback(async () => {
    const [t, a] = await Promise.all([taskService.getTask(taskId), taskService.getTaskActivity(taskId).catch(() => ({ data: [] }))]);
    setTask(t.data);
    setActivity(a.data || []);
    return t.data;
  }, [taskId]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const loaded = await load();
        const projectId = loaded.project?._id ?? loaded.project;
        const [p, m, c] = await Promise.all([projectService.getProject(projectId), projectService.getProjectMembers(projectId), projectService.getTaskComments(taskId)]);
        if (!alive) return;
        setProject(p.data);
        setMembers((m.data || []).map((x) => x.user).filter(Boolean));
        setComments(c.data || []);
      } catch (e) {
        if (alive) setError(e?.error || "This task doesn't exist or you don't have access to it.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [taskId, load]);

  useOthersChanges(() => {
    load().catch(() => {});
    projectService.getTaskComments(taskId).then((r) => setComments(r.data || [])).catch(() => {});
  }, task?.project?._id ?? task?.project);

  const changed = useCallback(async () => {
    await load();
    announceTaskChange();
  }, [load]);

  const patch = async (changes) => {
    const previous = task;
    setTask((t) => ({ ...t, ...changes }));
    try {
      await taskService.updateTask(taskId, changes);
      await changed();
    } catch (e) {
      setTask(previous);
      toast.error(e?.error || "Couldn't save the change");
    }
  };

  const postComment = async (content) => {
    try {
      const res = await projectService.createTaskComment(taskId, { content });
      setComments((c) => [...c, res.data]);
      return true;
    } catch (e) {
      toast.error(e?.error || "Couldn't post the comment");
      return false;
    }
  };

  const deleteComment = async (comment) => {
    try {
      await projectService.deleteTaskComment(comment._id);
      setComments((list) => list.filter((c) => c._id !== comment._id));
    } catch (e) {
      toast.error(e?.error || "Couldn't delete the comment");
    }
  };

  const archive = async () => {
    if (!(await confirm({ title: `Archive ${task.taskKey}?`, action: "Archive" }))) return;
    try {
      await taskService.deleteTask(taskId);
      toast.success("Task archived");
      announceTaskChange();
      if (onClose) onClose();
      else navigate(projectPath(project), { replace: true });
    } catch (e) {
      toast.error(e?.error || "Couldn't archive the task");
    }
  };

  const closeButton = onClose && <button className="pc-iconbtn" onClick={onClose} aria-label="Close task"><X size={16} /></button>;

  if (error) return <div className="pc-task"><header className="pc-task-head"><span className="grow" />{closeButton}</header><Banner tone="error" icon={AlertTriangle}>{error}</Banner></div>;
  if (!task) return <div className="pc-task"><Skeleton h={32} w="60%" /><Skeleton h={240} /></div>;

  const canManage = project?.userRole === "owner" || project?.userRole === "admin";
  const readOnly = project?.userRole === "viewer";
  const overdue = task.dueDate && !["done", "cancelled"].includes(task.status) && daysUntil(task.dueDate) < 0;
  const projectId = task.project?._id ?? task.project;

  return (
    <div className="pc-task">
      <header className="pc-task-head">
        <Link to={projectPath(projectId)}>{task.project?.name}</Link>
        <span className="pc-mono pc-dim">{task.taskKey}</span>
        <span className="grow" />
        <span className="pc-menubtn">
          <button className="pc-iconbtn" onClick={() => setMenuOpen((o) => !o)} aria-label="More actions" aria-expanded={menuOpen}><MoreHorizontal size={16} /></button>
          <Menu open={menuOpen} onClose={() => setMenuOpen(false)} align="right">
            {has("chat") && <button role="menuitem" onClick={() => setChatOpen(true)}><MessageSquare size={14} /> Chat</button>}
            {has("integrations") && !readOnly && <button role="menuitem" onClick={() => setSendOpen(true)}><Share2 size={14} /> Send to another tool</button>}
            {(canManage || task.createdBy?._id === user?._id) && <button role="menuitem" className="danger" onClick={archive}><Archive size={14} /> Archive</button>}
          </Menu>
        </span>
        {onClose && <Link className="pc-iconbtn" to={taskPath(task)} aria-label="Open full page"><Maximize2 size={14} /></Link>}
        {closeButton}
      </header>

      <div className="pc-task-body">
        <fieldset disabled={readOnly} className="pc-task-main">
          <EditableText className="pc-task-title" value={task.title} onSave={(title) => title.trim() && patch({ title: title.trim() })} maxLength={200} aria-label="Title" />
          <EditableText multiline className="pc-task-desc" value={task.description || ""} onSave={(description) => patch({ description })} placeholder="Description" aria-label="Description" />
          <Subtasks task={task} setTask={setTask} reload={load} aiEnabled={has("ai") && config.ai && !readOnly} />
          <Dependencies taskId={taskId} projectId={projectId} onChanged={changed} />
          {has("time") && <TimeTracker taskId={taskId} />}
          <Attachments taskId={taskId} workspaceId={project?.workspace?._id ?? project?.workspace} />
        </fieldset>

        <fieldset disabled={readOnly} className="pc-task-props">
          <Property label="Status"><StatusSelect task={task} onChange={(status) => patch({ status })} /></Property>
          <Property label="Assignees"><Assignees task={task} members={members} onChanged={changed} /></Property>
          <Property label="Priority">
            <label className="pc-pick">
              <span className="pc-dot" style={{ background: PRIORITY_META[task.priority]?.color }} />
              <select value={task.priority} onChange={(e) => patch({ priority: e.target.value })} aria-label="Priority">
                {Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>
          </Property>
          <Property label="Start"><input type="date" className="pc-bare" value={dateValue(task.startDate)} onChange={(e) => patch({ startDate: e.target.value || null })} aria-label="Start date" /></Property>
          <Property label="Due"><input type="date" className={`pc-bare ${overdue ? "red" : ""}`} value={dateValue(task.dueDate)} onChange={(e) => patch({ dueDate: e.target.value || null })} aria-label="Due date" /></Property>
          <Property label="Estimate">
            <input
              key={task.estimatedTime?.value}
              type="number"
              min={0}
              step={0.5}
              className="pc-bare"
              placeholder="Hours"
              defaultValue={task.estimatedTime?.value ?? ""}
              onBlur={(e) => {
                const value = Number(e.target.value);
                if (value !== (task.estimatedTime?.value ?? 0)) patch({ estimatedTime: value > 0 ? { value, unit: "hours" } : null });
              }}
              aria-label="Estimate in hours"
            />
          </Property>
          <Property label="Labels"><LabelPicker projectId={projectId} selected={task.labels || []} onChange={(labels) => patch({ labels })} /></Property>
          <Property label="Repeat"><RepeatSetting key={task._id + (task.recurrence?.frequency || "")} task={task} onChanged={changed} /></Property>
          <CustomFields task={task} project={project} onChanged={changed} />
          {task.externalLinks?.map((l) => (
            <a key={l.externalId} className="pc-row" href={l.url} target="_blank" rel="noreferrer">
              <ProviderIcon id={l.provider} size={20} /> <span className="grow"><b>{l.key || l.title}</b></span> <ExternalLink size={13} />
            </a>
          ))}
        </fieldset>

        <div className="pc-task-talk">
          <Card>
            <CardHead title="Comments" />
            <ul className="pc-comments">
              {comments.map((c) => (
                <li key={c._id}>
                  <Avatar user={c.author} size="sm" />
                  <div>
                    <header>
                      <b>{c.author?.name}</b> <span className="pc-dim">{timeAgo(c.createdAt)}</span>
                      {(c.author?._id === user?._id || canManage) && <button className="pc-iconbtn" onClick={() => deleteComment(c)} aria-label="Delete comment"><X size={13} /></button>}
                    </header>
                    <p>{c.content}</p>
                  </div>
                </li>
              ))}
            </ul>
            <CommentBox people={members.filter((m) => m._id !== user?._id)} onSend={postComment} />
          </Card>
          {activity.length > 0 && (
            <details className="pc-history">
              <summary>History</summary>
              <ActivityFeed items={activity.slice(0, 20)} />
            </details>
          )}
        </div>
      </div>

      <SendToModal open={sendOpen} onClose={() => setSendOpen(false)} task={task} workspaceId={project?.workspace?._id ?? project?.workspace} onSent={load} />
      <TaskChatSidebar isOpen={chatOpen} onClose={() => setChatOpen(false)} task={task} />
    </div>
  );
}
