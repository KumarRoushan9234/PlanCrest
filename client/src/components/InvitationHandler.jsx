import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Navigate, Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useWorkspace } from "../contexts/WorkspaceContext";
import { workspaceService } from "../services";
import { forgetNext, rememberNext } from "../utils/redirect";
import AuthShell from "./brand/AuthShell";
import FullPageLoader from "./FullPageLoader";

const ROLES = { admin: "an admin", employee: "a member", client: "a client" };

/** /invite/:token: who invited you and what to. Signed-in people join with one click. */
export default function InvitationHandler() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, loading, user, logout } = useAuth();
  const { fetchUserWorkspaces } = useWorkspace();
  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    workspaceService.getInvitationDetails(token).then((r) => setInvitation(r.data.invitation)).catch((e) => setError(e?.error || "This invitation can't be loaded"));
  }, [token]);

  const accept = async () => {
    setBusy(true);
    try {
      await workspaceService.acceptInvitation(token);
      forgetNext();
      await fetchUserWorkspaces(invitation.workspace._id);
      toast.success(`You joined ${invitation.workspace.name}`);
      navigate("/dashboard", { replace: true });
    } catch (e) {
      toast.error(e?.error || "Couldn't join");
      setBusy(false);
    }
  };

  if (error) {
    return (
      <AuthShell title="This invitation doesn't work">
        <p className="br-sub">{error}</p>
        <Link className="br-btn primary block" to={isAuthenticated ? "/dashboard" : "/login"}>{isAuthenticated ? "Open PlanCrest" : "Sign in"}</Link>
      </AuthShell>
    );
  }
  if (!invitation || loading) return <FullPageLoader />;

  const { workspace, invitedBy, email, role, message, hasAccount } = invitation;
  if (!isAuthenticated && !hasAccount) return <Navigate to={`/register?invite=${token}`} replace />;
  const wrongAccount = isAuthenticated && user.email.toLowerCase() !== email.toLowerCase();

  return (
    <AuthShell title={`Join ${workspace?.name}`}>
      <p className="br-sub">{invitedBy?.name || "Someone"} invited {email} as {ROLES[role] || role}.</p>
      {message && <blockquote className="br-note">{message}</blockquote>}
      {!isAuthenticated ? (
        <Link className="br-btn primary block" to="/login" onClick={() => rememberNext(`/invite/${token}`)}>Sign in to join</Link>
      ) : wrongAccount ? (
        <button type="button" className="br-btn primary block" onClick={() => { rememberNext(`/invite/${token}`); logout(); }}>Switch from {user.email}</button>
      ) : (
        <button type="button" className="br-btn primary block" disabled={busy} onClick={accept}>{busy ? "Joining…" : "Join"}</button>
      )}
    </AuthShell>
  );
}
