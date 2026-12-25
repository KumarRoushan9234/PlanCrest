import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check } from "lucide-react";
import { PasswordField, TextField } from "../components/brand/AuthFields";
import AuthShell from "../components/brand/AuthShell";
import FullPageLoader from "../components/FullPageLoader";
import { errorText, useAuth } from "../contexts/AuthContext";
import { useInstance } from "../contexts/InstanceContext";
import { isEmail } from "../utils/email";

/** First start: the person with the code from the server's log becomes the owner. */
export default function SetupPage() {
  const { config, reload } = useInstance();
  const { completeSetup } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [step, setStep] = useState("you");
  const [form, setForm] = useState({ code: params.get("code") || "", name: "", email: "", password: "", teamName: "" });
  const [off, setOff] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  if (!config?.choices) return <FullPageLoader />;
  const { features, presets } = config.choices;

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors({});
  };

  const next = (e) => {
    e.preventDefault();
    const found = {};
    if (!form.code.trim()) found.code = "Enter the code from the server's log";
    if (!form.name.trim()) found.name = "Enter your name";
    if (!isEmail(form.email.trim())) found.email = "Enter a valid email address";
    if (form.password.length < 8) found.password = "Use at least 8 characters";
    if (Object.keys(found).length) return setErrors(found);
    setStep("team");
  };

  const isOff = (feature) => off.includes(feature.key) || (feature.needs && off.includes(feature.needs));
  const toggle = (key) => setOff((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));
  const isPreset = (preset) => preset.off.length === off.length && preset.off.every((key) => off.includes(key));

  const finish = async (e) => {
    e.preventDefault();
    if (!form.teamName.trim()) return setErrors({ teamName: "Enter your team's name" });
    setBusy(true);
    try {
      await completeSetup({ ...form, features: features.filter((f) => !isOff(f)).map((f) => f.key) });
      await reload();
      navigate("/admin", { replace: true });
    } catch (error) {
      const { field } = error.response?.data || {};
      setErrors({ [field || "form"]: errorText(error) });
      if (field) setStep("you");
      if (error.response?.status === 409) await reload();
      setBusy(false);
    }
  };

  if (step === "you") {
    return (
      <AuthShell title="Set up PlanCrest" home={false}>
        <form onSubmit={next} noValidate className="br-form">
          <TextField id="code" label="Setup code, from the server's log" autoComplete="off" autoFocus={!form.code} spellCheck={false} value={form.code} onChange={set("code")} error={errors.code} />
          <TextField id="name" label="Your name" autoComplete="name" autoFocus={Boolean(form.code)} value={form.name} onChange={set("name")} error={errors.name} />
          <TextField id="email" label="Email" type="email" autoComplete="email" value={form.email} onChange={set("email")} error={errors.email} />
          <PasswordField id="password" label="Password" autoComplete="new-password" placeholder="At least 8 characters" value={form.password} onChange={set("password")} error={errors.password} showStrength />
          <button type="submit" className="br-btn primary block">Continue</button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Your team" home={false}>
      <form onSubmit={finish} noValidate className="br-form">
        <TextField id="teamName" label="Team name" autoComplete="organization" autoFocus value={form.teamName} onChange={set("teamName")} error={errors.teamName} />
        <fieldset className="br-field br-choices">
          <legend>What you'll use</legend>
          <div className="br-seg">
            {presets.map((p) => <button key={p.key} type="button" aria-pressed={isPreset(p)} onClick={() => setOff(p.off)}>{p.label}</button>)}
          </div>
          <ul>
            {features.map((f) => (
              <li key={f.key}>
                <button type="button" role="checkbox" aria-checked={!isOff(f)} disabled={Boolean(f.needs && off.includes(f.needs))} onClick={() => toggle(f.key)}>
                  <i>{!isOff(f) && <Check size={12} strokeWidth={3} />}</i> {f.label}
                </button>
              </li>
            ))}
          </ul>
        </fieldset>
        {errors.form && <p className="br-err" role="alert">{errors.form}</p>}
        <button type="submit" className="br-btn primary block" disabled={busy}>{busy ? "Setting up…" : "Finish"}</button>
        <button type="button" className="br-link" onClick={() => setStep("you")}>Back</button>
      </form>
    </AuthShell>
  );
}
