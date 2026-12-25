import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Plus, X } from "lucide-react";
import { projectService } from "../../services";
import { Menu } from "../ui";

const COLORS = ["#2563eb", "#0d9488", "#16a34a", "#ca8a04", "#dc2626", "#db2777"];

/** Pick from the project's labels, or type a new one. */
export default function LabelPicker({ projectId, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const [labels, setLabels] = useState([]);
  const [name, setName] = useState("");

  useEffect(() => {
    if (open) projectService.getLabels(projectId).then((r) => setLabels(r.data || [])).catch(() => setLabels([]));
  }, [open, projectId]);

  const ids = selected.map((l) => l._id);
  const available = labels.filter((l) => !ids.includes(l._id));

  const create = async (e) => {
    e.preventDefault();
    const wanted = name.trim().toLowerCase();
    if (!wanted) return;
    const existing = labels.find((l) => l.name.toLowerCase() === wanted);
    if (existing) {
      setName("");
      setOpen(false);
      if (!ids.includes(existing._id)) onChange([...ids, existing._id]);
      return;
    }
    try {
      const res = await projectService.createLabel(projectId, { name: name.trim(), color: COLORS[labels.length % COLORS.length] });
      setName("");
      setOpen(false);
      onChange([...ids, res.data._id]);
    } catch (error) {
      toast.error(error?.error || "Couldn't create the label");
    }
  };

  return (
    <div className="pc-people">
      {selected.filter((l) => l.name).map((l) => (
        <span key={l._id} className="pc-person">
          <span className="pc-dot" style={{ background: l.color }} /> {l.name}
          <button onClick={() => onChange(ids.filter((x) => x !== l._id))} aria-label={`Remove ${l.name}`}><X size={12} /></button>
        </span>
      ))}
      <span className="pc-menubtn">
        <button className="pc-iconbtn" onClick={() => setOpen((o) => !o)} aria-label="Add a label" aria-expanded={open}><Plus size={16} /></button>
        <Menu open={open} onClose={() => setOpen(false)}>
          {available.map((l) => (
            <button key={l._id} onClick={() => onChange([...ids, l._id])}><span className="pc-dot" style={{ background: l.color }} /> {l.name}</button>
          ))}
          <form onSubmit={create} onClick={(e) => e.stopPropagation()}>
            <input className="pc-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="New label" aria-label="New label" maxLength={40} />
          </form>
        </Menu>
      </span>
    </div>
  );
}
