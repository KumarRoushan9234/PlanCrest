import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "../../contexts/AuthContext";
import { useProject } from "../../contexts/ProjectContext";
import { taskService } from "../../services";
import { announceTaskChange, useOpenTask } from "../task/useOpenTask";
import { Button, EmptyState, Field, Modal, PRIORITY_META } from "../ui";

const LAST = "pc:lastProject";

/** "New task" from anywhere: name it, pick a project, done. */
export default function QuickTaskModal({ open, onClose, projectId, status, title = "" }) {
  const { user } = useAuth();
  const { projects } = useProject();
  const openTask = useOpenTask();
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const known = [projectId, localStorage.getItem(LAST)].find((id) => projects.some((p) => p._id === id));
    setForm({ projectId: known || projects[0]?._id || "", title: title.slice(0, 200), priority: "medium", dueDate: "", assignToMe: true });
    setError("");
    // Filled in when it opens; a live reload of the projects must not undo typing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, projectId, title, projects.length]);

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setError("");
  };

  const submit = async () => {
    if (!form.title.trim()) return setError("Give the task a title");
    setBusy(true);
    try {
      const { data } = await taskService.createTask(form.projectId, {
        title: form.title.trim(),
        priority: form.priority,
        status,
        dueDate: form.dueDate || undefined,
        assignees: form.assignToMe ? [user._id] : [],
      });
      localStorage.setItem(LAST, form.projectId);
      onClose();
      announceTaskChange();
      toast.success((t) => (
        <span>Created {data.taskKey} <button className="pc-link" onClick={() => { toast.dismiss(t.id); openTask(data); }}>Open</button></span>
      ));
    } catch (e) {
      setError(e?.error || "Couldn't create the task");
    } finally {
      setBusy(false);
    }
  };

  if (open && projects.length === 0) {
    return (
      <Modal open onClose={onClose} title="New task" size="small">
        <EmptyState title="Create a project first" action={<Button variant="primary" onClick={() => window.dispatchEvent(new CustomEvent("pc:modal", { detail: "project" }))}>New project</Button>} />
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      onSubmit={submit}
      title="New task"
      footer={<><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Create task</Button></>}
    >
      <Field label="Title" error={error}><input className="pc-input" autoFocus value={form.title || ""} onChange={set("title")} maxLength={200} /></Field>
      <Field label="Project">
        <select className="pc-select" value={form.projectId} onChange={set("projectId")}>{projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
      </Field>
      <div className="pc-grid pc-cols-2">
        <Field label="Priority">
          <select className="pc-select" value={form.priority} onChange={set("priority")}>{Object.entries(PRIORITY_META).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}</select>
        </Field>
        <Field label="Due date"><input type="date" className="pc-input" value={form.dueDate || ""} onChange={set("dueDate")} /></Field>
      </div>
      <label className="pc-check"><input type="checkbox" checked={Boolean(form.assignToMe)} onChange={(e) => setForm((f) => ({ ...f, assignToMe: e.target.checked }))} /> Assign to me</label>
    </Modal>
  );
}
