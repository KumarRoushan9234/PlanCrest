import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { GoogleButton, PasswordField, TextField } from "../components/brand/AuthFields";
import AuthShell from "../components/brand/AuthShell";
import FullPageLoader from "../components/FullPageLoader";
import { errorText, useAuth } from "../contexts/AuthContext";
import { useInstance } from "../contexts/InstanceContext";
import { workspaceService } from "../services";
import { isEmail } from "../utils/email";
import { rememberNext } from "../utils/redirect";

/** /register, or /register?invite=<token> for someone who was invited. */
export default function RegisterPage() {
  const { register, loginWithGoogle, isGoogleSignInEnabled } = useAuth();
  const { config } = useInstance();
  const navigate = useNavigate();
  const invite = useSearchParams()[0].get("invite") || undefined;
  const [invitation, setInvitation] = useState(null);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!invite) return;
    workspaceService
      .getInvitationDetails(invite)
      .then(({ data }) => {
        setInvitation(data.invitation);
        setForm((f) => ({ ...f, email: data.invitation.email }));
      })
      .catch(() => navigate(`/invite/${invite}`, { replace: true })); // it explains what is wrong
  }, [invite, navigate]);

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((errs) => ({ ...errs, [key]: undefined, form: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const fields = { name: form.name.trim(), email: form.email.trim(), password: form.password, invite };
    const next = {};
    if (!fields.name) next.name = "Enter your name";
    if (!isEmail(fields.email)) next.email = "Enter a valid email address";
    if (fields.password.length < 8) next.password = "Use at least 8 characters";
    if (Object.keys(next).length) return setErrors(next);

    setBusy(true);
    if (invite) rememberNext(`/invite/${invite}`); // where the app goes once they are in
    try {
      const result = await register(fields);
      if (!result.signedIn) navigate("/verify-email", { state: { email: fields.email } });
    } catch (error) {
      setErrors({ form: errorText(error) });
      setBusy(false);
    }
  };

  if (!config || (invite && !invitation)) return <FullPageLoader />;

  if (!invite && config.join === "invited") {
    return (
      <AuthShell title="You need an invitation">
        <p className="br-sub">Ask an admin here to add you.</p>
        <Link to="/login" className="br-btn primary block">Sign in</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={invitation ? `Join ${invitation.workspace?.name}` : "Create your account"} footer={<>Already have an account? <Link to="/login" onClick={() => invite && rememberNext(`/invite/${invite}`)}>Sign in</Link></>}>
      <form onSubmit={submit} noValidate className="br-form">
        <TextField id="name" label="Name" autoComplete="name" autoFocus value={form.name} onChange={set("name")} error={errors.name} />
        <TextField id="email" label="Email" type="email" autoComplete="email" placeholder={config.joinDomain && `you@${config.joinDomain}`} readOnly={Boolean(invitation)} value={form.email} onChange={set("email")} error={errors.email} />
        <PasswordField id="password" label="Password" autoComplete="new-password" placeholder="At least 8 characters" value={form.password} onChange={set("password")} error={errors.password} showStrength />
        {errors.form && <p className="br-err" role="alert">{errors.form}</p>}
        <button type="submit" className="br-btn primary block" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
      </form>

      {isGoogleSignInEnabled && (
        <>
          <div className="br-or">or</div>
          <GoogleButton onClick={() => loginWithGoogle(invite)} disabled={busy} />
        </>
      )}
    </AuthShell>
  );
}
