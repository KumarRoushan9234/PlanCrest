import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Layout } from "../../components/common-afterauth";
import ProviderIcon from "../../components/integrations/ProviderIcon";
import { providerState } from "../../components/integrations/providerMeta";
import { Badge, Banner, Button, PageHead, Skeleton } from "../../components/ui";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { integrationsApi } from "../../services/integrationsApi";

const isConnected = (p) => p.connections.length > 0;

export default function IntegrationsPage() {
  const [params, setParams] = useSearchParams();
  const workspaceId = useWorkspace().currentWorkspace._id;
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    integrationsApi.catalog(workspaceId).then(setData).catch((e) => setError(e.error || "Couldn't load integrations"));
  }, [workspaceId]);
  useEffect(() => {
    load();
  }, [load]);

  // A sign-in that failed before we knew which provider it was for comes back here
  useEffect(() => {
    const message = params.get("error");
    if (!message) return;
    toast.error(message, { duration: 6000 });
    setParams({}, { replace: true });
  }, [params, setParams]);

  const groups = data && [
    { id: "connected", name: "Connected", providers: data.providers.filter(isConnected) },
    ...data.categories.map((c) => ({ ...c, providers: data.providers.filter((p) => p.category === c.id && !isConnected(p)) })),
  ].filter((g) => g.providers.length);

  return (
    <Layout>
      <div className="pc-page">
        <PageHead title="Integrations" />
        {error && <Banner tone="error" action={<Button size="sm" onClick={load}>Try again</Button>}>{error}</Banner>}
        {!data && !error && <Skeleton h={320} />}
        {groups?.map((group) => (
          <section key={group.id} className="pc-group">
            <h2>{group.name}</h2>
            <div className="pc-grid pc-cols-3">
              {group.providers.map((p) => {
                const state = providerState(p);
                return (
                  <Link key={p.id} className="pc-card pad hover pc-provider" to={`/integrations/${p.id}`}>
                    <ProviderIcon id={p.id} />
                    <span className="grow"><b>{p.name}</b><span className="pc-muted">{p.description}</span></span>
                    {state.tone && <Badge tone={state.tone}>{state.label}</Badge>}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Layout>
  );
}
