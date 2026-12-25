import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useWorkspace } from "../contexts/WorkspaceContext";
import { useLiveStream } from "../hooks/useLive";
import { TextField } from "./brand/AuthFields";
import AuthShell from "./brand/AuthShell";
import FullPageLoader from "./FullPageLoader";
import Unreachable from "./Unreachable";

function FirstWorkspace() {
  const { createWorkspace } = useWorkspace();
  const { logout } = useAuth();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError("Give it a name");
    setBusy(true);
    try {
      await createWorkspace({ name: name.trim() });
    } catch (err) {
      setError(err?.error || "Couldn't create the workspace");
      setBusy(false);
    }
  };
  return (
    <AuthShell title="Create your workspace" home={false} footer={<button type="button" className="br-link" onClick={logout}>Sign out</button>}>
      <form onSubmit={submit} noValidate className="br-form">
        <TextField id="workspace" label="Name" autoComplete="organization" autoFocus maxLength={100} value={name} onChange={(e) => { setName(e.target.value); setError(""); }} error={error} />
        <button type="submit" className="br-btn primary block" disabled={busy}>Create workspace</button>
      </form>
    </AuthShell>
  );
}

/** Everything behind sign-in needs a workspace, so accounts without one make it first. */
export default function WorkspaceGuard({ children }) {
  const { workspaces, currentWorkspace, status, fetchUserWorkspaces } = useWorkspace();
  useLiveStream(currentWorkspace?._id);
  if (status === "loading") return <FullPageLoader />;
  if (status === "failed") return <Unreachable onRetry={() => fetchUserWorkspaces()} />;
  if (workspaces.length === 0) return <FirstWorkspace />;
  return children;
}
