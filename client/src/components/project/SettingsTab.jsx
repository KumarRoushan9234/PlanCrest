import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { Archive, Settings, Upload } from "lucide-react";
import { projectService } from "../../services/projectService";
import { taskService } from "../../services";
import { announceTaskChange } from "../task/useOpenTask";
import { Button, Card, CardHead, Field, confirm } from "../ui";
import ColorPicker from "./ColorPicker";
import { PROJECT_COLORS } from "./projectLook";

export default function SettingsTab({ project, onSaved, onArchived }) {
  const [form, setForm] = useState({
    name: project.name || "",
    description: project.description || "",
    status: project.status || "active",
    privacy: project.privacy || "public",
    color: project.color || PROJECT_COLORS[0].value,
  });
  const [busy, setBusy] = useState(false);
  const dirty = ["name", "description", "status", "privacy", "color"].some((k) => (form[k] ?? "") !== (project[k] ?? ""));

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("A project needs a name");
    setBusy(true);
    try {
      await projectService.updateProject(project._id, { ...form, name: form.name.trim() });
      toast.success("Project updated");
      onSaved();
    } catch (err) {
      toast.error(err?.error || "Couldn't save changes");
    } finally {
      setBusy(false);
    }
  };

  const file = useRef(null);
  const [importing, setImporting] = useState(false);
  const importFile = async (e) => {
    const [chosen] = e.target.files;
    e.target.value = ""; // choosing the same file again should run again
    if (!chosen) return;
    if (chosen.size > 1.5 * 1024 * 1024) return toast.error("That file is over 1.5 MB. Split it and import the parts.");
    setImporting(true);
    try {
      const { data } = await taskService.importTasks(project._id, await chosen.text());
      toast.success(`Imported ${data.imported} ${data.imported === 1 ? "task" : "tasks"}`);
      announceTaskChange();
    } catch (err) {
      toast.error(err?.error || "Couldn't import that file");
    } finally {
      setImporting(false);
    }
  };

  const archive = async () => {
    if (!(await confirm({ title: `Archive “${project.name}”?`, body: "You can restore it from the Projects page.", action: "Archive" }))) return;
    try {
      await projectService.deleteProject(project._id);
      toast.success("Project archived");
      onArchived();
    } catch (err) {
      toast.error(err?.error || "Couldn't archive the project");
    }
  };

  return (
    <div className="pc-stack" style={{ maxWidth: 720 }}>
      <Card>
        <CardHead icon={Settings} title="General" />
        <form onSubmit={save} style={{ display: "grid", gap: 14 }}>
          <Field label="Name">
            <input className="pc-input" value={form.name} onChange={set("name")} maxLength={80} />
          </Field>
          <Field label="Description">
            <textarea className="pc-textarea" value={form.description} onChange={set("description")} maxLength={500} />
          </Field>
          <div className="pc-grid pc-cols-2">
            <Field label="Status">
              <select className="pc-select" value={form.status} onChange={set("status")}>
                <option value="active">Active</option>
                <option value="on_hold">On hold</option>
                <option value="completed">Completed</option>
              </select>
            </Field>
            <Field label="Who can see it">
              <select className="pc-select" value={form.privacy} onChange={set("privacy")}>
                <option value="public">Everyone in the workspace</option>
                <option value="private">Only people added to it</option>
              </select>
            </Field>
          </div>
          <Field label="Colour"><ColorPicker value={form.color} onChange={(color) => setForm((f) => ({ ...f, color }))} /></Field>
          <div>
            <Button type="submit" variant="primary" loading={busy} disabled={!dirty}>Save changes</Button>
          </div>
        </form>
      </Card>

      <Card>
        <CardHead icon={Upload} title="Import tasks" />
        <Button icon={Upload} loading={importing} onClick={() => file.current?.click()}>Choose a CSV file</Button>
        <input ref={file} type="file" accept=".csv,text/csv" onChange={importFile} hidden />
      </Card>

      <Card>
        <CardHead icon={Archive} title="Archive" />
        <Button variant="danger" icon={Archive} onClick={archive}>Archive project</Button>
      </Card>
    </div>
  );
}
