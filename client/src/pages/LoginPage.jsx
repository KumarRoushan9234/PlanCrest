import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { GoogleButton, PasswordField, TextField } from "../components/brand/AuthFields";
import AuthShell from "../components/brand/AuthShell";
import { errorText, useAuth } from "../contexts/AuthContext";
import { useInstance } from "../contexts/InstanceContext";
import { isEmail } from "../utils/email";

/** The sample accounts, one click each. Only on an installation running as a demo. */
function DemoAccounts() {
  const { loginToDemo } = useAuth();
  const { demo } = useInstance().config;
  const [error, setError] = useState("");
  const open = (person) => loginToDemo(person.key).catch((e) => setError(errorText(e)));
  return (
    <>
      {demo.map((person, i) => (
        <button key={person.key} type="button" className={`br-btn block ${i === 0 ? "primary" : ""}`} onClick={() => open(person)}>
          Open as {person.name}, {person.title}
        </button>
      ))}
      {error && <p className="br-err" role="alert">{error}</p>}
      <div className="br-or">or</div>
    </>
  );
}

export default function LoginPage() {
  const { login, loginWithGoogle, isGoogleSignInEnabled } = useAuth();
  const { config } = useInstance();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((errs) => ({ ...errs, [key]: undefined, form: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const email = form.email.trim();
    const next = {};
    if (!isEmail(email)) next.email = "Enter a valid email address";
    if (!form.password) next.password = "Enter your password";
    if (Object.keys(next).length) return setErrors(next);

    setBusy(true);
    try {
      await login(email, form.password);
    } catch (error) {
      if (error?.response?.data?.error === "Email not verified") navigate("/verify-email", { state: { email } });
      else setErrors({ form: errorText(error) });
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Sign in" footer={config?.join && config.join !== "invited" && <Link to="/register">Create an account</Link>}>
      {location.state?.message && (
        <div className="br-note" role="status">
          <CheckCircle2 size={16} color="var(--green)" style={{ flex: "none", marginTop: 4 }} />
          {location.state.message}
        </div>
      )}
      {config?.demo && <DemoAccounts />}

      <form onSubmit={submit} noValidate className="br-form">
        <TextField id="email" label="Email" type="email" autoComplete="email" autoFocus={!config?.demo} value={form.email} onChange={set("email")} error={errors.email} />
        <PasswordField id="password" label="Password" labelAside={<Link to="/forgot-password">Forgot password?</Link>} autoComplete="current-password" value={form.password} onChange={set("password")} error={errors.password} />
        {errors.form && <p className="br-err" role="alert">{errors.form}</p>}
        <button type="submit" className={`br-btn block ${config?.demo ? "" : "primary"}`} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>

      {isGoogleSignInEnabled && (
        <>
          <div className="br-or">or</div>
          <GoogleButton onClick={() => loginWithGoogle()} disabled={busy} />
        </>
      )}
    </AuthShell>
  );
}
