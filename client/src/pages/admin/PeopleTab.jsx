import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { KeyRound, LogOut, MoreHorizontal, Pencil, ShieldCheck, ShieldOff, UserCheck, UserPlus, UserX } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { adminService } from "../../services/adminService";
import { isEmail } from "../../utils/email";
import { Avatar, Badge, Banner, Button, Card, CodeBox, EmptyState, Field, Menu, Modal, SearchBox, Skeleton, confirm, timeAgo } from "../../components/ui";

const STATUS = { active: { label: "Active", tone: "green" }, invited: { label: "Invited", tone: "amber" }, deactivated: { label: "Deactivated", tone: "" } };
const ROLES = { owner: "Owner", admin: "Admin", employee: "Member", client: "Client" };

/** The one-time link that lets someone choose a password. Shown once, right after it is made. */
function LinkModal({ result, onClose }) {
  return (
    <Modal open={Boolean(result)} onClose={onClose} title={`Sign-in link for ${result?.name}`} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <p className="pc-muted">{result?.emailed ? "We emailed it to them too." : "Send it to them."} It works once, for 7 days.</p>
      {result && <CodeBox text={result.link} />}
    </Modal>
  );
}

function PersonModal({ open, onClose, workspaces, onCreated }) {
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setForm({ name: "", email: "", workspaceId: workspaces[0]?._id || "", role: "employee", admin: false });
    setErrors({});
  }, [open, workspaces]);
  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors({});
  };

  const save = async () => {
    const found = {};
    if (!form.name.trim()) found.name = "Enter their name";
    if (!isEmail(form.email.trim())) found.email = "Enter a valid email address";
    if (Object.keys(found).length) return setErrors(found);
    setBusy(true);
    try {
      onCreated(await adminService.addPerson({ ...form, workspaceId: form.workspaceId || undefined }));
    } catch (e) {
      setErrors({ email: e.error });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} onSubmit={save} title="Add person" footer={<><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Add</Button></>}>
      <Field label="Name" error={errors.name}><input className="pc-input" autoFocus autoComplete="off" value={form.name || ""} onChange={set("name")} maxLength={100} /></Field>
      <Field label="Email" error={errors.email}><input className="pc-input" type="email" autoComplete="off" value={form.email || ""} onChange={set("email")} /></Field>
      <div className="pc-grid pc-cols-2">
        <Field label="Workspace">
          <select className="pc-select" value={form.workspaceId} onChange={set("workspaceId")}>
            {workspaces.map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}
            <option value="">None</option>
          </select>
        </Field>
        {form.workspaceId && (
          <Field label="Role">
            <select className="pc-select" value={form.role} onChange={set("role")}>
              <option value="admin">Admin</option>
              <option value="employee">Member</option>
              <option value="client">Client</option>
            </select>
          </Field>
        )}
      </div>
      <label className="pc-check"><input type="checkbox" checked={Boolean(form.admin)} onChange={(e) => setForm((f) => ({ ...f, admin: e.target.checked }))} /> Can use this Admin page</label>
    </Modal>
  );
}

function RenameModal({ person, onClose, onSaved }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setName(person?.name || "");
    setError("");
  }, [person]);
  const save = async () => {
    if (!name.trim()) return setError("Enter a name");
    setBusy(true);
    try {
      await adminService.updatePerson(person._id, { name });
      onSaved();
    } catch (e) {
      setError(e.error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={Boolean(person)} onClose={onClose} onSubmit={save} title="Rename" size="small" footer={<><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" loading={busy}>Save</Button></>}>
      <Field label="Name" error={error}><input className="pc-input" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></Field>
    </Modal>
  );
}

function PersonMenu({ person, self, onRename, onLink, onChange, onSignOut }) {
  const [open, setOpen] = useState(false);
  const active = person.status !== "deactivated";
  return (
    <span className="pc-menubtn">
      <button className="pc-iconbtn" onClick={() => setOpen((o) => !o)} aria-label={`Actions for ${person.name}`} aria-haspopup="menu" aria-expanded={open}><MoreHorizontal size={16} /></button>
      <Menu open={open} onClose={() => setOpen(false)} align="right" label={person.name}>
        <button role="menuitem" onClick={onRename}><Pencil size={14} /> Rename</button>
        {active && <button role="menuitem" onClick={onLink}><KeyRound size={14} /> New sign-in link</button>}
        {active && !self && <button role="menuitem" onClick={() => onChange({ admin: !person.admin })}>{person.admin ? <ShieldOff size={14} /> : <ShieldCheck size={14} />} {person.admin ? "Remove as admin" : "Make admin"}</button>}
        {active && !self && person.status === "active" && <button role="menuitem" onClick={onSignOut}><LogOut size={14} /> Sign out everywhere</button>}
        {!self && <div className="sep" />}
        {!self && (active ? <button role="menuitem" className="danger" onClick={() => onChange({ active: false })}><UserX size={14} /> Deactivate</button> : <button role="menuitem" onClick={() => onChange({ active: true })}><UserCheck size={14} /> Reactivate</button>)}
      </Menu>
    </span>
  );
}

export default function PeopleTab() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(null);
  const [link, setLink] = useState(null);

  const load = useCallback(() => adminService.people().then(setData).catch((e) => setError(e.error)), []);
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.people || []).filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(q));
  }, [data, query]);

  const attempt = async (action) => {
    try {
      await action();
      await load();
    } catch (e) {
      toast.error(e.error);
    }
  };
  const change = async (person, changes) => {
    if (changes.active === false && !(await confirm({ title: `Deactivate ${person.name}?`, body: "They are signed out and can't come back in. Their work stays.", action: "Deactivate" }))) return;
    attempt(() => adminService.updatePerson(person._id, changes));
  };
  const signOut = (person) => attempt(async () => {
    await adminService.signOut(person._id);
    toast.success(`${person.name} is signed out`);
  });
  const newLink = (person) => attempt(async () => setLink({ name: person.name, ...(await adminService.newLink(person._id)) }));
  const created = (result) => {
    setAdding(false);
    setLink({ name: result.person.name, ...result });
    load();
  };

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton h={260} />;
  return (
    <>
      <div className="pc-toolbar">
        <SearchBox value={query} onChange={setQuery} placeholder="Search people" />
        <span className="grow" />
        <Button variant="primary" icon={UserPlus} onClick={() => setAdding(true)}>Add person</Button>
      </div>
      <Card pad={false} flush>
        {shown.length === 0 ? <EmptyState title="Nobody found" /> : (
          <div className="pc-table-wrap">
            <table className="pc-table">
              <thead><tr><th>Person</th><th>Status</th><th>Workspaces</th><th>Last active</th><th className="r"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p._id}>
                    <td><span className="pc-who"><Avatar user={p} /><span><b>{p.name}</b><small>{p.email}</small></span>{p.admin && <Badge tone="blue">Admin</Badge>}</span></td>
                    <td><Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge></td>
                    <td className="pc-muted">{p.workspaces.map((w) => `${w.name} (${ROLES[w.role]})`).join(", ") || "None"}</td>
                    <td className="pc-dim">{p.lastActive ? timeAgo(p.lastActive) : "Never"}</td>
                    <td className="r"><PersonMenu person={p} self={p._id === user._id} onRename={() => setRenaming(p)} onLink={() => newLink(p)} onSignOut={() => signOut(p)} onChange={(changes) => change(p, changes)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <PersonModal open={adding} onClose={() => setAdding(false)} workspaces={data.workspaces} onCreated={created} />
      <RenameModal person={renaming} onClose={() => setRenaming(null)} onSaved={() => { setRenaming(null); load(); }} />
      <LinkModal result={link} onClose={() => setLink(null)} />
    </>
  );
}
