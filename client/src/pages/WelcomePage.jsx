import { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate, useParams } from "react-router-dom";
import { PasswordField } from "../components/brand/AuthFields";
import AuthShell from "../components/brand/AuthShell";
import FullPageLoader from "../components/FullPageLoader";
import { API_BASE_URL } from "../config/api";
import { errorText, useAuth } from "../contexts/AuthContext";

/** /welcome/:token: the one-time link an admin sends. Choose a password and you're in. */
export default function WelcomePage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { acceptWelcome } = useAuth();
  const [person, setPerson] = useState(null);
  const [gone, setGone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    axios.get(`${API_BASE_URL}/welcome/${token}`).then((r) => setPerson(r.data)).catch((e) => setGone(errorText(e)));
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    if (password.length < 8) return setError("Use at least 8 characters");
    setBusy(true);
    try {
      await acceptWelcome(token, password);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  if (gone) return <AuthShell title="This link no longer works"><p className="br-sub">{gone}</p><Link to="/login" className="br-btn primary block">Sign in</Link></AuthShell>;
  if (!person) return <FullPageLoader />;

  return (
    <AuthShell title={`Welcome, ${person.name}`}>
      <form onSubmit={submit} noValidate className="br-form">
        <p className="br-sub">{person.email}</p>
        {/* So the browser saves the password with the right account */}
        <input type="email" name="email" value={person.email} autoComplete="username" readOnly hidden />
        <PasswordField id="password" label="Choose a password" autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} error={error} showStrength autoFocus />
        <button type="submit" className="br-btn primary block" disabled={busy}>{busy ? "Signing in…" : "Continue"}</button>
      </form>
    </AuthShell>
  );
}
