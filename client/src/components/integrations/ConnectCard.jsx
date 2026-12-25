import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { integrationsApi } from "../../services/integrationsApi";
import { Banner, Button, Card, EmptyState, Field, Seg } from "../ui";
import { SERVICE_FOR } from "./setupGuides";

const MODES = [{ value: "oauth", label: "Slack app" }, { value: "webhook", label: "Webhook" }];

/** What to do before a provider is connected: sign in to it, paste its keys, or ask someone who can. */
export default function ConnectCard({ provider, workspaceId, onConnected, onCancel }) {
  const isServerAdmin = useAuth().user.role === "admin";
  const [mode, setMode] = useState(provider.altAuth && !provider.configured ? "webhook" : provider.auth);
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (provider.derivedFrom) {
    return <Card><EmptyState title="Uses your GitHub connection" action={<Link to="/integrations/github" className="pc-btn primary">Connect GitHub</Link>} /></Card>;
  }
  if (provider.scope === "workspace" && !provider.canManage) {
    return <Card><EmptyState title="A workspace admin needs to connect this" /></Card>;
  }

  const attempt = async (action) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e.error || "Couldn't connect");
      setBusy(false);
    }
  };
  const signIn = () => attempt(async () => window.location.assign(await integrationsApi.connect(provider.id, workspaceId)));
  const submit = (e) => {
    e.preventDefault();
    attempt(async () => {
      await integrationsApi.connectWithCredentials(provider.id, workspaceId, fields);
      onConnected();
    });
  };

  const wanted = mode === "webhook" ? [{ key: "webhookUrl", label: "Webhook URL", placeholder: provider.webhookHint, secret: true }] : provider.fields || [];

  return (
    <Card>
      <div className="pc-form">
        {provider.altAuth && <Seg value={mode} onChange={(m) => { setMode(m); setError(""); }} options={MODES} label="How to connect" />}
        {mode !== "oauth" ? (
          <form className="pc-form" onSubmit={submit}>
            {wanted.map((f) => (
              <Field key={f.key} label={f.label}>
                <input className="pc-input" type={f.secret ? "password" : "text"} autoComplete="off" spellCheck={false} placeholder={f.placeholder} value={fields[f.key] || ""} onChange={(e) => setFields((v) => ({ ...v, [f.key]: e.target.value }))} required />
              </Field>
            ))}
            {provider.help && <p className="pc-muted">{provider.help}</p>}
            {error && <Banner tone="error">{error}</Banner>}
            <div className="pc-actions">
              <Button type="submit" variant="primary" loading={busy}>Connect</Button>
              {onCancel && <Button type="button" onClick={onCancel}>Cancel</Button>}
            </div>
          </form>
        ) : provider.configured ? (
          <>
            {error && <Banner tone="error">{error}</Banner>}
            <div><Button variant="primary" loading={busy} onClick={signIn}>Connect {provider.name}</Button></div>
          </>
        ) : isServerAdmin ? (
          <EmptyState title={`${provider.name} needs keys first`} action={<Link className="pc-btn primary" to={`/admin/services?open=${SERVICE_FOR[provider.id]}`}>Add keys</Link>} />
        ) : (
          <EmptyState title="An admin of this server needs to set this up" />
        )}
      </div>
    </Card>
  );
}
