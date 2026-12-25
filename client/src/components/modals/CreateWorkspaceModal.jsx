import { useEffect, useState } from "react";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { Button, Field, Modal } from "../ui";

export default function CreateWorkspaceModal({ isOpen, onClose }) {
  const { createWorkspace } = useWorkspace();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName("");
    setError("");
  }, [isOpen]);

  const submit = async () => {
    if (!name.trim()) return setError("Give the workspace a name");
    setBusy(true);
    try {
      await createWorkspace({ name: name.trim() });
      onClose();
    } catch (err) {
      setError(err?.error || "Couldn't create the workspace");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      onSubmit={submit}
      title="New workspace"
      size="small"
      footer={
        <>
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Create workspace</Button>
        </>
      }
    >
      <Field label="Name" error={error}>
        <input className="pc-input" autoFocus value={name} onChange={(e) => { setName(e.target.value); setError(""); }} placeholder="Acme" maxLength={100} />
      </Field>
    </Modal>
  );
}
