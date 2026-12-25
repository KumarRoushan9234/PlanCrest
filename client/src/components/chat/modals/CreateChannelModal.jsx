import { useEffect, useState } from "react";
import { useAuth } from "../../../contexts/AuthContext";
import { useProject } from "../../../contexts/ProjectContext";
import { useWorkspace } from "../../../contexts/WorkspaceContext";
import chatService from "../../../services/chatService";
import { Avatar, Button, Field, Modal, Seg } from "../../ui";

const BLANK = { name: "", category: "workspace", projectId: "", members: [] };

export default function CreateChannelModal({ isOpen, onClose, onSuccess }) {
  const { currentWorkspace, workspaceMembers } = useWorkspace();
  const { projects } = useProject();
  const { user } = useAuth();
  const [form, setForm] = useState(BLANK);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setForm(BLANK);
    setError("");
  }, [isOpen]);

  const change = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setError("");
  };
  const toggle = (id) => change({ members: form.members.includes(id) ? form.members.filter((m) => m !== id) : [...form.members, id] });
  const people = workspaceMembers.map((m) => m.user).filter((u) => u && u._id !== user?._id);
  const choices = [{ value: "workspace", label: "Everyone" }, ...(projects.length ? [{ value: "project", label: "A project" }] : []), { value: "feature", label: "Chosen people" }];

  const submit = async () => {
    setBusy(true);
    try {
      const { data } = await chatService.createChannel(currentWorkspace._id, {
        name: form.name,
        category: form.category,
        // Only the people in it can open a channel that isn't for everyone
        type: form.category === "workspace" ? "public" : "private",
        projectId: form.category === "project" ? form.projectId : undefined,
        members: form.category === "feature" ? form.members : [],
      });
      onSuccess(data);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't create the channel");
    } finally {
      setBusy(false);
    }
  };

  const ready = form.name && (form.category !== "project" || form.projectId) && (form.category !== "feature" || form.members.length);

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      onSubmit={submit}
      title="New channel"
      footer={
        <>
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!ready}>Create channel</Button>
        </>
      }
    >
      <Field label="Name" error={error}>
        <input className="pc-input" autoFocus value={form.name} onChange={(e) => change({ name: e.target.value.toLowerCase().replace(/[\s_]+/g, "-").replace(/[^\p{L}\p{N}-]/gu, "") })} placeholder="design" maxLength={80} />
      </Field>
      <Field label="Who is in it"><Seg value={form.category} onChange={(category) => change({ category })} options={choices} /></Field>
      {form.category === "project" && (
        <Field label="Project">
          <select className="pc-select" value={form.projectId} onChange={(e) => change({ projectId: e.target.value })}>
            <option value="">Choose a project</option>
            {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
        </Field>
      )}
      {form.category === "feature" && (
        <Field label="People">
          <div className="pc-chips">
            {people.map((p) => (
              <button key={p._id} type="button" className={`pc-chip ${form.members.includes(p._id) ? "on" : ""}`} aria-pressed={form.members.includes(p._id)} onClick={() => toggle(p._id)}>
                <Avatar user={p} size="sm" /> {p.name}
              </button>
            ))}
            {people.length === 0 && <span className="pc-dim">No one else is in this workspace yet</span>}
          </div>
        </Field>
      )}
    </Modal>
  );
}
