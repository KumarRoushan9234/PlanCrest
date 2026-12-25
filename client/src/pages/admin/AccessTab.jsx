import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import FeatureList from "../../components/FeatureList";
import { Banner, Button, Card, CardHead, Field, Skeleton } from "../../components/ui";
import { useInstance } from "../../contexts/InstanceContext";
import { adminService } from "../../services/adminService";

/** What this installation offers, who can create an account, and where it lives. */
export default function AccessTab() {
  const { reload } = useInstance();
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const show = (next) => {
    setSettings(next);
    setForm({ join: next.join, joinDomain: next.joinDomain || "", publicUrl: next.publicUrl });
  };
  useEffect(() => {
    adminService.settings().then(show).catch((e) => setErrors({ page: e.error }));
  }, []);

  if (errors.page) return <Banner tone="error">{errors.page}</Banner>;
  if (!settings) return <Skeleton h={320} />;

  const toggle = async (key, on) => {
    const disabledFeatures = settings.features.filter((f) => (f.key === key ? !on : !f.on)).map((f) => f.key);
    setBusy(true);
    try {
      const next = await adminService.updateSettings({ disabledFeatures });
      setSettings(next);
      await reload();
    } catch (e) {
      toast.error(e.error);
    } finally {
      setBusy(false);
    }
  };

  const save = (changes, field) => async (e) => {
    e.preventDefault();
    setErrors({});
    try {
      show(await adminService.updateSettings(changes));
      await reload();
      toast.success("Saved");
    } catch (err) {
      setErrors({ [field]: err.error });
    }
  };
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="pc-stack narrow">
      <Card>
        <CardHead title="Features" />
        <FeatureList features={settings.features} onToggle={toggle} busy={busy} />
      </Card>
      <Card>
        <CardHead title="New accounts" />
        <form className="pc-form" onSubmit={save({ join: form.join, joinDomain: form.joinDomain }, "join")}>
          <Field label="Who can join" error={form.join === "domain" ? undefined : errors.join}>
            <select className="pc-select" value={form.join} onChange={set("join")}>
              <option value="invited">Only people we add or invite</option>
              <option value="domain">Anyone with our email domain</option>
              <option value="anyone">Anyone</option>
            </select>
          </Field>
          {form.join === "domain" && <Field label="Email domain" error={errors.join}><input className="pc-input" value={form.joinDomain} onChange={set("joinDomain")} placeholder="example.com" /></Field>}
          <div><Button type="submit" variant="primary" disabled={form.join === settings.join && (form.join !== "domain" || form.joinDomain === (settings.joinDomain || ""))}>Save</Button></div>
        </form>
      </Card>
      <Card>
        <CardHead title="Address" />
        <form className="pc-form" onSubmit={save({ publicUrl: form.publicUrl }, "publicUrl")}>
          <Field label="Used in links and emails" error={errors.publicUrl}><input className="pc-input" type="url" value={form.publicUrl} onChange={set("publicUrl")} /></Field>
          <div><Button type="submit" variant="primary" disabled={form.publicUrl === settings.publicUrl}>Save</Button></div>
        </form>
      </Card>
    </div>
  );
}
