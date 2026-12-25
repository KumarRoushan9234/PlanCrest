import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SETUP_GUIDES } from "../../components/integrations/setupGuides";
import { Badge, Banner, Button, Card, CodeBox, Field, Modal, Skeleton } from "../../components/ui";
import { useInstance } from "../../contexts/InstanceContext";
import { adminService } from "../../services/adminService";

function ServiceModal({ service, onClose, onSaved }) {
  const [values, setValues] = useState({});
  const [error, setError] = useState("");
  const [test, setTest] = useState(null); // { ok, message }
  const [busy, setBusy] = useState("");
  const key = service?.key;
  useEffect(() => {
    setValues({});
    setError("");
    setTest(null);
  }, [key]);
  if (!service) return null;

  const guide = SETUP_GUIDES[key];
  const changed = Object.keys(values).length > 0;
  const act = (name, action) => async () => {
    setBusy(name);
    setError("");
    setTest(null);
    try {
      await action();
    } catch (e) {
      setError(e.error);
    } finally {
      setBusy("");
    }
  };
  const save = act("save", async () => {
    await onSaved(await adminService.updateService(key, values));
    setValues({});
    if (service.canTest) setTest(await adminService.testService(key));
    else onClose();
  });
  const check = act("test", async () => setTest(await adminService.testService(key)));

  return (
    <Modal
      open
      onClose={onClose}
      onSubmit={save}
      title={service.label}
      footer={
        <>
          {service.canTest && service.on && <Button type="button" className="first" loading={busy === "test"} disabled={changed} onClick={check}>Test</Button>}
          <Button type="button" onClick={onClose}>Close</Button>
          <Button type="submit" variant="primary" loading={busy === "save"} disabled={!changed}>Save</Button>
        </>
      }
    >
      {guide && !service.on && <ol className="pc-steps">{guide.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
      {service.redirectUri && <Field label="Redirect address"><CodeBox text={service.redirectUri} label="Redirect address" /></Field>}
      {service.fields.map((f) => (
        <Field key={f.key} label={f.label}>
          <input
            className="pc-input"
            type={f.secret ? "password" : "text"}
            autoComplete={f.secret ? "new-password" : "off"}
            spellCheck={false}
            disabled={f.locked}
            placeholder={f.locked ? "Set on the server" : f.secret && f.set ? "Saved" : f.placeholder}
            value={values[f.key] ?? (f.secret ? "" : f.value)}
            onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
          />
          {f.secret && f.saved && !f.locked && values[f.key] === undefined && <button type="button" className="pc-link" onClick={() => setValues((v) => ({ ...v, [f.key]: "" }))}>Remove</button>}
          {f.secret && f.saved && values[f.key] === "" && <small className="pc-dim">Removed when you save</small>}
        </Field>
      ))}
      {service.note && <p className="pc-muted">{service.note}</p>}
      {error && <Banner tone="error">{error}</Banner>}
      {test && <Banner tone={test.ok ? "success" : "error"}>{test.message}</Banner>}
    </Modal>
  );
}

/** Keys for the outside services this installation uses. `?open=github` goes straight to one. */
export default function ServicesTab() {
  const { reload } = useInstance();
  const [params, setParams] = useSearchParams();
  const [services, setServices] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    adminService.settings().then((s) => setServices(s.services)).catch((e) => setError(e.error));
  }, []);

  if (error) return <Banner tone="error">{error}</Banner>;
  if (!services) return <Skeleton h={320} />;
  const open = (key) => setParams(key ? { open: key } : {}, { replace: true });
  const saved = async (settings) => {
    setServices(settings.services);
    await reload();
  };

  return (
    <div className="narrow">
      <Card>
        <ul className="pc-list flush">
          {services.map((s) => (
            <li key={s.key} className="pc-row still">
              <span className="grow"><b>{s.label}</b></span>
              {s.on && <Badge tone="green">On</Badge>}
              <Button size="sm" onClick={() => open(s.key)} aria-label={`${s.on ? "Edit" : "Set up"} ${s.label}`}>{s.on ? "Edit" : "Set up"}</Button>
            </li>
          ))}
        </ul>
      </Card>
      <ServiceModal service={services.find((s) => s.key === params.get("open"))} onClose={() => open(null)} onSaved={saved} />
    </div>
  );
}
