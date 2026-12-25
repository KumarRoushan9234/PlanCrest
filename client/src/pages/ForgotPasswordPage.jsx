import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { TextField } from "../components/brand/AuthFields";
import AuthShell from "../components/brand/AuthShell";
import { errorText, useAuth } from "../contexts/AuthContext";
import { useInstance } from "../contexts/InstanceContext";
import { isEmail } from "../utils/email";

export default function ForgotPasswordPage() {
  const { forgotPassword } = useAuth();
  const { config } = useInstance();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!isEmail(email.trim())) return setError("Enter a valid email address");
    setBusy(true);
    try {
      await forgotPassword(email.trim());
      navigate("/reset-password", { state: { email: email.trim() } });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  if (config && !config.email) {
    return (
      <AuthShell title="Ask an admin for a new link">
        <p className="br-sub">This server can't send email, so an admin has to give you a sign-in link.</p>
        <Link to="/login" className="br-btn primary block">Back to sign in</Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Reset your password" footer={<Link to="/login">Back to sign in</Link>}>
      <form onSubmit={submit} noValidate className="br-form">
        <TextField id="email" label="Email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} error={error} />
        <button type="submit" className="br-btn primary block" disabled={busy}>{busy ? "Sending…" : "Send reset code"}</button>
      </form>
    </AuthShell>
  );
}
