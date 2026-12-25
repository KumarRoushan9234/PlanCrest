import { useEffect, useState } from "react";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { workspaceService } from "../../services";
import { Button, CodeBox, Field, Modal } from "../ui";

const BLANK = { email: "", role: "employee" };

/** Invites someone by email. Always shows the link too, because email may be off or slow. */
export default function InviteMemberModal({ isOpen, onClose }) {
  const { currentWorkspace } = useWorkspace();
  const [form, setForm] = useState(BLANK);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setForm(BLANK);
    setError("");
    setSent(null);
  }, [isOpen]);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const { data } = await workspaceService.inviteToWorkspace(currentWorkspace._id, { ...form, email: form.email.trim() });
      setSent(data);
      window.dispatchEvent(new Event("pc:invited"));
    } catch (err) {
      setError(err?.error || "Couldn't invite them");
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Modal open={isOpen} onClose={onClose} title={sent.emailed ? `Invitation sent to ${sent.email}` : `Send this link to ${sent.email}`} footer={<><Button onClick={() => { setSent(null); setForm(BLANK); }}>Invite someone else</Button><Button variant="primary" onClick={onClose}>Done</Button></>}>
        <CodeBox text={sent.inviteUrl} label="Copy link" />
      </Modal>
    );
  }

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      onSubmit={submit}
      title={`Invite to ${currentWorkspace?.name}`}
      footer={
        <>
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!form.email.trim()}>Invite</Button>
        </>
      }
    >
      <Field label="Email" error={error}>
        <input className="pc-input" type="email" autoFocus value={form.email} onChange={(e) => { setForm((f) => ({ ...f, email: e.target.value })); setError(""); }} placeholder="name@company.com" />
      </Field>
      <Field label="Role">
        <select className="pc-select" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
          <option value="employee">Member</option>
          <option value="admin">Admin</option>
          <option value="client">Client, sees only projects they are added to</option>
        </select>
      </Field>
    </Modal>
  );
}
