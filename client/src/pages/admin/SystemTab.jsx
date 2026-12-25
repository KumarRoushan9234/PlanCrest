import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Banner, Card, CardHead, Skeleton } from "../../components/ui";
import { adminService } from "../../services/adminService";
import { fileSize } from "../../utils/fileUtils";

const uptime = (seconds) => {
  const [days, hours, minutes] = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60];
  return days ? `${days} d ${hours} h` : hours ? `${hours} h ${minutes} min` : `${minutes} min`;
};

export default function SystemTab() {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    adminService.system().then(setInfo).catch((e) => setError(e.error));
  }, []);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!info) return <Skeleton h={320} />;

  const files = typeof info.files === "object" ? info.files?.bytes : info.files;
  const facts = [
    ["Version", info.version],
    ["Running for", uptime(info.uptime)],
    ["Memory", fileSize(info.memory)],
    ["Database", info.databaseBytes == null ? "Unknown" : fileSize(info.databaseBytes)],
    ["Files", fileSize(files || 0)],
    ["People", info.counts.people],
    ["Workspaces", info.counts.workspaces],
    ["Projects", info.counts.projects],
    ["Tasks", info.counts.tasks],
  ];
  return (
    <div className="pc-stack narrow">
      <Card>
        <CardHead title="Backup"><a className="pc-btn primary" href={adminService.backupUrl} download><Download size={14} /> Download</a></CardHead>
        <p className="pc-muted" style={{ margin: 0 }}>One file with the whole database and every uploaded file. Restore it with <code>npm run restore -- file.gz</code>.</p>
      </Card>
      <Card>
        <CardHead title="This server" />
        <dl className="pc-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </Card>
    </div>
  );
}
