import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { AlertTriangle, Unplug } from "lucide-react";
import { Layout } from "../../components/common-afterauth";
import ConnectCard from "../../components/integrations/ConnectCard";
import ProviderIcon from "../../components/integrations/ProviderIcon";
import { providerState } from "../../components/integrations/providerMeta";
import { GoogleCalendarPanel, GoogleDrivePanel, GoogleMeetPanel, GmailPanel } from "../../components/integrations/panels/GooglePanels";
import { ActionsPanel, GitHubPanel } from "../../components/integrations/panels/GitHubPanels";
import { JiraPanel, SlackPanel, TeamsPanel, TrelloPanel } from "../../components/integrations/panels/WorkPanels";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { integrationsApi } from "../../services/integrationsApi";
import { Avatar, Badge, Banner, Button, Card, CardHead, PageHead, Skeleton, timeAgo, confirm } from "../../components/ui";

const PANELS = {
  google_calendar: GoogleCalendarPanel,
  google_drive: GoogleDrivePanel,
  google_meet: GoogleMeetPanel,
  gmail: GmailPanel,
  github: GitHubPanel,
  github_actions: ActionsPanel,
  slack: SlackPanel,
  microsoft_teams: TeamsPanel,
  jira: JiraPanel,
  trello: TrelloPanel,
};

const IntegrationPage = () => {
  const { provider: providerId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { currentWorkspace } = useWorkspace();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState(false);
  const workspaceId = currentWorkspace?._id;

  const load = useCallback(async () => {
    if (!workspaceId) return;
    try {
      setData(await integrationsApi.catalog(workspaceId));
    } catch (e) {
      setError(e.error || "Couldn't load this integration");
    }
  }, [workspaceId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (params.get("connected")) toast.success("Connected");
    if (params.get("error")) toast.error(params.get("error"), { duration: 6000 });
    if (params.get("connected") || params.get("error")) setParams({}, { replace: true });
  }, [params, setParams]);

  const provider = data?.providers.find((p) => p.id === providerId);
  const connection = provider?.connections[0];
  const Panel = PANELS[providerId];

  const reconnect = useCallback(async () => {
    if (provider?.auth === "oauth") {
      try {
        window.location.assign(await integrationsApi.connect(provider.id, workspaceId));
      } catch (e) {
        toast.error(e.error);
      }
    } else {
      setUpdating(true);
    }
  }, [provider, workspaceId]);

  const disconnect = async () => {
    if (!(await confirm({ title: `Disconnect ${provider.name}?`, body: "Anything already imported stays.", action: "Disconnect" }))) return;
    try {
      await integrationsApi.disconnect(connection._id);
      toast.success(`${provider.name} disconnected`);
      load();
    } catch (e) {
      toast.error(e.error);
    }
  };

  if (error) {
    return (
      <Layout>
        <div className="pc-page narrow">
          <Banner tone="error" icon={AlertTriangle} action={<Button size="sm" onClick={() => navigate("/integrations")}>Back</Button>}>{error}</Banner>
        </div>
      </Layout>
    );
  }
  if (data && !provider) {
    return (
      <Layout>
        <div className="pc-page narrow">
          <Banner tone="error" icon={AlertTriangle} action={<Button size="sm" onClick={() => navigate("/integrations")}>All integrations</Button>}>That integration doesn't exist.</Banner>
        </div>
      </Layout>
    );
  }
  if (!provider) {
    return (
      <Layout>
        <div className="pc-page">
          <Skeleton h={48} w="30%" />
          <Skeleton h={260} />
        </div>
      </Layout>
    );
  }

  const state = providerState(provider);
  const canChange = provider.scope === "personal" || provider.canManage;
  const canDisconnect = connection && !provider.derivedFrom && canChange;

  return (
    <Layout>
      <div className="pc-page">
        <PageHead
          crumbs={[{ label: "Integrations", to: "/integrations" }, { label: provider.name }]}
          title={<span className="inline-flex items-center gap-3"><ProviderIcon id={provider.id} size={34} />{provider.name}<Badge tone={state.tone}>{state.label}</Badge></span>}
        >
          {canDisconnect && <Button variant="danger" icon={Unplug} onClick={disconnect}>Disconnect</Button>}
        </PageHead>

        <div className={connection ? "pc-split" : "narrow"}>
          <div className="pc-stack">
            {connection && !updating ? (
              <Panel connector={connection} onChanged={load} onReconnect={reconnect} />
            ) : (
              <ConnectCard provider={provider} workspaceId={workspaceId} onConnected={() => { setUpdating(false); load(); }} onCancel={updating ? () => setUpdating(false) : undefined} />
            )}
          </div>

          {connection && (
            <Card>
              <CardHead title="Account" />
              <div className="pc-form">
                <span className="pc-who">
                  <Avatar src={connection.account?.picture} name={connection.account?.name || connection.name} />
                  <span><b>{connection.account?.name || connection.name}</b><small>{connection.account?.email || (connection.account?.username && `@${connection.account.username}`) || connection.account?.site}</small></span>
                </span>
                <small className="pc-dim">{connection.lastSync ? `Synced ${timeAgo(connection.lastSync)}` : `Connected ${timeAgo(connection.connectedAt)}`}</small>
                {connection.status === "error" && <Banner tone="warn" icon={AlertTriangle}>{connection.stats?.lastSyncStatus || "Needs attention"}</Banner>}
                {provider.auth !== "derived" && canChange && <div><Button size="sm" onClick={reconnect}>{provider.auth === "oauth" ? "Reconnect" : "Change keys"}</Button></div>}
              </div>
            </Card>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default IntegrationPage;
