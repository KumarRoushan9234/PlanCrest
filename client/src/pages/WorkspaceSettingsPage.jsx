import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import { Archive } from "lucide-react";
import Layout from "../components/common-afterauth/Layout";
import FeatureList from "../components/FeatureList";
import { Button, Card, CardHead, Field, PageHead, confirm } from "../components/ui";
import { useInstance } from "../contexts/InstanceContext";
import { useWorkspace } from "../contexts/WorkspaceContext";
import { workspaceService } from "../services";
import { FEATURE_LABELS, NEED_PROJECTS } from "../hooks/useFeatures";
import NotFoundPage from "./NotFoundPage";

export default function WorkspaceSettingsPage() {
  const navigate = useNavigate();
  const { config } = useInstance();
  const { currentWorkspace, updateWorkspace, fetchUserWorkspaces } = useWorkspace();
  const { _id: id, name: saved, role, settings } = currentWorkspace;
  const [name, setName] = useState(saved);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setName(saved), [saved]);
  if (!["owner", "admin"].includes(role)) return <NotFoundPage />;

  const off = settings?.disabledFeatures || [];
  // Only what the installation offers can be chosen here
  const features = config.features.map((key) => ({ key, label: FEATURE_LABELS[key], needs: NEED_PROJECTS.includes(key) ? "projects" : undefined, on: !off.includes(key) }));

  const change = async (changes) => {
    setBusy(true);
    try {
      await updateWorkspace(id, changes);
    } catch (e) {
      toast.error(e?.error || "Couldn't save that");
    } finally {
      setBusy(false);
    }
  };
  const rename = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError("A workspace needs a name");
    await change({ name: name.trim() });
  };
  const toggle = (key, on) => change({ disabledFeatures: on ? off.filter((k) => k !== key) : [...off, key] });

  const archive = async () => {
    if (!(await confirm({ title: `Archive ${saved}?`, body: "Nobody will be able to open it. Its data stays on the server.", action: "Archive" }))) return;
    try {
      await workspaceService.deleteWorkspace(id);
      await fetchUserWorkspaces();
      navigate("/dashboard");
    } catch (e) {
      toast.error(e?.error || "Couldn't archive it");
    }
  };

  return (
    <Layout>
      <div className="pc-page narrow">
        <PageHead title="Workspace settings" />
        <Card>
          <form className="pc-form" onSubmit={rename}>
            <Field label="Name" error={error}><input className="pc-input" value={name} onChange={(e) => { setName(e.target.value); setError(""); }} maxLength={100} /></Field>
            <div><Button type="submit" variant="primary" loading={busy} disabled={name.trim() === saved}>Save</Button></div>
          </form>
        </Card>
        <Card>
          <CardHead title="Features" />
          <FeatureList features={features} onToggle={toggle} busy={busy} />
        </Card>
        {role === "owner" && (
          <Card>
            <CardHead title="Archive"><Button variant="danger" icon={Archive} onClick={archive}>Archive workspace</Button></CardHead>
          </Card>
        )}
      </div>
    </Layout>
  );
}
