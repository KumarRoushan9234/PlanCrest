import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useProject } from "../../contexts/ProjectContext";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { projectService } from "../../services/projectService";
import { projectPath } from "../../utils/links";
import ColorPicker from "../project/ColorPicker";
import { PROJECT_COLORS, PROJECT_ICONS } from "../project/projectLook";
import { Button, Field, Modal } from "../ui";

const KEY_RE = /^[A-Z][A-Z0-9]{1,9}$/;
const BLANK = { name: "", key: "", description: "", icon: "Folder", color: PROJECT_COLORS[0].value, privacy: "public" };

/** "Mobile app launch" -> MAL, "Website" -> WEB */
const suggestKey = (name) => {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, "").split(" ").filter(Boolean);
  const key = words.length > 1 ? words.map((w) => w[0]).join("").slice(0, 5) : (words[0] || "").slice(0, 3);
  return key.replace(/^[0-9]+/, "");
};

export default function CreateProjectModal({ isOpen, onClose }) {
  const navigate = useNavigate();
  const { currentWorkspace } = useWorkspace();
  const { fetchWorkspaceProjects } = useProject();
  const [form, setForm] = useState(BLANK);
  const [keyEdited, setKeyEdited] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setForm(BLANK);
    setKeyEdited(false);
    setErrors({});
  }, [isOpen]);

  const change = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
  };

  const submit = async () => {
    const name = form.name.trim();
    if (!name) return setErrors({ name: "Give the project a name" });
    if (!KEY_RE.test(form.key)) return setErrors({ key: "Use 2 to 10 letters and numbers, starting with a letter" });
    setBusy(true);
    try {
      const { data } = await projectService.createProject(currentWorkspace._id, { ...form, name });
      await fetchWorkspaceProjects();
      onClose();
      navigate(projectPath(data));
    } catch (error) {
      const message = error?.error || "Couldn't create the project";
      setErrors(/key/i.test(message) ? { key: message } : { name: message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      onSubmit={submit}
      title="New project"
      footer={
        <>
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Create project</Button>
        </>
      }
    >
      <div className="pc-namekey">
        <Field label="Name" error={errors.name}>
          <input className="pc-input" autoFocus value={form.name} onChange={(e) => change({ name: e.target.value, ...(keyEdited ? {} : { key: suggestKey(e.target.value) }) })} placeholder="Website redesign" maxLength={80} />
        </Field>
        <Field label="Key" error={errors.key}>
          <input
            className="pc-input"
            value={form.key}
            onChange={(e) => {
              setKeyEdited(true);
              change({ key: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") });
            }}
            placeholder="WEB"
            maxLength={10}
          />
        </Field>
      </div>
      <Field label="Description">
        <textarea className="pc-textarea" value={form.description} onChange={(e) => change({ description: e.target.value })} maxLength={500} />
      </Field>
      <Field label="Color"><ColorPicker value={form.color} onChange={(color) => change({ color })} /></Field>
      <Field label="Icon">
        <div className="pc-icons">
          {Object.entries(PROJECT_ICONS).map(([name, Icon]) => (
            <button key={name} type="button" aria-label={name} aria-pressed={form.icon === name} onClick={() => change({ icon: name })}><Icon size={16} /></button>
          ))}
        </div>
      </Field>
      <Field label="Who can see it">
        <select className="pc-select" value={form.privacy} onChange={(e) => change({ privacy: e.target.value })}>
          <option value="public">Everyone in {currentWorkspace?.name}</option>
          <option value="private">Only people added to it</option>
        </select>
      </Field>
    </Modal>
  );
}
